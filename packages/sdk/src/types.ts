import type { PluginPackageTarget } from 'src/plugin-packages.js';

/** Server-side credentials are supplied explicitly; no local configuration is read. */
export interface ClientOptions {
	apiKey?: string;
	baseUrl?: string;
}

export interface PageMeta {
	pagination: 'page';
	page: number;
	pageSize: number;
	totalRecords: number;
	hasMore: boolean;
	[key: string]: unknown;
}
export interface CursorMeta {
	pagination: 'cursor';
	pageSize: number;
	hasMore: boolean;
	nextCursor: string | null;
	[key: string]: unknown;
}
export type Page = PageMeta | CursorMeta;

export interface ApiResponse<T, Meta = Page> {
	data: T;
	meta?: Meta;
}

/** Core fields derived from Server's public schemas and serializers. */
export interface WorkspaceSummary {
	id: number;
	uuid: string;
	name: string;
}

export interface WorkspaceData extends WorkspaceSummary {
	type?: 'personal' | 'collaborative';
	thumbnail?: string | null;
	description?: string | null;
	tagline?: string | null;
	visibility?: string;
	createdAt?: string;
	updatedAt?: string;
}

export type ResourceVisibility = 'workspace' | 'private';
export type ResourceRole = 'admin' | 'editor' | 'viewer';
export interface ResourceAccess {
	role: ResourceRole | null;
	external: boolean;
	capabilities: Record<string, boolean>;
}

export interface ProjectData {
	visibility: ResourceVisibility;
	access: ResourceAccess;
	id: number;
	uuid: string;
	ownerUserId: number;
	createdByUserId?: number | null;
	name: string;
	description?: string | null;
	thumbnail?: string | null;
	status?: string;
	executionProfile?: 'application' | 'test';
	parentProjectId?: number | null;
	resourceRevision?: string;
	childContext?: {
		profile: 'test';
		executionProjectId: number;
		parentProjectId: number;
		parentId: string;
		parentName: string;
		projectTestId: number;
		testId: string;
	};
	workspaceId?: number | null;
	promptId?: number | null;
	archived?: boolean;
	archivedAt?: string | null;
	lifecycleState?: string;
	duplicationPending?: boolean;
	createdAt?: string;
	updatedAt?: string;
}

export interface ProjectGetOptions {
	include?: string;
	testId?: Identifier;
}

export interface ProjectListOptions {
	include?: string;
	/** Pages are zero-based. */
	page?: number;
	pageSize?: number;
	query?: string;
	view?: 'all' | 'owner' | 'collaborator' | 'pinned' | 'archived';
	sortProp?: 'id' | 'name' | 'createdAt' | 'updatedAt';
	sortValue?: 'asc' | 'desc';
}

