import type { ConnectorCard, ConnectorComposer, ConnectorReview } from 'src/connector-cards.js';
import type { Transport } from 'src/transport.js';

export type ConnectorPublisher = { organization: string; domain: string; support: string; publicKey: string };
export type ConnectorEncodedGrid = {
	read: string;
	preview: string;
	publish: string;
	wrap: 'word' | 'preserve';
	align: 'left' | 'center' | 'right';
	verticalAlign: 'top' | 'center' | 'bottom';
	intervalSeconds: number;
	submission?: { accepted: string; matched: string };
	rejection?: { status: 400 | 403 | 409 | 422 | 423; message: string };
	tiles: (string | null)[];
	models: { name: string; rows: number; columns: number; arrayName?: string; override?: Record<string, string> }[];
	wire: {
		current: string;
		id: string;
		layout: string;
		body: string;
		status: string;
		accepted: string;
		created: string;
	};
};
export type ConnectorPresentation = {
	action?: string;
	detail?: string;
	failure?: { label: string; recovery: string };
	running: string;
	completed: string;
	icon: 'plug' | 'calendar' | 'file-lines' | 'database' | 'magnifying-glass' | 'box';
	group?: { noun: string; verb: 'Read' | 'Checked' | 'Reviewed'; fields: string[] };
} & ({ card?: never; composer?: never } | { card: ConnectorCard; composer?: ConnectorComposer });
/**
 * Author one reusable preview. The host supplies identity and time, and the
 * Operator chooses result or supporting evidence separately on each read.
 */
export function connectorPresentation<
	T extends ConnectorPresentation & {
		action: string;
		failure: { label: string; recovery: string };
	},
>(presentation: T): T {
	const { action, running, completed, failure, card } = presentation;
	if (Object.hasOwn(presentation, 'cardRole') || (card && Object.hasOwn(card, 'cardRole')))
		throw new Error('The Operator chooses card placement for each read.');
	const labels = [
		action,
		running,
		completed,
		failure.label,
		failure.recovery,
		...(presentation.detail !== undefined ? [presentation.detail] : []),
		...(card ? [card.fallback] : []),
	];
	if (
		running.trim() === completed.trim() ||
		labels.some(
			(value, index) =>
				!value.trim() ||
				value.length > (index < 4 ? 120 : 300) ||
				/[\p{Cc}\p{Bidi_Control}<>]|^(?:used|using) a tool$/iu.test(value.trim()),
		)
	)
		throw new Error('Provide distinct activity labels and plain text recovery guidance.');
	return presentation;
}

export type ConnectorRoute = {
	path: string;
	fields?: string[];
} & (
	| { method: 'GET'; effect: 'read'; presentation?: ConnectorPresentation & { composer?: never } }
	| {
			method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
			effect: 'standard' | 'destructive' | 'external_irreversible';
			presentation?: ConnectorPresentation & { group?: never };
	  }
);
/** Reviewed personal Chat presentation on a pinned, signed official source release. */
export type ConnectorSourcePresentation = { card: ConnectorCard; composer?: ConnectorComposer };
export type ConnectorManifest = {
	sourceRevision?: string;
	format: 1;
	key: string;
	version: string;
	audience: 'private' | 'workspace' | 'community' | 'official';
	name: string;
	description: string;
	operations: string[];
	presentations?: Record<string, ConnectorSourcePresentation>;
	publisher?: ConnectorPublisher;
	evidence?: { operations: Record<string, string>; gallery: string[] };
	http?: {
		host: string;
		setup?: string;
		apiKeyHeader?: 'X-API-Key' | 'Authorization' | `X-${string}-Token`;
		encodedGrid?: ConnectorEncodedGrid;
		oauth?: { grant: 'client_credentials'; tokenPath: string; scopes: string[] };
		authentication: 'none' | 'oauth2' | 'apiKey';
		routes: Record<string, ConnectorRoute>;
	};
};
export type ConnectorProposal =
	| { kind: 'package'; manifest: ConnectorManifest }
	| {
			kind: 'claim';
			claim: {
				sourceRevision?: string;
				key: string;
				publisher: ConnectorPublisher;
				identity: string;
				domainControl: string;
				productAuthority: string;
				maintenanceTerms: string;
			};
	  };
