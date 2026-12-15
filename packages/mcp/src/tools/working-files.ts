import type { ToolDefinition } from 'src/tools/definition.js';
import { z } from 'zod';

const scope = {
	workspace: { flag: 'workspace', description: 'Explicit Workspace UUID.', required: true },
	chat: { flag: 'chat', description: 'Owning Chat UUID.', required: true },
};
const path = { flag: 'path', description: 'Relative file path in this Chat.' };
const revision = { flag: 'revision', description: 'Exact tree revision returned by content list or read.' };
const filePath = z.string().min(1).max(1024);
const changes = z.discriminatedUnion('operation', [
	z.strictObject({
		operation: z.literal('write'),
		path: filePath,
		content: z.string(),
		encoding: z.enum(['utf8', 'base64']).optional(),
	}),
	z.strictObject({ operation: z.literal('move'), path: filePath, destination: filePath }),
	z.strictObject({ operation: z.literal('remove'), path: filePath }),
]);

export const workingFileTools: ToolDefinition[] = [
	{
		command: 'content list',
		description: 'List Chat working files, sizes, checksums, and current revision without downloading the tree.',
		toolset: 'core',
		readOnly: true,
		destructive: false,
		options: scope,
	},
	{
		command: 'content read',
		description:
			'Read one working file. For large or binary files use base64, then pass nextOffset and the original revision until nextOffset is null.',
		toolset: 'core',
		readOnly: true,
		destructive: false,
		options: {
			...scope,
			path: { ...path, required: true },
			revision,
			encoding: { flag: 'encoding', description: 'utf8 (default, up to 512 KiB) or base64.' },
			offset: { flag: 'offset', kind: 'number', description: 'Byte offset for a base64 chunk.' },
		},
	},
	{
		command: 'content apply',
		description:
			'Apply up to 1 MiB of reviewed edits atomically to Chat working files. Use each path once. Use dryRun to validate first. After a conflict or uncertain result, inspect current files. No Operator run or Site release.',
		toolset: 'core',
		readOnly: false,
		destructive: true,
		options: {
			...scope,
			confirm: {
				flag: 'yes',
				kind: 'boolean',
				description: 'Confirm reviewed writes, moves and removals. Required unless dryRun is true.',
			},
		},
		dataSchema: z.strictObject({
			revision: z.string().min(1),
			changes: z.array(changes).min(1).max(500),
			dryRun: z.boolean().optional(),
		}),
	},
	{
		command: 'content preview',
		description:
			'Preview an exact saved revision, defaulting to index.html. Render HTML only in a credential-free sandbox. Does not release a Site.',
		toolset: 'core',
		readOnly: true,
		destructive: false,
		options: { ...scope, path, revision: { ...revision, required: true } },
	},
];