export type Identifier = string | number;
export interface RecordData {
	id?: Identifier;
	uuid?: string;
	name?: string;
	status?: string;
	[key: string]: unknown;
}
export interface ListOptions {
	page?: number;
	pageSize?: number;
	query?: string;
	include?: string;
	sortProp?: string;
	sortValue?: 'asc' | 'desc';
	sort?: string;
	available?: boolean;
}
export interface WorkspaceUpdate {
	name?: string;
	thumbnail?: string | null;
	tagline?: string | null;
	description?: string | null;
	visibility?: 'public' | 'private';
	urls?: Record<string, string>;
}
export interface ProjectCreate {
	name?: string;
	description?: string;
}
export interface ProjectUpdate {
	revision?: string;
	name?: string;
	description?: string;
	thumbnail?: string | null;
}
export interface NamedInput {
	name?: string;
	description?: string;
}
export interface LibraryInput {
	name?: string;
	files?: Record<string, string>;
	revision?: string;
}
export interface SettingsInput {
	mode?: 'plan' | 'execute';
	deliveryMode?: 'queue' | 'steer';
	instructions?: string;
	modelId?: number;
	permissions?: 'autonomous' | 'critical' | 'all';
	opinionPolicy?: string;
	inferenceProviderMode?: string;
	inferenceProjectPluginId?: number | null;
	revision?: string;
}
export interface CommandReference {
	uuid: string;
	revision: string;
}
export interface CommandListOptions {
	query?: string;
	archived?: boolean;
}
interface CommandConfiguration {
	modelId: number | null;
	reasoningEffort: string | null;
	designId: string | null;
	skillIds: string[];
	fileIds: string[];
	pluginIds: string[];
	mcpIds: string[];
}
export interface CommandCreate extends Partial<CommandConfiguration> {
	name: string;
	slug: string;
	description: string;
	instructions: string;
}
export interface CommandDefinitionReference {
	key: string;
	name: string;
}
export interface CommandDefinition {
	schemaVersion: 1;
	kind: 'command';
	name: string;
	slug: string;
	description: string;
	instructions: string;
	configuration?: {
		model?: CommandDefinitionReference;
		reasoningEffort?: 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
		design?: CommandDefinitionReference;
		skills?: CommandDefinitionReference[];
		files?: CommandDefinitionReference[];
		plugins?: CommandDefinitionReference[];
		mcps?: CommandDefinitionReference[];
	};
}
export interface CommandDefinitionInput {
	definition: CommandDefinition;
	bindings?: Record<string, string | number>;
}
export interface CommandDefinitionValidation {
	valid: boolean;
	issues: { path: string; message: string }[];
	requirements: (CommandDefinitionReference & { type: 'model' | 'design' | 'skill' | 'file' | 'plugin' | 'mcp' })[];
}
export interface CommandData extends CommandReference, CommandConfiguration {
	name: string;
	slug: string;
	description: string;
	instructions: string;
	archived: boolean;
}
export type CommandUpdate = Partial<CommandCreate> & { revision: string };
export type CommandDuplicate = Partial<Pick<CommandCreate, 'name' | 'slug'>> & { revision: string };

export interface MessageInput {
	attachments?: { mediaId: number }[];
	text: string;
	mode?: 'plan' | 'execute';
	modelId?: number;
	deliveryMode?: 'queue' | 'steer';
	replyToMessageId?: number;
	maxCredits?: number | null;
	idempotencyKey?: string;
}
export type MessageCreate =
	| MessageInput
	| (Omit<MessageInput, 'text' | 'deliveryMode'> & {
			command: CommandReference;
			text?: string;
			deliveryMode?: 'queue';
			reasoningEffort?: string | null;
			designSelection?: { designId: number | null };
	  });
export interface MessageUpdate {
	command?: null;
	text?: string;
	queuedMode?: 'plan' | 'execute';
	queuedModelId?: number;
}
export interface MessageOptions {
	cursor?: string;
	pageSize?: number;
}
export interface FileUpload {
	name: string;
	content: Blob | Uint8Array;
	expectedRevision?: string | null;
}
export interface WaitOptions {
	timeoutMs?: number;
	signal?: AbortSignal;
}
export interface StreamOptions {
	signal: AbortSignal;
	onActivity?: () => void;
}
export interface StreamEvent {
	event: string;
	data: any;
}
export interface ScheduleReference {
	type: string;
	uuid: string;
	start: number;
	length: number;
	label: string;
}
export interface ScheduleAttachment {
	mediaId: number;
}

export interface ScheduleDestination {
	/** Omit to preserve the destination on update. Null starts a fresh conversation per occurrence. */
	targetConversationUuid?: string | null;
	dailyWindow?: { start: string; end: string; timezone: string; minutes: number } | null;
	/** Enabling delivery requires confirmation by the actor in Studio. */
	emailCondition?: 'off';
}

export type ChatScheduleTiming =
	| { frequency: 'interval'; intervalMinutes: number; dailyWindow?: ScheduleDestination['dailyWindow'] }
	| { frequency: 'manual'; time?: string; timezone?: string }
	| {
			frequency: 'daily' | 'weekdays' | 'weekly' | 'monthly';
			weekday?: number | null;
			monthDay?: number | null;
			time: string;
			timezone: string;
	  };