export type ConnectorPackageTarget = { uuid: string; digest: string };
export type ConnectorPackageInvocation = ConnectorPackageTarget & {
	operation: string;
	requestId: string;
	input: Record<string, string | number | boolean>;
	confirmation?: string;
};
type ConnectorExecution = ConnectorPackageTarget & {
	requestId: string;
	key: string;
	version: string;
	operation: string;
	presentation?: ConnectorPresentation;
};
export type ConnectorPackagePreview = ConnectorExecution & {
	preview: {
		host: string;
		method: ConnectorRoute['method'];
		path: string;
		effect: ConnectorRoute['effect'];
		fields: ConnectorPackageInvocation['input'];
		destination?: string;
		grantRevision?: string;
		confirmation: string;
	};
	draft?: ConnectorReview;
};
export type ConnectorPackageReceipt = ConnectorExecution & {
	state: 'submitted' | 'acknowledged';
	detail?: string;
	result: unknown;
	card?: ConnectorCard<string>;
};
type ExampleValue = string | number | boolean | null;
type ExampleRow = Record<string, ExampleValue>;
type ExampleFields = Record<string, ExampleValue | ExampleRow | (ExampleValue | ExampleRow)[]>;
export type ConnectorSampleInput = {
	operation: string;
	input?: ExampleFields;
	result?: ExampleFields;
	rows?: number;
	columns?: number;
};
/** Inert example. This draft has no approval revision or execution confirmation. */
export type ConnectorPackageSample = ConnectorSampleInput & {
	card?: ConnectorCard<string>;
	draft?: Omit<ConnectorReview, 'revision'>;
	validation?: string;
};
export type ConnectorProposalPreview = {
	key: string;
	digest: string;
	revision: string | null;
	active: boolean;
	signatureRequired: boolean;
	previewOnly?: boolean;
	requiresPublisher?: boolean;
	requiresAdapter?: boolean;
	host?: string;
	setup?: string;
	authentication?: string;
	apiKeyHeader?: string;
	tokenPath?: string;
	scopes?: string[];
	permissions?: {
		name: string;
		effect: string;
		method?: ConnectorRoute['method'];
		path?: string;
		presentation?: ConnectorPresentation | ConnectorSourcePackage['operations'][number]['presentation'];
		routes?: string[];
		executionOwners?: Record<string, string>;
		readback?: string | null;
		verification?: Record<string, unknown> | null;
	}[];
	sourcePackage?: Omit<ConnectorSourcePackage, 'published' | 'ownership'>;
	sampleOperations?: string[];
	sample?: ConnectorPackageSample;
	added?: string[];
	changed?: string[];
	removed?: string[];
};
export type ConnectorSourcePackage = {
	format: 1;
	status: 'active';
	scopes: string[];
	key: string;
	name: string;
	sourceRevision: string;
	behavior?: Readonly<Record<string, unknown>>;
	published: boolean;
	ownership: 'preview_only' | 'unclaimed' | 'submitted' | 'disputed' | 'maintainer' | 'claimed';
	operations: {
		name: string;
		routes: string[];
		executionOwners: Record<string, string>;
		inputSchema: Record<string, unknown> | null;
		outputSchema: Record<string, unknown> | null;
		presentation?: {
			running: string;
			completed: string;
			failure?: { label: string; recovery: string };
			action: string;
			card?: ConnectorCard;
			composer?: ConnectorComposer;
			icon: string;
			submitted?: { label: string; detail: string; matched?: string };
			title?: { field: string; property?: string; header?: 'subject' } | { fileName: true };
			fileNames?: { field: string; alternate?: string };
			resultCount?: { field: string; alternate?: string; singular: string; plural: string };
			detail?: string;
			uncertain?: string;
			group?: { noun: string; fields: string[]; scope?: string[]; verb?: 'Checked' | 'Read' | 'Reviewed' };
		};
		effect: string;
		readback: string | null;
		verification: Record<string, unknown> | null;
	}[];
};
export class ConnectorPackages {
	#transport: Transport;
	constructor(transport: Transport) {
		this.#transport = transport;
	}
	async sources(key?: string): Promise<ConnectorSourcePackage[]> {
		return (await this.#transport.request('/connector-packages/sources', 'GET', undefined, key ? { key } : {})).data;
	}
	async list() {
		return (await this.#transport.request('/connector-packages')).data;
	}
	async preview(proposal: ConnectorProposal, sample?: ConnectorSampleInput): Promise<ConnectorProposalPreview> {
		const body = sample ? { proposal, sample } : proposal;
		return (await this.#transport.request('/connector-packages/preview', 'POST', body)).data;
	}
	async submit(input: { proposal: ConnectorProposal; digest: string; signature?: string }) {
		return (await this.#transport.request('/connector-packages/submit', 'POST', input)).data;
	}
	async receipts(key?: string): Promise<
		Array<
			ConnectorExecution & {
				createdAt: string;
				state: 'pending' | 'acknowledged' | 'consumed' | 'rejected' | 'submitted' | 'unconfirmed';
				effect: string;
			}
		>
	> {
		return (await this.#transport.request('/connector-packages/receipts', 'GET', undefined, key ? { key } : {})).data;
	}
	execute(input: ConnectorPackageInvocation & { confirmation?: undefined }): Promise<ConnectorPackagePreview>;
	execute(input: ConnectorPackageInvocation & { confirmation: string }): Promise<ConnectorPackageReceipt>;
	execute(input: ConnectorPackageInvocation): Promise<ConnectorPackagePreview | ConnectorPackageReceipt>;
	async execute(input: ConnectorPackageInvocation) {
		return (await this.#transport.request('/connector-packages/execute', 'POST', input)).data;
	}
	async manage(
		input: ConnectorPackageTarget &
			({ action: 'share' | 'remove' | 'withdraw' } | { action: 'install'; previous: string | null }),
	) {
		return (await this.#transport.request('/connector-packages/manage', 'POST', input)).data;
	}
}
