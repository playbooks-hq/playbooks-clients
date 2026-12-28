import type { ConnectorCard, ConnectorComposer, ConnectorReview, ConnectorSourceCard } from 'src/connector-cards.js';
import { PlaybooksError } from 'src/error.js';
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
	grouping?: never;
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

/** Bind a signed Community HTTP write target to rows from a prior GET in installed Chat. */
export type ConnectorResourceChoice = {
	version: 1;
	/** Target input on the write. Leave this field out of the static Composer fields. */
	field: string;
	label: string;
	/** One to twenty distinct targets and labels in a named array on the read result. */
	source: { operation: string; arrayField: string; valueField: string; labelField: string };
	/** Up to eight distinct read and write field pairs whose values must match. */
	scope?: { readField: string; writeField: string }[];
};

/** Describe the source of the options. Server checks access and resolves the current target. */
export function connectorResourceChoice(choice: Omit<ConnectorResourceChoice, 'version'>): ConnectorResourceChoice {
	return { ...choice, version: 1 };
}

type WritePresentation = ConnectorPresentation & { group?: never };
export type ConnectorRoute = {
	path: string;
	fields?: string[];
} & (
	| {
			method: 'GET';
			effect: 'read';
			presentation?: ConnectorPresentation & { composer?: never };
			resourceChoice?: never;
	  }
	| ({
			method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
			effect: 'standard' | 'destructive' | 'external_irreversible';
	  } & (
			| { resourceChoice?: never; presentation?: WritePresentation }
			| { resourceChoice: ConnectorResourceChoice; presentation: WritePresentation & { card: ConnectorCard } }
	  ))
);
/** Reviewed personal Chat presentation on a pinned, signed official source release. */
export type ConnectorSourcePresentation =
	| { card: ConnectorCard; composer?: ConnectorComposer; grouping?: never }
	| {
			card: ConnectorSourceCard;
			composer?: never;
			/** Override display only for native Chat reads with a source-declared group. */
			grouping?: 'individual' | 'grouped';
	  };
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
		/** Encoded-grid publication must reference an acknowledged invocation of this preview operation. */
		previewOperation?: string;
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
type ExamplePreviousDepth = [never, 0, 1, 2, 3, 4, 5];
type ExampleNode<Depth extends 0 | 1 | 2 | 3 | 4 | 5 | 6> =
	| ExampleValue
	| (Depth extends 0
			? never
			: ExampleNode<ExamplePreviousDepth[Depth]>[] | { [key: string]: ExampleNode<ExamplePreviousDepth[Depth]> });
type ExampleFields = Record<string, ExampleNode<6>>;
export type ConnectorSampleInput = {
	operation: string;
	input?: ExampleFields;
	/**
	 * Wrap native root-array results in { rows: [...] }. For a resource choice,
	 * supply the fictional GET result here alongside the write's input.
	 */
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
export type ConnectorProposalDiagnostic = {
	code:
		| 'manifest_invalid'
		| 'source_revision_changed'
		| 'proposal_incompatible'
		| 'release_profile_unsupported'
		| 'release_host_mismatch'
		| 'route_path_invalid'
		| 'route_effect_invalid'
		| 'route_source_host_mismatch';
	reason: string;
	area: 'manifest' | 'source' | 'release' | 'route';
	field?: string;
	operation?: string;
	route?: string;
};
export type ConnectorSampleValidation = {
	/** Zero-based position in the supplied samples. */
	index: number;
	operation?: string;
	evidence: 'inert_sample';
	status: 'rendered' | 'failed' | 'unavailable';
	code?: 'sample_invalid' | 'sample_unavailable' | 'sample_incomplete';
};
export type ConnectorProposalValidation = {
	kind: 'validation';
	/** Static checks only. Inspect each sample separately. */
	status: 'passed' | 'failed';
	evidence: 'static';
	sourceRevision: string | null;
	digest: string | null;
	diagnostics: ConnectorProposalDiagnostic[];
	samples: ConnectorSampleValidation[];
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
			card?: ConnectorSourceCard;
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
	/** Check the draft and up to six inert samples without submitting or executing it. */
	async validate(
		proposal: ConnectorProposal,
		samples?: readonly ConnectorSampleInput[],
	): Promise<ConnectorProposalValidation> {
		if (samples !== undefined && (!Array.isArray(samples) || samples.length > 6))
			throw new PlaybooksError(422, 'Provide an array of up to six connector samples.');
		const body = { validate: true, proposal, samples };
		const { data } = await this.#transport.request('/connector-packages/preview', 'POST', body);
		if (
			data?.kind !== 'validation' ||
			data.evidence !== 'static' ||
			!['passed', 'failed'].includes(data.status) ||
			!Array.isArray(data.diagnostics) ||
			!Array.isArray(data.samples) ||
			data.samples.length !== (samples?.length ?? 0) ||
			data.samples.some(
				(sample: ConnectorSampleValidation, index: number) =>
					sample?.evidence !== 'inert_sample' ||
					sample.index !== index ||
					!['rendered', 'failed', 'unavailable'].includes(sample.status),
			)
		)
			throw new PlaybooksError(502, 'The server returned an invalid connector validation report.');
		return data;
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