export type ChatScheduleInput = ChatScheduleTiming &
	ScheduleDestination & {
		name: string;
		instructions: string;
		references?: ScheduleReference[];
		attachments?: ScheduleAttachment[];
		enabled: boolean;
	};
export type ChatScheduleCreate = ChatScheduleInput & {
	idempotencyKey: string;
	originConversationId?: string;
	originMessageId?: number;
};
export type ChatScheduleMutation = { expectedRevision: number } & (
	| { action: 'update'; changes: Partial<ChatScheduleInput> }
	| { action: 'pause' | 'resume' | 'delete' }
	| { action: 'run'; idempotencyKey: string }
);
export interface ScheduleInput extends ScheduleDestination {
	originConversationId?: number;
	name: string;
	instructions: string;
	references?: ScheduleReference[];
	attachments?: ScheduleAttachment[];
	branchId?: number;
	enabled?: boolean;
	recurrence?: string | null;
	time?: string | null;
	timezone?: string | null;
}
export type TestScheduleInput = Omit<ScheduleInput, keyof ScheduleDestination> & { modelId?: number };
export type ScheduleUpdate<Input = ScheduleInput> = Partial<Omit<Input, 'originConversationId'>> & { revision: number };
export interface ScheduleRunInput {
	revision: number;
	requestKey: string;
}
export interface DomainData extends RecordData {
	uuid: string;
	name: string;
	verified: boolean;
	tasks: {
		verification: {
			host: string;
			type: 'TXT';
			value: string;
			ttl: number;
			lastCheckedAt?: string | null;
		} | null;
		[key: string]: unknown;
	};
}
export interface DnsRecordInput {
	type?: string;
	name?: string;
	value?: string;
	ttl?: number;
	priority?: number;
	port?: number;
	weight?: number;
}
export interface SourceInput {
	provider?: string;
	githubInstallationId?: number;
	githubRepositoryId?: number;
	workspaceConnectionId?: number;
	workspace?: string;
	repository?: string;
	repositoryId?: Identifier;
	namespaceId?: Identifier;
	repositoryName?: string;
	subdirectory?: string;
	preserveSource?: boolean;
}
export interface ActionReceipt extends RecordData {
	status?: string;
}

export type TemplateKind = 'artifact' | 'site' | 'workspace';
export type OwnedTemplateKind = TemplateKind | 'chat' | 'project';

export interface TemplateSetupRequirement {
	targetKey?: string;
	kind?: 'plugin' | 'mcp' | 'browser' | 'channel' | (string & {});
	key?: string;
	name?: string;
	requiresSetup?: boolean;
}

export interface TemplatePackageItem {
	name?: string;
	key?: string;
	path?: string;
	size?: number;
	artifactId?: string;
	versionId?: string;
	entryPoint?: string;
	category?: string;
	environment?: string;
	provider?: string;
	checksum?: string;
	requiresSetup?: boolean;
	setupVariables?: string[];
	missingDependencies?: Array<string | { name?: string; key?: string }>;
	pluginSetup?: Array<string | { name?: string; key?: string }>;
}

