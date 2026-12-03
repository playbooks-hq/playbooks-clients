import type { ToolDefinition } from 'src/tools/definition.js';

export const agentTools: ToolDefinition[] = [
	...(['settings', 'settings list', 'settings update', 'connection-options', 'mcp-bindings'] as const).map(
		(operation): ToolDefinition => ({
			command: 'site agent ' + operation,
			description:
				operation === 'settings update'
					? 'Change the exact Site Agent settings using the current settings revision. Draft MCP mappings also require the Project source revision.'
					: 'Read the exact Site Agent ' + operation + '.',
			toolset: 'workspace',
			readOnly: operation !== 'settings update',
			destructive: false,
			options: {
				workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
				site: { flag: 'site', description: 'Exact Site UUID.', required: true },
				...(operation === 'settings list'
					? {}
					: {
							agent: { flag: 'agent', description: 'Exact managed Agent UUID.', required: true },
						}),
				...(['settings list', 'mcp-bindings'].includes(operation)
					? {
							preparation: { flag: 'preparation', description: 'Use draft for unreleased source preparation.' },
						}
					: {}),
				...(operation === 'settings update'
					? {
							confirm: { flag: 'yes', kind: 'boolean' as const, description: 'Confirm the reviewed settings.' },
						}
					: {}),
			},
			...(operation === 'settings update'
				? {
						dataFields: [
							'expectedRevision',
							'enabled',
							'bindings',
							'mcpBindings',
							'preparation',
							'expectedSourceRevision',
						],
					}
				: {}),
		}),
	),

	...(['project', 'site'] as const).flatMap(kind =>
		(['list', 'create', 'get', 'messages', 'send', 'result', 'cancel', 'retry'] as const).map(
			(operation): ToolDefinition => {
				const confirmed = ['send', 'cancel', 'retry'].includes(operation);
				const dataFields =
					operation === 'create'
						? ['title', 'idempotencyKey']
						: operation === 'send'
							? ['text', 'idempotencyKey']
							: undefined;
				return {
					command: `${kind} agent conversation ${operation}`,
					description: `${operation} a managed Agent builder conversation scoped to the selected ${kind}.`,
					toolset: kind === 'project' ? 'project' : 'workspace',
					readOnly: ['list', 'get', 'messages', 'result'].includes(operation),
					destructive: operation === 'cancel',
					options: {
						workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
						[kind]: { flag: kind, description: 'Exact environment UUID.', required: true },
						agent: { flag: 'agent', description: 'Managed Agent UUID.', required: true },
						...(['get', 'messages', 'send', 'cancel', 'retry'].includes(operation)
							? { conversation: { flag: 'conversation', description: 'Scoped conversation UUID.', required: true } }
							: {}),
						...(['result', 'cancel', 'retry'].includes(operation)
							? { execution: { flag: 'execution', description: 'Run identifier.', required: true } }
							: {}),
						...(confirmed
							? {
									confirm: {
										flag: 'yes',
										kind: 'boolean' as const,
										description: 'Confirm the exact authorized operation.',
									},
								}
							: {}),
					},
					...(dataFields ? { dataFields } : {}),
				};
			},
		),
	),

	...['list', 'get', 'create', 'update', 'delete', 'tasks', 'cancel-task'].map(
		(operation): ToolDefinition => ({
			command: `worker ${operation}`,
			description: `${operation} conversation-owned Workers for a Chat, Project or scoped managed Agent builder.`,
			toolset: 'workspace',
			readOnly: ['list', 'get', 'tasks'].includes(operation),
			destructive: operation === 'delete',
			options: {
				workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
				kind: { flag: 'kind', description: 'Owner kind: chat, project, project-agent, or site-agent.', required: true },
				owner: { flag: 'owner', description: 'Owner or environment UUID.', required: true },
				agent: { flag: 'agent', description: 'Managed Agent UUID for a Project or Site builder.' },
				conversation: {
					flag: 'conversation',
					description: 'Builder conversation UUID or Chat/Project conversation numeric ID.',
					required: true,
				},
				...(!['list', 'create'].includes(operation)
					? { worker: { flag: 'worker', description: 'Worker UUID.', required: true } }
					: {}),
				...(operation === 'cancel-task'
					? { task: { flag: 'task', description: 'Task identifier from the task list.', required: true } }
					: {}),
				...(operation === 'delete'
					? { confirm: { flag: 'yes', kind: 'boolean', description: 'Confirm reviewed deletion.' } }
					: {}),
			},
			...(operation === 'delete'
				? { dataFields: ['revision'] }
				: ['create', 'update'].includes(operation)
					? {
							dataFields: [
								...(operation === 'create' ? ['idempotencyKey'] : ['revision', 'action']),
								'name',
								'description',
								'instructions',
								'modelId',
								'deliveryMode',
								'skillIds',
								'resourceSelection',
								'agentScope',
								...(operation === 'create' ? ['conversationId'] : []),
							],
						}
					: {}),
		}),
	),
	{
		command: 'project agent-access',
		description: 'Inspect project runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			project: { flag: 'project', description: 'Project UUID.', required: true },
		},
	},
	{
		command: 'project agent-access update',
		description: 'Update project runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			project: { flag: 'project', description: 'Project UUID.', required: true },
			data: { flag: 'data', description: 'JSON object containing enabled boolean.', required: true },
		},
	},
	{
		command: 'project agent-access rotate',
		description: 'Rotate project runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			project: { flag: 'project', description: 'Project UUID.', required: true },
		},
	},
	{
		command: 'site agent-access',
		description: 'Inspect site runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			site: { flag: 'site', description: 'Site UUID.', required: true },
		},
	},
	{
		command: 'site agent-access update',
		description: 'Update site runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			site: { flag: 'site', description: 'Site UUID.', required: true },
			data: { flag: 'data', description: 'JSON object containing enabled boolean.', required: true },
		},
	},
	{
		command: 'site agent-access rotate',
		description: 'Rotate site runtime access to managed Agents in this environment.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
			site: { flag: 'site', description: 'Site UUID.', required: true },
		},
	},
];
