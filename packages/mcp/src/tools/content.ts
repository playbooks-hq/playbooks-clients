import type { ToolDefinition, ToolOption } from 'src/tools/definition.js';
import { z } from 'zod';

const text = z.string().min(1);
const numericId = z.number().int().positive();
const customerArtifactType = z
	.enum(['document', 'presentation', 'whiteboard', 'website', 'interactive-experience', 'other'])
	.optional();
const paths = z.array(text).min(1);
const routingMode = z.enum(['files', 'spa']).optional();
const workspace: ToolOption = { flag: 'workspace', description: 'Owning Workspace UUID.', required: true };
const page: ToolOption = { flag: 'page', kind: 'number', description: 'Zero-based page.' };
const query: ToolOption = { flag: 'query', description: 'Search names.' };
const ownerOption = (owner: string): ToolOption => ({
	flag: owner,
	description: 'Owning resource UUID.',
	required: true,
});

const owners = [
	{ owner: 'chat', prefix: 'workspace chat', toolset: 'workspace' },
	{ owner: 'project', prefix: 'project', toolset: 'project' },
] as const;

export const contentTools: ToolDefinition[] = owners.flatMap(({ owner, prefix, toolset }) => {
	const scope = { workspace, [owner]: ownerOption(owner) };
	const source: Record<string, ToolOption> = {
		...scope,
		source: { flag: 'source', description: 'Source ID from the authorized collection.', required: true },
		version: { flag: 'version', description: 'Exact Source version ID.', required: true },
		conversation: { flag: 'conversation', description: 'Source conversation UUID.', required: true },
	};
	const sourceOperations = [
		{ operation: 'get', description: 'Inspect one exact Source version.' },
		{ operation: 'preview', description: 'Return exact Source preview bytes as Base64.' },
		{ operation: 'download', description: 'Return exact Source bytes as Base64.' },
		{ operation: 'copy-target', description: 'Inspect the current File system destination and revision.' },
		{
			operation: 'copy-to-file-system',
			description: 'Copy the exact Source version to a new path using the reviewed File system target.',
			dataSchema: z.strictObject({
				revision: text,
				path: text,
				activityConversationId: text.optional(),
				...(owner === 'project' ? { expectedBranchId: numericId } : {}),
			}),
		},
	];

	const artifact: Record<string, ToolOption> = {
		...scope,
		artifact: { flag: 'artifact', description: 'Artifact ID.', required: true },
	};
	const version: ToolOption = { flag: 'version', description: 'Exact Artifact version ID. Defaults to current.' };
	const origin = z.strictObject({
		[owner === 'chat' ? 'chatId' : 'projectId']: numericId,
		conversationId: numericId,
	});
	const customerSource = { id: text, revisionId: text, entrypoint: text };
	const editingSource = z.strictObject({
		...customerSource,
		type: z.literal(owner === 'chat' ? 'chat-tree' : 'project-branch'),
	});
	const sourceReceipt = z.strictObject({
		sourceType: z.enum(['workspace', 'project']),
		sourceId: text,
		sourceRevisionId: text,
	});
	const registrationFields = { name: text, requestId: text, type: customerArtifactType, origin };
	const registration = z.union([
		z.strictObject({ ...registrationFields, editingSource, sourceReceipt: sourceReceipt.optional() }),
		z.strictObject({
			...registrationFields,
			editingSource: z
				.union([editingSource, z.strictObject({ ...customerSource, type: z.literal('submitted-content') })])
				.nullable()
				.optional(),
			sourceReceipt,
		}),
	]);
	const customerPrepare = z.union([
		z.strictObject({ ...registrationFields, artifactId: text.optional(), editingSource, paths, routingMode }),
		z.strictObject({
			name: text,
			requestId: text,
			origin: z.strictObject({
				[owner === 'chat' ? 'chatId' : 'projectId']: text.optional(),
				conversationId: text,
			}),
			typedSource: z.strictObject({
				artifactKind: z.enum([
					'briefing',
					'docs',
					'sheets',
					'slides',
					'design',
					'whiteboard',
					'calendar',
					'reminders',
					'tasks',
					'custom',
					'data',
				]),
				schemaVersion: z.literal(1),
				source: z.record(z.string(), z.json()),
			}),
		}),
	]);
	const exportOptions = {
		...artifact,
		version,
		format: { flag: 'format', description: 'Export format supported by the selected Artifact.' },
		sheetId: { flag: 'sheet-id', description: 'Exact sheet ID for a spreadsheet export.' },
		editionId: { flag: 'edition-id', description: 'Exact edition ID for a Briefing export.' },
		pageId: { flag: 'page-id', description: 'Exact page ID for a Design export.' },
		frameId: { flag: 'frame-id', description: 'Exact frame ID for a Design export.' },
	};
	const artifactOperations = [
		{
			operation: 'source',
			description:
				'Read editable Docs, Sheets or Custom Artifact source with the current checkpoint and audience. Requires editing access to the origin and Artifact.',
			options: artifact,
		},
		{
			operation: 'revise',
			description:
				'Append a checkpoint to the existing Artifact. Review visibility and direct grants first. Public viewers may see the change immediately. Reuse requestId only for the identical submission.',
			options: {
				...artifact,
				confirm: {
					flag: 'yes',
					kind: 'boolean' as const,
					description: 'Confirm this exact edit for the reviewed audience.',
				},
			},
			dataSchema: z.strictObject({
				requestId: text,
				expectedVersionId: text,
				expectedSourceRevision: text,
				expectedAudienceRevision: text,
				typedSource: z.strictObject({
					artifactKind: z.enum(['docs', 'sheets', 'custom']),
					schemaVersion: z.literal(1),
					source: z.record(z.string(), z.json()),
				}),
			}),
		},
		{ operation: 'get', description: 'Inspect a retained Artifact version.', options: { ...artifact, version } },
		{ operation: 'versions', description: 'List retained versions of this Artifact.', options: { ...artifact, page } },
		{ operation: 'export', description: 'Return saved Artifact bytes as Base64.', options: exportOptions },
		{
			operation: 'prepare',
			description:
				'Create a typed Artifact with a conversation UUID, or prepare reviewed Web files at their exact saved revision. Reuse a stable request ID. Only Web preparation accepts artifactId for an update.',
			options: scope,
			dataSchema: customerPrepare,
		},
		{
			operation: 'update',
			description: 'Update supported Artifact metadata.',
			options: artifact,
			dataSchema: z.strictObject({
				name: text.optional(),
				description: z.string().optional(),
				activityConversationId: text.optional(),
			}),
		},
		{
			operation: 'open',
			description: 'Request a viewing link for the selected Artifact version.',
			options: { ...artifact, version },
		},
		{
			operation: 'preview',
			description: 'Return preview HTML for the selected Artifact version as data.',
			options: { ...artifact, version },
		},
		{
			operation: 'download',
			description: 'Return saved Artifact bytes as Base64.',
			options: exportOptions,
		},
		{
			operation: 'register',
			description: 'Register an Artifact from a reviewed origin and exact editing source or Source receipt.',
			options: scope,
			dataSchema: registration,
		},
	];

	return [
		{
			command: `${prefix} sources`,
			description: 'List supplied Sources owned by this resource.',
			toolset,
			readOnly: true,
			destructive: false,
			options: {
				...scope,
				page,
				query,
				type: { flag: 'type', description: 'Source type: images, documents, data, or email.' },
			},
		},
		...sourceOperations.map(
			({ operation, description, dataSchema }): ToolDefinition => ({
				command: operation === 'get' && owner !== 'project' ? `${prefix} source` : `${prefix} source ${operation}`,
				description,
				toolset,
				readOnly: !dataSchema,
				destructive: false,
				options: source,
				dataSchema,
			}),
		),
		{
			command: `${prefix} artifacts`,
			description: 'List Artifacts retained for this resource.',
			alsoIn: 'core',
			toolset,
			readOnly: true,
			destructive: false,
			options: {
				...scope,
				page,
				query,
				artifactKind: { flag: 'artifact-kind', description: 'Retained Artifact kind.' },
			},
		},
		...artifactOperations.map(
			({ operation, description, options, dataSchema }): ToolDefinition => ({
				command: operation === 'get' ? `${prefix} artifact` : `${prefix} artifact ${operation}`,
				description,
				toolset,
				readOnly: !dataSchema,
				alsoIn: ['get', 'source', 'revise', 'versions', 'preview'].includes(operation) ? 'core' : undefined,
				destructive: operation === 'revise',
				options,
				dataSchema,
			}),
		),
	];
});

const readCursor: Record<string, ToolOption> = {
	throughMessageId: {
		flag: 'through-message-id',
		kind: 'number',
		description: 'Last reviewed message ID. Use zero for empty history.',
		required: true,
	},
	observedAt: {
		flag: 'observed-at',
		description: 'readObservedAt from the loaded conversation history.',
		required: true,
	},
};
export const contentConversationTools: ToolDefinition[] = [
	{
		command: 'workspace chat conversation read',
		description: 'Mark the selected Chat conversation read through a message from the reviewed history.',
		toolset: 'workspace',
		readOnly: false,
		destructive: false,
		options: {
			workspace,
			chat: ownerOption('chat'),
			conversation: { flag: 'conversation', description: 'Conversation UUID.', required: true },
			...readCursor,
		},
	},
];