/** Safe inventory only; package bytes and account credentials are never returned here. */
export interface TemplatePackageSummary {
	format?: number;
	kind?: OwnedTemplateKind;
	files?: number | Array<{ targetKey: string; path: string; checksum: string }>;
	materials?: Array<{ key: string; kind: string; name: string }>;
	dependencies?: Array<{ targetKey: string; dependencyKey: string }>;
	targets?: Array<{
		key: string;
		kind: 'artifact' | 'site' | 'chat' | 'project';
		name: string;
		sourceFiles?: number;
		checksum?: string;
	}>;
	fileInventory?: TemplatePackageItem[];
	artifactInventory?: TemplatePackageItem[];
	services?: TemplatePackageItem[];
	runtimes?: TemplatePackageItem[];
	skills?: TemplatePackageItem[];
	designs?: TemplatePackageItem[];
	plugins?: TemplatePackageItem[];
	mcps?: TemplatePackageItem[];
	scheduleInventory?: TemplatePackageItem[];
	workerInventory?: TemplatePackageItem[];
	setupRequirements?: TemplateSetupRequirement[];
	agents?: number;
	chats?: number;
	projects?: number;
	artifacts?: number;
	sites?: number;
	workers?: number;
	schedules?: number;
	conversations?: number;
	excluded?: string[];
	configuration?: {
		instructions?: boolean;
		model?: { provider: string; providerModelId: string } | null;
		enabledTools?: string[];
		operatorRelease?: string;
		budget?: { creditBudget?: number | null; budgetStopNewWork?: boolean };
	};
}

export interface TemplateVersionData extends RecordData {
	uuid?: string;
	version?: string;
	major?: number;
	minor?: number;
	patch?: number;
	status?: string;
	notes?: string | null;
	publishedAt?: string | null;
	bundleSummary?: TemplatePackageSummary;
}

