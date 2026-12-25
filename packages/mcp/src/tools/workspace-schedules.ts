import type { ToolDefinition } from 'src/tools/definition.js';

export const workspaceSchedulesTools: ToolDefinition[] = [
	{
		command: 'workspace chat-schedules',
		description: 'List the creator’s authorized Workspace Chat schedules.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			conversation: { flag: 'conversation', description: 'Filter by the originating Chat conversation UUID.' },
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
		},
	},
	{
		command: 'workspace chat-schedule',
		description:
			'Read saved instruction, revision, optional origin, timing and occurrence history. Inspect the saved targetConversationUuid or the fresh conversation for each occurrence. Queued is not completed.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			schedule: { flag: 'schedule', description: 'Schedule UUID.', required: true },
		},
	},
	{
		command: 'workspace chat-schedule preview',
		description:
			'Preview up to three times using calendar recurrence with an IANA timezone or elapsed interval with intervalMinutes. This only previews timing.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: { workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true } },
		dataFields: ['frequency', 'intervalMinutes', 'dailyWindow', 'weekday', 'monthDay', 'time', 'timezone'],
		dataOptional: false,
	},
	{
		command: 'workspace chat-schedule create',
		description:
			'Save one self-contained Workspace Chat scheduled instruction with authorized references and attachments. Set targetConversationUuid to continue an eligible conversation. The default is a fresh Chat. Optional originConversationId records provenance only. Creation does not run work.',
		toolset: 'workspace',
		readOnly: false,
		destructive: false,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			confirm: {
				flag: 'yes',
				kind: 'boolean',
				description: 'Confirm future execution and usage when enabled is true.',
			},
		},
		dataFields: [
			'originConversationId',
			'originMessageId',
			'targetConversationUuid',
			'emailCondition',
			'idempotencyKey',
			'name',
			'instructions',
			'references',
			'attachments',
			'enabled',
			'frequency',
			'intervalMinutes',
			'dailyWindow',
			'weekday',
			'monthDay',
			'time',
			'timezone',
		],
		dataOptional: false,
	},
	{
		command: 'workspace chat-schedule update',
		description:
			'Update, pause, resume, delete or run a saved message with expectedRevision. Omit changes.targetConversationUuid to keep the destination or send null to reset it. Confirm destination changes. Run requires a stable idempotencyKey; replay the same key after uncertain results. Execution uses current authority, queues, funding and approvals. Inspect occurrence history for completion. Edits affect future admissions only.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			schedule: { flag: 'schedule', description: 'Schedule UUID.', required: true },
			confirm: {
				flag: 'yes',
				kind: 'boolean',
				description: 'Confirm destination changes, run, resume, delete or enabling future usage.',
			},
		},
		dataFields: ['action', 'expectedRevision', 'changes', 'idempotencyKey'],
		dataOptional: false,
	},
];
