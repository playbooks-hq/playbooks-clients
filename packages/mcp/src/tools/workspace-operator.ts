import type { ToolDefinition } from 'src/tools/definition.js';

export const workspaceOperatorTools: ToolDefinition[] = [
	{
		command: 'workspace conversation',
		description: 'Get an explicitly selected conversation.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
		},
	},
	{
		command: 'workspace messages',
		description: 'List recent operator messages.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			cursor: {
				flag: 'cursor',
				description: 'Continuation cursor from meta.nextCursor.',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Input messages per window, 1-100; output messages are included.',
				kind: 'number',
			},
		},
	},
	{
		command: 'workspace message',
		description: 'Get an operator message and available run references.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			message: {
				flag: 'message',
				description: 'Numeric message identifier.',
				kind: 'number',
				required: true,
			},
		},
	},
	{
		command: 'workspace message update',
		description: 'Edit a pending queued message before execution begins.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			message: {
				flag: 'message',
				description: 'Numeric message identifier.',
				kind: 'number',
				required: true,
			},
		},
		dataFields: ['text', 'queuedMode', 'queuedModelId'],
		dataOptional: false,
	},
	{
		command: 'workspace message create',
		description:
			'Submit a message; may start or steer execution and incur usage. For one Chat request, pass command with its UUID and exact active revision. Inspect returned messages and explicitly selected runs to verify completion.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			confirm: {
				flag: 'yes',
				description:
					'Confirm the reviewed operation and its possible side effects or usage charges. Defaults to false.',
				kind: 'boolean',
			},
		},
		dataFields: [
			'text',
			'mode',
			'modelId',
			'deliveryMode',
			'replyToMessageId',
			'idempotencyKey',
			'command',
			'reasoningEffort',
			'designSelection',
		],
		dataOptional: false,
	},
	{
		command: 'workspace message delete',
		description: 'Cancel a queued message; retains message history.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			message: {
				flag: 'message',
				description: 'Numeric message identifier.',
				kind: 'number',
				required: true,
			},
			confirm: {
				flag: 'yes',
				description:
					'Confirm the reviewed operation and its possible side effects or usage charges. Defaults to false.',
				kind: 'boolean',
			},
		},
	},
	{
		command: 'workspace runs',
		description: 'List operator runs and attempts.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			chat: { flag: 'chat', description: 'Owning Chat UUID. Required when the key omits Workspace ownership.' },
			conversation: {
				flag: 'conversation',
				description: 'Conversation UUID; required.',
				required: true,
			},
			message: {
				flag: 'message',
				description: 'Filter by numeric input message identifier.',
				kind: 'number',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page.',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page, 1-100.',
				kind: 'number',
			},
		},
	},
	{
		command: 'workspace run',
		description: 'Get an operator run with its available input and output.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			run: {
				flag: 'run',
				description: 'Numeric run identifier.',
				kind: 'number',
				required: true,
			},
		},
	},
];
