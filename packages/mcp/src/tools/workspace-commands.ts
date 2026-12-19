import type { ToolDefinition, ToolOption } from 'src/tools/definition.js';
import { z } from 'zod';

const workspace = { flag: 'workspace', description: 'Explicit authorized Workspace UUID.', required: true };
const command = { flag: 'command', description: 'Saved Command UUID.', required: true };
const revision = { flag: 'revision', description: 'Exact reviewed Command revision UUID.', required: true };
const confirm: ToolOption = { flag: 'yes', description: 'Confirm the reviewed library change.', kind: 'boolean' };
const configuration = {
	name: z.string().min(1),
	slug: z.string().min(1),
	description: z.string().min(1),
	instructions: z.string().min(1),
	modelId: z.number().int().positive().nullable().optional(),
	reasoningEffort: z.string().nullable().optional(),
	designId: z.string().nullable().optional(),
	skillIds: z.array(z.string()).optional(),
	fileIds: z.array(z.string()).optional(),
	connectorIds: z.array(z.string()).optional(),
	mcpIds: z.array(z.string()).optional(),
};
const definitionInput = z.strictObject({
	definition: z.record(z.string(), z.json()).describe('Portable version 1 Command definition.'),
	bindings: z
		.record(z.string(), z.union([z.string(), z.number()]))
		.optional()
		.describe('Explicit Workspace resource identifiers by definition reference key.'),
});

export const workspaceCommandTools: ToolDefinition[] = [
	{
		command: 'workspace commands',
		description: 'List reusable Chat Commands and their current revisions in the specified Workspace.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: {
			workspace,
			query: { flag: 'query', description: 'Filter Commands by search text.' },
			archived: {
				flag: 'archived',
				description: 'List archived Commands instead of active Commands.',
				kind: 'boolean',
			},
		},
	},
	{
		command: 'workspace command',
		description: 'Inspect a saved Command by UUID before invoking or editing its exact revision.',
		toolset: 'operator',
		alsoIn: 'workspace',
		readOnly: true,
		destructive: false,
		options: { workspace, command },
	},
	{
		command: 'workspace command create',
		description: 'Create a reviewed reusable Chat Command and return its saved revision.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: { workspace, confirm },
		dataSchema: z.strictObject(configuration),
	},
	{
		command: 'workspace command update',
		description:
			'Update reviewed fields of a saved Command against its current revision. Read the saved result after success.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: { workspace, command, confirm },
		dataSchema: z.strictObject(configuration).partial().extend({ revision: z.uuid() }),
	},
	{
		command: 'workspace command duplicate',
		description: 'Copy a reviewed Command revision into a new active Command with its own identity.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: { workspace, command, confirm },
		dataSchema: z.strictObject({ revision: z.uuid(), name: z.string().optional(), slug: z.string().optional() }),
	},
	...(['archive', 'restore', 'delete'] as const).map(
		(operation): ToolDefinition => ({
			command: `workspace command ${operation}`,
			description: {
				archive: 'Archive the reviewed Command revision to remove it from new Chat selections.',
				restore: 'Restore the reviewed archived Command revision to active use.',
				delete: 'Permanently delete the reviewed archived Command revision. Conversation history is retained.',
			}[operation],
			toolset: 'workspace',
			readOnly: false,
			destructive: true,
			options: { workspace, command, revision, confirm },
		}),
	),
	{
		command: 'workspace command validate',
		description:
			'Validate a portable Command definition and its explicit bindings in this Workspace. Returns requirements and issues without creating a Command.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: { workspace },
		dataSchema: definitionInput,
	},
	{
		command: 'workspace command import',
		description:
			'Create a new Command from a reviewed version 1 definition and explicit Workspace bindings. Validate it first.',
		toolset: 'workspace',
		readOnly: false,
		destructive: true,
		options: { workspace, confirm },
		dataSchema: definitionInput,
	},
	{
		command: 'workspace command export',
		description:
			'Return the portable version 1 definition of a saved Command; Workspace resource identifiers are represented by reference keys.',
		toolset: 'workspace',
		readOnly: true,
		destructive: false,
		options: { workspace, command },
	},
];
