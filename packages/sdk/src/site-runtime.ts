import { PlaybooksError } from 'src/error.js';
import { checkSiteRuntimeResult, siteRuntimeInvocation, type SiteRuntimeRun } from 'src/site-runtime-operation.js';

type When = { date: string } | { dateTime: string; timeZone?: string };
type EventFields = {
	summary: string;
	start: When;
	end: When;
	description?: string;
	location?: string;
	attendees?: { email: string }[];
	recurrence?: string[];
	reminders?: { useDefault: boolean; overrides?: { method: 'email' | 'popup'; minutes: number }[] };
};
type Selection = { calendarId: string };
type Target = Selection & { eventId: string };
type Notifications = { sendUpdates: 'all' | 'none' | 'externalOnly' };
type EventResult = { event: Partial<EventFields> & { id: string; etag?: string; status?: string } };
type CalendarOperations = {
	list_calendars: [Record<string, never>, { calendars: { id: string; summary?: string; primary?: boolean }[] }];
	list_events: [
		Partial<Selection> & { query?: string; timeMin?: string; timeMax?: string; limit?: number; pageToken?: string },
		{ events: EventResult['event'][]; nextPageToken: string | null },
	];
	get_event: [Target, EventResult];
	query_free_busy: [
		{ calendarIds?: string[]; timeMin: string; timeMax: string; timeZone?: string },
		{
			calendars: Record<
				string,
				{ busy?: { start: string; end: string }[]; errors?: { domain: string; reason: string }[] }
			>;
		},
	];
	create_event: [Selection & Notifications & EventFields, EventResult];
	update_event: [Target & Notifications & Partial<EventFields>, EventResult];
	respond_event: [
		Target & Notifications & { responseStatus: 'accepted' | 'declined' | 'tentative'; expectedEventEtag?: string },
		EventResult,
	];
	delete_event: [Target & Notifications, { deleted: true; eventId: string }];
};
function record(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validReceipt(value: unknown) {
	return record(value) && typeof value.requestId === 'string' && value.requestId.trim().length > 0;
}

function identified(value: unknown) {
	return record(value) && typeof value.id === 'string' && value.id.length > 0;
}

function eventResult(data: Record<string, unknown>) {
	return identified(data.event);
}

const results = {
	list_calendars: data => Array.isArray(data.calendars) && data.calendars.every(identified),
	list_events: data =>
		Array.isArray(data.events) &&
		data.events.every(identified) &&
		(data.nextPageToken === null || typeof data.nextPageToken === 'string'),
	get_event: eventResult,
	query_free_busy: data => record(data.calendars),
	create_event: eventResult,
	update_event: eventResult,
	respond_event: eventResult,
	delete_event: data => data.deleted === true && typeof data.eventId === 'string' && data.eventId.length > 0,
} satisfies Record<keyof CalendarOperations, (data: Record<string, unknown>) => boolean>;

type Page = { cursor?: string; limit?: number };
type Workflow = { id: string; name: string; active: boolean };
type Execution = {
	id: string;
	workflowId: string;
	status?: string;
	finished?: boolean | null;
	startedAt?: string | null;
	stoppedAt?: string | null;
};
type N8nOperations = {
	list_workflows: [Page, { data: Workflow[]; nextCursor: string | null }];
	get_workflow: [{ workflowId: string }, Workflow];
	list_executions: [Page, { data: Execution[]; nextCursor: string | null }];
	get_execution: [{ executionId: string }, Execution];
	trigger_workflow: [
		{ workflowId: string; payload: Record<string, unknown>; idempotencyKey: string },
		{ status: 'accepted'; executionId?: string; replay?: boolean; result?: unknown },
	];
};
const n8nResults = {
	list_workflows: data => Array.isArray(data.data) && data.data.every(identified),
	get_workflow: identified,
	list_executions: data => Array.isArray(data.data) && data.data.every(identified),
	get_execution: data => identified(data) && typeof data.workflowId === 'string',
	trigger_workflow: data =>
		data.status === 'accepted' && (data.executionId === undefined || typeof data.executionId === 'string'),
} satisfies Record<keyof N8nOperations, (data: Record<string, unknown>) => boolean>;

const resources = [
	'objects',
	'records',
	'lists',
	'entries',
	'workspace_members',
	'notes',
	'tasks',
	'threads',
	'comments',
] as const;
const reads = ['list', 'query', 'search', 'get', 'attributes', 'options', 'statuses', 'views'] as const;
const writes = ['create', 'update', 'upsert', 'complete', 'delete'] as const;
type AttioCall = { resource: (typeof resources)[number]; input: Record<string, unknown> } & (
	| { operation: (typeof reads)[number]; idempotencyKey?: never }
	| { operation: Exclude<(typeof writes)[number], 'delete'>; idempotencyKey: string }
	| { operation: 'delete'; idempotencyKey: string; input: { id: string; confirm: true } }
);

/** Backend only. Supply the current deployment's PLAYBOOKS_CONNECTORS_URL and
 * PLAYBOOKS_CONNECTORS_KEY. Authorize the visitor before calling a method.
 * A failed request can have an unknown outcome. Never automatically replay writes. */
export function createSiteRuntime({ url, key }: { url: string; key: string }) {
	const gateway = new URL(url);
	if (
		typeof window !== 'undefined' ||
		!key?.trim() ||
		gateway.username ||
		gateway.password ||
		gateway.search ||
		gateway.hash ||
		!/\/connector-gateway\/?$/.test(gateway.pathname) ||
		(gateway.protocol !== 'https:' &&
			!(gateway.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname)))
	)
		throw new TypeError('A server-side plugin gateway and runtime key are required.');
	const base = gateway.href.replace(/\/$/, '');
	async function call(endpoint: string, input: unknown, signal?: AbortSignal, idempotencyKey?: string) {
		const response = await fetch(endpoint, {
			method: 'POST',
			redirect: 'error',
			cache: 'no-store',
			credentials: 'omit',
			signal,
			headers: {
				Authorization: 'Bearer ' + key,
				'Content-Type': 'application/json',
				...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
			},
			body: JSON.stringify(input),
		});
		if (!response.ok) throw new PlaybooksError(response.status, 'Plugin request failed.');
		const { data } = (await response.json().catch(() => undefined)) ?? {};
		if (!validReceipt(data)) throw new PlaybooksError(502, 'Plugin outcome unconfirmed.');
		return data;
	}
	const run = (async (...args: Parameters<SiteRuntimeRun>) => {
		const { operation, input, signal } = siteRuntimeInvocation(args);
		const data = await call(base + '/' + operation.path, input, signal);
		if (!checkSiteRuntimeResult(data, operation)) throw new PlaybooksError(502, 'Plugin outcome unconfirmed.');
		return data;
	}) as SiteRuntimeRun;
	return {
		run,
		async googleCalendar<K extends keyof CalendarOperations>(
			operation: K,
			input: CalendarOperations[K][0],
			signal?: AbortSignal,
		): Promise<CalendarOperations[K][1] & { requestId: string }> {
			if (typeof operation !== 'string' || !Object.hasOwn(results, operation))
				throw new TypeError('Unsupported Calendar operation.');
			const data = await call(base + '/google/calendar/' + operation, input, signal);
			if (!results[operation](data)) throw new PlaybooksError(502, 'Calendar outcome unconfirmed.');
			return data;
		},
		async n8n<K extends keyof N8nOperations>(
			operation: K,
			input: N8nOperations[K][0],
			signal?: AbortSignal,
		): Promise<N8nOperations[K][1] & { requestId: string }> {
			if (typeof operation !== 'string' || !Object.hasOwn(n8nResults, operation))
				throw new TypeError('Unsupported n8n operation.');
			const data = await call(base + '/n8n/' + operation, input, signal);
			if (!n8nResults[operation](data)) throw new PlaybooksError(502, 'Workflow outcome unconfirmed.');
			return data;
		},
		async attio(request: AttioCall, signal?: AbortSignal): Promise<Record<string, unknown> & { requestId: string }> {
			const { resource, operation, input, idempotencyKey } = request;
			if (!resources.includes(resource) || ![...reads, ...writes].includes(operation))
				throw new TypeError('Unsupported Attio operation.');
			if (writes.some(name => name === operation) && !idempotencyKey?.trim())
				throw new TypeError('Attio writes require an idempotency key.');
			if (operation === 'delete' && input.confirm !== true) throw new TypeError('Confirm the Attio deletion.');
			return call(
				base.slice(0, -'/connector-gateway'.length) + '/connectors/attio/' + resource + '/' + operation,
				input,
				signal,
				idempotencyKey,
			);
		},
	};
}