export interface TemplateData extends RecordData {
	kind?: OwnedTemplateKind;
	remixable?: boolean;
	description?: string | null;
	tagline?: string | null;
	liveUrl?: string | null;
	chatUuid?: string | null;
	projectUuid?: string | null;
	agentUuid?: string | null;
	visibility?: string;
	licenseId?: number;
	categoryIds?: number[];
	bundleSummary?: TemplatePackageSummary;
	currentVersion?: TemplateVersionData | null;
}
export interface MemberData extends RecordData {
	userId?: number;
	memberRole?: string;
	status?: 'active' | 'deactivated' | 'removing';
	deactivatedAt?: string | null;
	revision?: string;
}
export interface MemberListOptions extends ListOptions {
	role?: string;
	status?: 'active' | 'deactivated' | 'all';
}
export interface MemberGovernance {
	revision: string;
	member: { id: number; name: string };
	status: 'active' | 'deactivated' | 'removing';
	blockers: string[];
	capabilities: { canDeactivate: boolean; canReactivate: boolean; canReassign: boolean; canRemove: boolean };
	retention: { reason: string | null; expiresAt: string | null; status: string | null };
}
export interface ProjectAgentData extends RecordData {
	description?: string | null;
	revision?: string | number;
	projectId?: number;
	bindings?: EffectiveAgentPluginBinding[];
}
export interface ChatComposerOverrides {
	instructions?: string | null;
	modelId?: number | null;
	mode?: 'plan' | 'execute' | null;
	deliveryMode?: 'queue' | 'steer' | null;
	permissions?: 'autonomous' | 'critical' | 'all' | null;
}
export interface ChatData extends RecordData {
	id: number;
	uuid: string;
	workspace?: { uuid: string; name: string } | null;
	ownerUserId: number;
	creator?: { id: number; uuid: string; name: string } | null;
	revision: number;
	conversationId: number;
	conversation?: ConversationData;
}
export interface ChatCreate {
	idempotencyKey: string;
	name?: string;
}
export type ChatUpdate = { revision: number } & (
	| { action: 'rename'; name: string }
	| { action: 'archive' | 'restore' }
	| { action: 'delete'; confirmation: string }
);
export interface LibraryData extends RecordData {
	files?: Record<string, string>;
	revision?: string;
}
export interface ScheduleData extends Omit<RecordData, keyof ScheduleInput>, Omit<ScheduleInput, 'emailCondition'> {
	modelId?: number;
	emailCondition?: 'off' | 'on' | 'changes' | 'failures' | 'attention' | null;
	revision: number;
	projectId: number;
	projectAgentId?: number | null;
	projectTestId?: number | null;
	configurationIssue?: string | null;
	nextOccurrenceAt?: string | null;
}
export interface MarkReadInput {
	throughMessageId: number;
	observedAt?: string;
}
export interface ConversationData extends RecordData {
	chatId?: number | null;
	source?: { uuid?: string };
	workspaceId?: number;
	projectId?: number | null;
	latestBranchId?: number | null;
}
export interface MessageData extends RecordData {
	metadata?: RecordData & { operatorCommand?: CommandReference & { name: string; slug: string } };
	text?: string | null;
	role?: string;
	intent?: string;
	branchId?: number | null;
	conversationId?: number | null;
	environment?: string;
	latestRun?: RunData;
}
export interface RunData extends RecordData {
	conversationId?: number;
	messageId?: number;
	branchId?: number | null;
	startedAt?: string | null;
	finishedAt?: string | null;
}
export interface RunListOptions extends ListOptions {
	messageId?: number;
	branchId?: number;
	conversationId?: string;
}
export interface ReleaseData extends RecordData {
	deployId?: number;
	title?: string;
	live?: boolean;
	phase?: string | null;
}
export interface TemplateListOptions extends ListOptions {
	category?: string;
	kind?: OwnedTemplateKind;
}
export interface ExploreTemplateListOptions {
	page?: number;
	pageSize?: number;
	search?: string;
	query?: string;
	include?: string;
	kind?: TemplateKind | 'all';
	view?: 'discover' | 'popular' | 'recent' | 'following';
	category?: string;
	/** Required for Following; sent as the Workspace header, never a query parameter. */
	workspace?: string;
}
export interface ChatTemplateSetup {
	templateVersionId: number;
	resources: {
		files: Array<{ key: string; name: string; checksum: string; size?: number; imported: boolean }>;
		designs: Array<{ key: string; name: string; checksum: string; size?: number; imported: boolean }>;
		skills: Array<{ key: string; name: string; checksum: string; size?: number; imported: boolean }>;
		plugins: Array<{
			key: string;
			name: string;
			operations: string[];
			requiresSetup: true;
			definition?: Record<string, unknown>;
		}>;
		mcps: Array<{
			key: string;
			name: string;
			operations: string[];
			requiresSetup: true;
			definition?: Record<string, unknown>;
		}>;
	};
}
export interface ChatTemplateSetupItem {
	key: string;
	category: 'files' | 'designs' | 'skills';
	name: string;
	checksum: string;
	content?: string;
	mimeType?: string;
	files?: Array<{ path: string; content: string; encoding: 'base64' }>;
}
export interface ChatTemplateImport {
	category: 'files' | 'designs' | 'skills';
	keys: string[];
	acknowledgment: true;
	idempotencyKey: string;
}
export interface ChatTemplateImportResult {
	category: ChatTemplateImport['category'];
	items: Array<{ key: string; id: number; uuid: string; name: string }>;
	idempotencyKey: string;
}
export interface TemplateUpdate {
	name?: string;
	description?: string;
	tagline?: string;
	thumbnail?: string | null;
	cover?: string | null;
	liveUrl?: string | null;
	categoryIds?: number[];
	visibility?: 'private' | 'unlisted' | 'public';
}
export interface BudgetUpdate {
	creditBudget?: number | null;
	budgetStopNewWork?: boolean;
	budgetAlertThresholds?: number[];
	budgetRecipientMode?: string;
	budgetRecipientIds?: number[];
	budgetEmail?: boolean;
}

export interface MemberUpdate {
	memberRole: string;
}

