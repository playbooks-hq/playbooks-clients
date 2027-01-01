import { PlaybooksError } from 'src/error.js';
import type { PluginCard, PluginComposer, PluginReview, PluginSourceCard } from 'src/plugin-cards.js';
import type { Transport } from 'src/transport.js';

export type PluginPublisher = { organization: string; domain: string; support: string; publicKey: string };
export type PluginEncodedGrid = {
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
export type PluginPresentation = {
	action?: string;
	detail?: string;
	failure?: { label: string; recovery: string };
	running: string;
	completed: string;
	icon: 'plug' | 'calendar' | 'file-lines' | 'database' | 'magnifying-glass' | 'box';
	group?: { noun: string; verb: 'Read' | 'Checked' | 'Reviewed'; fields: string[] };
	grouping?: never;
} & ({ card?: never; composer?: never } | { card: PluginCard; composer?: PluginComposer });
/**
 * Author one reusable preview. The host supplies identity and time, and the
 * Operator chooses result or supporting evidence separately on each read.
 */
export function pluginPresentation<
	T extends PluginPresentation & {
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
export type PluginResourceChoice = {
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
export function pluginResourceChoice(choice: Omit<PluginResourceChoice, 'version'>): PluginResourceChoice {
	return { ...choice, version: 1 };
}

type WritePresentation = PluginPresentation & { group?: never };
export type PluginHttpMapping = {
	/** Map a declared non-path input onto a named provider query or JSON field. */
	request?: Record<string, string>;
} & (
	| {
			/** Project result aliases from own-field paths. Paths have at most six segments. */
			response: Record<string, string[]>;
			/** Copy the opaque next cursor into nextCursor for a caller-managed GET. */
			pagination?: { inputField: string; resultPath: string[] };
	  }
	| { response?: never; pagination?: never }
);
export type PluginRoute = {
	path: string;
	fields?: string[];
} & (
	| {
			method: 'GET';
			effect: 'read';
			mapping?: PluginHttpMapping;
			presentation?: PluginPresentation & { composer?: never };
			resourceChoice?: never;
	  }
	| ({
			method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
			effect: 'standard' | 'destructive' | 'external_irreversible';
			mapping?: PluginHttpMapping & { pagination?: never };
	  } & (
			| { resourceChoice?: never; presentation?: WritePresentation }
			| { resourceChoice: PluginResourceChoice; presentation: WritePresentation & { card: PluginCard } }
	  ))
);
/** Reviewed personal Chat presentation on a pinned, signed official source release. */
export type PluginSourcePresentation =
	| { card: PluginCard; composer?: PluginComposer; grouping?: never }
	| {
			card: PluginSourceCard;
			composer?: never;
			/** Override display only for native Chat reads with a source-declared group. */
			grouping?: 'individual' | 'grouped';
	  };
export type PluginTrustedConsumer = 'chat' | 'project_operator' | 'application' | 'agent';
/** A consumer ceiling on a signed Official native release. Review and live grants still apply. */
export type PluginTrustedConsumers = { consumers: Record<string, PluginTrustedConsumer[]> };
export type PluginManifest = {
	sourceRevision?: string;
	packageFilesDigest?: string;
	format: 1;
	key: string;
	version: string;
	audience: 'private' | 'workspace' | 'community' | 'official';
	name: string;
	description: string;
	operations: string[];
	presentations?: Record<string, PluginSourcePresentation>;
	trusted?: PluginTrustedConsumers;
	publisher?: PluginPublisher;
	evidence?: { operations: Record<string, string>; gallery: string[] };
	http?: {
		host: string;
		setup?: string;
		apiKeyHeader?: 'X-API-Key' | 'Authorization' | `X-${string}-Token`;
		encodedGrid?: PluginEncodedGrid;
		oauth?: { grant: 'client_credentials'; tokenPath: string; scopes: string[] };
		authentication: 'none' | 'oauth2' | 'apiKey';
		routes: Record<string, PluginRoute>;
	};
};
export type PluginPackageProposal = { kind: 'package'; manifest: PluginManifest };
export type PluginProposal =
	| PluginPackageProposal
	| {
			kind: 'claim';
			claim: {
				sourceRevision?: string;
				key: string;
				publisher: PluginPublisher;
				identity: string;
				domainControl: string;
				productAuthority: string;
				maintenanceTerms: string;
			};
	  };
export type PluginPackageTarget = { uuid: string; digest: string };
export type PluginPackageConnectionPin = { connectionId: string; revision: string };
export type PluginPackageConnection = PluginPackageConnectionPin & { name: string; chat: boolean };
export type PluginPackageEntry = PluginPackageTarget & {
	key: string;
	state: string;
	sourceRevision?: string | null;
	installed: boolean;
	connections: PluginPackageConnection[];
	previous: string | null;
	eligible: boolean;
	mine: boolean;
	proposal?: PluginProposal;
} & PluginOperationDiff;
/** Server comparison against the relevant prior installed revision. */
export type PluginOperationDiff = {
	added: string[];
	changed: string[];
	removed: string[];
	consumerChanges?: { operation: string; added: PluginTrustedConsumer[]; removed: PluginTrustedConsumer[] }[];
};
/** Declared evidence capability for a native write, independent of a request result. */
export type PluginWriteEvidence = {
	registration: {
		executor: 'registered_operation' | 'workspace_adapter';
		readbackPlan: boolean;
		interruptedObserver: boolean;
	};
	immediate: {
		response:
			| 'submitted'
			| 'provider_response'
			| 'conditional_submission'
			| 'registered_acknowledgement'
			| 'provider_response_checkpoint'
			| 'observed_after_submission'
			| 'checked_batch_response'
			| 'handler_response';
		verification: 'none' | 'checked_response' | 'adapter_readback' | 'conditional_adapter_readback';
	};
	interruptedRecovery:
		| { mode: 'none' }
		| { mode: 'response_checkpoint' | 'registered_observer' | 'local_finalization_checkpoint'; method: string };
	conditionalCallback: 'none' | 'signed_provider_event';
	retryUncertain: false;
};

/** An inventory declaration. It does not establish entitlement or live acceptance. */
export type PluginToolDescriptor = {
	id: string;
	operation: string;
	name: string;
	description: string;
	consumers: string[];
	effect: PluginRoute['effect'] | 'provider_managed';
	access: {
		authentication: string;
		scopeBasis: 'plugin_declaration';
		scopes: string[];
		connectionRequired: boolean;
		connectionScope: string | null;
		assignmentScope: string | null;
	};
	approval: { mode: 'consumer_policy' | 'explicit_request'; consequential: boolean | null };
	verification: {
		method: string;
		independentRecovery: boolean | null;
		acknowledgement: string | null;
		liveAcceptance: 'not_established';
		conditionalMethod?: string;
		requiresSignedCallback?: boolean;
		responseEvidence?: string;
		recoveryEvidence?: string;
		writeEvidence?: PluginWriteEvidence;
	};
};
export type PluginPackageInvocation = PluginPackageTarget & {
	operation: string;
	requestId: string;
	input: Record<string, string | number | boolean>;
	confirmation?: string;
} & (PluginPackageConnectionPin | { connectionId?: never; revision?: never });
type PluginExecution = PluginPackageTarget & {
	requestId: string;
	key: string;
	version: string;
	operation: string;
	connectionId?: string;
	revision?: string;
	connectionName?: string;
	presentation?: PluginPresentation;
};
export type PluginPackagePreview = PluginExecution & {
	preview: {
		host: string;
		method: PluginRoute['method'];
		path: string;
		effect: PluginRoute['effect'];
		fields: PluginPackageInvocation['input'];
		destination?: string;
		grantRevision?: string;
		/** Encoded-grid publication must reference an acknowledged invocation of this preview operation. */
		previewOperation?: string;
		confirmation: string;
	};
	draft?: PluginReview;
};
export type PluginPackageReceipt = PluginExecution & {
	state: 'submitted' | 'acknowledged';
	detail?: string;
	result: unknown;
	card?: PluginCard<string>;
};
/** The admitted Connection is optional for unbound operations and older receipts. IDs and revisions are opaque. */
export type PluginPackageReceiptHistoryEntry = PluginExecution & {
	createdAt: string;
	state: 'pending' | 'acknowledged' | 'consumed' | 'rejected' | 'submitted' | 'unconfirmed';
	effect: string;
};
type ExampleValue = string | number | boolean | null;
type ExamplePreviousDepth = [never, 0, 1, 2, 3, 4, 5];
type ExampleNode<Depth extends 0 | 1 | 2 | 3 | 4 | 5 | 6> =
	| ExampleValue
	| (Depth extends 0
			? never
			: ExampleNode<ExamplePreviousDepth[Depth]>[] | { [key: string]: ExampleNode<ExamplePreviousDepth[Depth]> });
type ExampleFields = Record<string, ExampleNode<6>>;
export type PluginSampleInput = {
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
export type PluginPackageSample = PluginSampleInput & {
	card?: PluginCard<string>;
	draft?: Omit<PluginReview, 'revision'>;
	validation?: string;
};
export type PluginProposalDiagnostic = {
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
export type PluginSampleValidation = {
	/** Zero-based position in the supplied samples. */
	index: number;
	operation?: string;
	evidence: 'inert_sample';
	status: 'rendered' | 'failed' | 'unavailable';
	code?: 'sample_invalid' | 'sample_unavailable' | 'sample_incomplete';
};
export type PluginProposalValidation = {
	kind: 'validation';
	/** Static checks only. Inspect each sample separately. */
	status: 'passed' | 'failed';
	evidence: 'static';
	sourceRevision: string | null;
	digest: string | null;
	diagnostics: PluginProposalDiagnostic[];
	samples: PluginSampleValidation[];
	tools?: PluginToolDescriptor[];
};
export type PluginProposalPreview = {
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
		method?: PluginRoute['method'];
		path?: string;
		mapping?: PluginHttpMapping;
		trustedConsumers?: PluginTrustedConsumer[];
		presentation?: PluginPresentation | PluginSourcePackage['operations'][number]['presentation'];
		routes?: string[];
		executionOwners?: Record<string, string>;
		readback?: string | null;
		verification?: Record<string, unknown> | null;
	}[];
	sourcePackage?: Omit<PluginSourcePackage, 'published' | 'ownership'>;
	sampleOperations?: string[];
	sample?: PluginPackageSample;
	tools?: PluginToolDescriptor[];
} & Partial<PluginOperationDiff>;
export type PluginSourcePackage = {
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
			card?: PluginSourceCard;
			composer?: PluginComposer;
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

export type PluginSourceDraft = Pick<
	PluginManifest,
	'version' | 'description' | 'packageFilesDigest' | 'presentations' | 'trusted' | 'evidence'
> & {
	name?: string;
	publisher: PluginPublisher;
	operations: readonly string[];
};

export type PluginNativeSourceProposal = PluginPackageProposal & {
	manifest: PluginManifest & { audience: 'official'; sourceRevision: string; http?: never; publisher: PluginPublisher };
};

/** Prepare an Official native draft from an exact source revision and an explicit operation subset. */
export function pluginSourceProposal(
	source: Pick<PluginSourcePackage, 'status' | 'key' | 'name' | 'sourceRevision'> & {
		operations: readonly { name: string; routes: readonly string[] }[];
	},
	{
		version,
		description,
		name = source?.name,
		publisher,
		operations,
		packageFilesDigest,
		presentations,
		trusted,
		evidence,
	}: PluginSourceDraft,
): PluginNativeSourceProposal {
	if (
		source?.status !== 'active' ||
		typeof source.key !== 'string' ||
		!source.key.trim() ||
		typeof source.sourceRevision !== 'string' ||
		!/^[a-f0-9]{64}$/.test(source.sourceRevision) ||
		!Array.isArray(source.operations)
	)
		throw new PlaybooksError(422, 'Supply an active plugin source with its exact source revision.');
	const routed = new Set(
		source.operations.filter(operation => Array.isArray(operation?.routes) && operation.routes.length).map(o => o.name),
	);
	if (
		!Array.isArray(operations) ||
		!operations.length ||
		operations.length > 120 ||
		new Set(operations).size !== operations.length ||
		operations.some(operation => typeof operation !== 'string' || !routed.has(operation))
	)
		throw new PlaybooksError(422, 'Choose distinct operations with delivery routes in this source revision.');
	const selected = new Set(operations);
	if (
		Object.keys(presentations ?? {}).some(operation => !selected.has(operation)) ||
		Object.keys(evidence?.operations ?? {}).some(operation => !selected.has(operation))
	)
		throw new PlaybooksError(422, 'Use only selected operations in source proposal declarations.');
	if (trusted) {
		const entries = Object.entries(trusted.consumers ?? {});
		const consumers = new Set(['chat', 'project_operator', 'application', 'agent']);
		if (
			entries.length !== selected.size ||
			entries.some(
				([operation, values]) =>
					!selected.has(operation) ||
					!Array.isArray(values) ||
					!values.length ||
					new Set(values).size !== values.length ||
					values.some(value => !consumers.has(value)),
			)
		)
			throw new PlaybooksError(422, 'Declare distinct trusted consumers for every selected operation.');
	}
	if (typeof name !== 'string' || !name.trim())
		throw new PlaybooksError(422, 'Provide a name for the source proposal.');
	return {
		kind: 'package',
		manifest: {
			format: 1,
			key: source.key,
			sourceRevision: source.sourceRevision,
			name,
			version,
			description,
			audience: 'official',
			operations: [...operations],
			publisher,
			...(packageFilesDigest !== undefined && { packageFilesDigest }),
			...(presentations && { presentations }),
			...(trusted && { trusted }),
			...(evidence && { evidence }),
		},
	};
}

export class PluginPackages {
	#transport: Transport;
	constructor(transport: Transport) {
		this.#transport = transport;
	}
	async sources(key?: string): Promise<PluginSourcePackage[]> {
		return (await this.#transport.request('/plugin-packages/sources', 'GET', undefined, key ? { key } : {})).data;
	}
	async list(): Promise<PluginPackageEntry[]> {
		return (await this.#transport.request('/plugin-packages')).data;
	}
	async preview(proposal: PluginProposal, sample?: PluginSampleInput): Promise<PluginProposalPreview> {
		const body = sample ? { proposal, sample } : proposal;
		return (await this.#transport.request('/plugin-packages/preview', 'POST', body)).data;
	}
	/** Check the draft and up to six inert samples without submitting or executing it. */
	async validate(proposal: PluginProposal, samples?: readonly PluginSampleInput[]): Promise<PluginProposalValidation> {
		if (samples !== undefined && (!Array.isArray(samples) || samples.length > 6))
			throw new PlaybooksError(422, 'Provide an array of up to six plugin samples.');
		const body = { validate: true, proposal, samples };
		const { data } = await this.#transport.request('/plugin-packages/preview', 'POST', body);
		if (
			data?.kind !== 'validation' ||
			data.evidence !== 'static' ||
			!['passed', 'failed'].includes(data.status) ||
			!Array.isArray(data.diagnostics) ||
			!Array.isArray(data.samples) ||
			data.samples.length !== (samples?.length ?? 0) ||
			data.samples.some(
				(sample: PluginSampleValidation, index: number) =>
					sample?.evidence !== 'inert_sample' ||
					sample.index !== index ||
					!['rendered', 'failed', 'unavailable'].includes(sample.status),
			)
		)
			throw new PlaybooksError(502, 'The server returned an invalid plugin validation report.');
		return data;
	}
	async submit(input: { proposal: PluginProposal; digest: string; signature?: string }) {
		return (await this.#transport.request('/plugin-packages/submit', 'POST', input)).data;
	}
	async receipts(key?: string): Promise<PluginPackageReceiptHistoryEntry[]> {
		return (await this.#transport.request('/plugin-packages/receipts', 'GET', undefined, key ? { key } : {})).data;
	}
	/** Official HTTP and authenticated operations require a connection pin. Keep both pins for confirmation. */
	execute(input: PluginPackageInvocation & { confirmation?: undefined }): Promise<PluginPackagePreview>;
	execute(input: PluginPackageInvocation & { confirmation: string }): Promise<PluginPackageReceipt>;
	execute(input: PluginPackageInvocation): Promise<PluginPackagePreview | PluginPackageReceipt>;
	async execute(input: PluginPackageInvocation) {
		return (await this.#transport.request('/plugin-packages/execute', 'POST', input)).data;
	}
	async manage(
		input: PluginPackageTarget &
			({ action: 'share' | 'remove' | 'withdraw' } | { action: 'install'; previous: string | null }),
	) {
		return (await this.#transport.request('/plugin-packages/manage', 'POST', input)).data;
	}
}
