import type { ToolDefinition } from 'src/tools/definition.js';
import { z } from 'zod';

export const workspaceConfigurationTools: ToolDefinition[] = [
	...(
		[
			[
				'destinations',
				'List eligible shared Slack, Teams or Discord destinations and connection readiness. Complete provider connection and identity linking in Studio.',
			],
			['conversation-bindings', 'List shared destinations currently bound to Workspace Chats and Projects.'],
			[
				'bind-conversation',
				'Bind a shared destination to an authorized Chat or Project. For reassignment, pass the existing binding ID and revision and get the user’s confirmation.',
			],
			[
				'disconnect-conversation',
				'Disconnect an existing shared conversation binding with the current revision and the user’s confirmation.',
			],
		] as const
	).map(([operation, description]): ToolDefinition => {
		const bind = operation === 'bind-conversation';
		const disconnect = operation === 'disconnect-conversation';
		return {
			command: `workspace connector ${operation}`,
			description,
			toolset: 'workspace',
			readOnly: !bind && !disconnect,
			destructive: bind || disconnect,
			options: {
				workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
				provider: { flag: 'provider', description: 'slack, teams, or discord.', required: true },
				account: { flag: 'account', description: 'Workspace connector account ID.', kind: 'number', required: true },
				...(bind || disconnect
					? { confirm: { flag: 'yes', description: 'Confirm the reviewed change.', kind: 'boolean' } }
					: {}),
				...(disconnect
					? {
							binding: {
								flag: 'binding',
								description: 'ID from conversation-bindings.',
								kind: 'number',
								required: true,
							},
							revision: { flag: 'revision', description: 'Current binding revision.', kind: 'number', required: true },
						}
					: {}),
			},
			...(bind
				? {
						dataSchema: z
							.strictObject({
								destinationId: z.string().min(1),
								resourceType: z.enum(['chat', 'project']),
								resourceId: z.string().min(1),
								bindingId: z.number().int().positive().optional(),
								bindingRevision: z.number().int().positive().optional(),
							})
							.refine(value => Boolean(value.bindingId) === Boolean(value.bindingRevision), {
								message: 'Supply the binding ID and revision together for reassignment.',
							}),
					}
				: {}),
		};
	}),
	{
		command: 'workspace update',
		description: 'Update the active workspace profile.',
		toolset: 'workspace',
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
		},
		dataFields: ['thumbnail', 'name', 'tagline', 'description', 'visibility', 'urls'],
		dataOptional: false,
	},
	{
		command: 'workspace settings',
		description: 'Get workspace operator preferences and instructions.',
		toolset: 'workspace',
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
		},
	},
	{
		command: 'workspace settings update',
		description: 'Update workspace operator preferences.',
		toolset: 'workspace',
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
		},
		dataFields: ['mode', 'deliveryMode', 'instructions', 'modelId', 'permissions'],
		dataOptional: false,
	},
	{
		command: 'workspace resource-retention',
		description: 'Get deleted-resource retention policy and entitlement.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: { flag: 'select', description: 'Comma-separated output fields.' },
			workspace: { flag: 'workspace', description: 'Explicit authorized Workspace identifier.', required: true },
		},
	},
	{
		command: 'workspace resource-retention update',
		description: 'Enable or disable 30-day deleted-resource retention.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: {
			select: { flag: 'select', description: 'Comma-separated output fields.' },
			confirm: { flag: 'yes', description: 'Confirm this policy change.', kind: 'boolean' },
			workspace: { flag: 'workspace', description: 'Explicit authorized Workspace identifier.', required: true },
		},
		dataFields: ['retainDeletedResources30Days'],
		dataOptional: false,
	},
	{
		command: 'workspace retained-resource restore',
		description: 'Restore a whole retained resource before its deletion deadline.',
		toolset: 'workspace',
		readOnly: false,
		destructive: false,
		options: {
			select: { flag: 'select', description: 'Comma-separated output fields.' },
			confirm: { flag: 'yes', description: 'Confirm this restore.', kind: 'boolean' },
			type: { flag: 'type', description: 'chat, project, site, or artifact.', required: true },
			resource: { flag: 'resource', description: 'Resource UUID.', required: true },
			workspace: { flag: 'workspace', description: 'Explicit authorized Workspace identifier.', required: true },
		},
	},
	{
		command: 'workspace designs',
		description: 'List available workspace designs.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page (default 0).',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page (1-100; default 20).',
				kind: 'number',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
		},
	},
	{
		command: 'workspace skills',
		description: 'List available workspace skills.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page.',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page.',
				kind: 'number',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			sort: {
				flag: 'sort',
				description: 'Sort: name:asc or updatedAt:desc.',
			},
		},
	},
	{
		command: 'workspace mcps',
		description: 'List workspace MCP connections.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page.',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page.',
				kind: 'number',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			sort: {
				flag: 'sort',
				description: 'Sort: name:asc or updatedAt:desc.',
			},
		},
	},
	{
		command: 'workspace connectors',
		description: 'List Workspace connections. Shared conversation accounts use serviceTarget operator.channels.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			purpose: { flag: 'purpose', description: 'integration (default), service_provider or all.' },
			serviceTarget: { flag: 'service-target', description: 'Service target instead of purpose.' },
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page.',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page.',
				kind: 'number',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			sort: {
				flag: 'sort',
				description: 'Sort field:asc|desc; fields: id, createdAt, updatedAt.',
			},
		},
	},
	{
		command: 'workspace secrets',
		description: 'List safe workspace secret metadata.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page (default 0).',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page (1-100; default 20).',
				kind: 'number',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			sort: {
				flag: 'sort',
				description: 'Sort field:asc|desc; fields: id, createdAt, updatedAt.',
			},
		},
	},
	{
		command: 'workspace files',
		description: 'List Workspace Files.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			select: {
				flag: 'select',
				description: 'Comma-separated output fields, including nested fields. Pagination metadata is preserved.',
			},
			query: {
				flag: 'query',
				description: 'Search text.',
			},
			page: {
				flag: 'page',
				description: 'Zero-based page (default 0).',
				kind: 'number',
			},
			pageSize: {
				flag: 'page-size',
				description: 'Records per page (1-100; default 20).',
				kind: 'number',
			},
			workspace: {
				flag: 'workspace',
				description: 'Explicit authorized Workspace identifier. Never changes saved CLI context.',
				required: true,
			},
			available: {
				flag: 'available',
				description: 'Include available and inherited resources.',
				kind: 'boolean',
			},
		},
	},
];