export interface LogOptions {
	query?: string;
	pageSize?: number;
	cursor?: string;
}
export interface LogData extends RecordData {
	message?: string;
	timestamp?: string;
}
export interface ManagedAgentConfiguration {
	instructions?: string;
	modelId?: number | null;
	enabledTools?: string[];
	permissions?: 'autonomous' | 'critical' | 'all';
}
export interface ProjectAgentMcpApproval {
	source: string;
	revision: string;
	operations: string[];
}
export interface AgentPluginBinding {
	capability: string;
	pluginId: number;
	/** Omit to keep this binding's pin. Supply null to clear it explicitly. */
	agentRelease?: PluginPackageTarget | null;
}
export interface EffectiveAgentPluginBinding extends Omit<AgentPluginBinding, 'pluginId' | 'agentRelease'> {
	pluginId: number | null;
	name: string | null;
	origin: 'inherited' | 'override';
	required: boolean;
	agentRelease?: PluginPackageTarget;
}
export interface ManagedAgentDefinitionInput {
	name?: string;
	description?: string;
	configuration?: ManagedAgentConfiguration;
	resources?: Partial<Record<'files' | 'designs' | 'skills' | 'mcps', string[]>> & {
		mcpApprovals?: ProjectAgentMcpApproval[];
	};
	bindingRequirements?: string[];
	bindings?: AgentPluginBinding[];
	enabled?: boolean;
}
export interface ProjectAgentCreate extends ManagedAgentDefinitionInput {
	name: string;
	idempotencyKey: string;
	configuration: ManagedAgentConfiguration;
}
export interface ProjectAgentUpdate extends ManagedAgentDefinitionInput {
	expectedRevision: number;
}

export interface InboxListOptions {
	page?: number;
	pageSize?: number;
	view?: 'attention' | 'mentions' | 'all';
	scope?: 'all' | 'workspace' | `project:${string}`;
	type?: 'all' | 'approval' | 'question' | 'review' | 'failure' | 'mention' | 'reply' | 'report';
	search?: string;
	conversation?: string;
}

export interface InboxCounts {
	all: number;
	attention: number;
	mentions: number;
	unread: number;
}

export interface InboxItem extends RecordData {
	id: number;
	uuid: string;
	title: string;
	excerpt: string;
	unread: boolean;
	unreadBranchCount: number;
	needsAttention: boolean;
	running: boolean;
	requests: RecordData[];
	canonicalPath: string;
}

export interface InboxReadInput {
	throughMessageId: number;
	/** Required for Project conversations; omit or use null for unbranched conversations. */
	branchId?: number | null;
}

/** Environment lifecycle uses the parent management API; execution uses the child Project. */
export type ProjectTestAction =
	| 'test'
	| 'data'
	| 'reset'
	| 'delete'
	| 'stop'
	| 'sleep'
	| 'refresh'
	| 'reset-workspace'
	| 'preview-start'
	| 'preview-stop'
	| 'preview-restart';
export interface ProjectTestCreate {
	requestKey: string;
	name?: string;
	instructions?: string;
	branchId?: number;
	intent?: 'custom' | 'auth' | 'payments';
}
export interface ProjectTestActionInput {
	replacesOperationId?: string;
	intent?: 'custom' | 'auth' | 'payments';
	requestKey?: string;
	revision?: string;
	confirm?: boolean;
	operationId?: string;
	instructions?: string;
	attachments?: { mediaId: number }[];
}

export interface ConversationForkInput {
	submissionKey: string;
	throughMessageId?: number;
	branchId?: number;
}
export interface MessageResponseInput {
	idempotencyKey: string;
	parts: Record<string, unknown>[];
	text?: string;
	maxCredits?: number | null;
}

/** Conversation-attributed work; reads and activity in other conversations are excluded. */
export type ConversationUtilityKind = 'files' | 'artifacts' | 'sources' | 'workers' | 'plans';
export interface ConversationUtilityListOptions extends ListOptions {
	kind: ConversationUtilityKind;
	search?: string;
	type?: string;
}

export interface SharedResourceListOptions {
	type?: 'all' | 'chats' | 'projects';
	q?: string;
	workspaceUuid?: string;
	limit?: number;
	cursor?: string;
}

export interface SharedResourceData {
	type: 'chat' | 'project';
	uuid: string;
	name: string;
	workspace: { uuid: string; name: string };
	role: 'admin' | 'editor' | 'viewer';
	visibility: 'workspace' | 'private';
	archived: boolean;
	access: { external: true };
}

export interface SharedResourcePage {
	items: SharedResourceData[];
	nextCursor: string | null;
}
