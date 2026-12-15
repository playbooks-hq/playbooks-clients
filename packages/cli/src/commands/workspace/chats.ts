import { open, writeFile } from 'node:fs/promises';

import { CliError } from 'src/services/cli-client';
import { projectContext, workspaceContext, workspaceReferenceContext } from 'src/services/command-context';
import { projectConversationContext, workspaceConversationContext } from 'src/services/conversation-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input, integerOption, listParams, textOption } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

export const listChannels = async (options: any) => {
	const { projectResource } = await projectContext(options);
	return sdkList(await projectResource.channels.list());
};

export const listWorkspaceChats = async (options: any) => {
	const { workspaceResource } = await workspaceContext(options);
	return sdkList(await workspaceResource.chats.list({ ...listParams(options), archived: Boolean(options.archived) }));
};
export const getWorkspaceChat = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	return sdkEnvelope(await workspaceReference.chats.get(identifier(options.chat)));
};
export const createWorkspaceChat = async (options: any) => {
	const { workspaceResource } = await workspaceContext(options);
	const data = await input(options, ['name', 'idempotencyKey']);
	return sdkEnvelope(await workspaceResource.chats.create(data));
};
export const updateWorkspaceChat = async (options: any) => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const chat = identifier(options.chat);
	const data = await input(options, ['revision', 'action', 'name', 'confirmation']);
	if (data.action === 'archive' || data.action === 'delete') {
		const deleting = data.action === 'delete';
		await confirm(
			options,
			`${deleting ? 'Delete' : 'Archive'} Chat ${chat} in Workspace ${workspaceUuid}? Schedules stay in place. Schedules targeting this Chat cannot run here ${deleting ? 'after deletion' : 'while it is archived'} and will not switch to another destination.`,
		);
	}
	return sdkEnvelope(await workspaceReference.chats.update(chat, data));
};
export const fileSystem = async (options: any, operation = 'get') => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const chat = identifier(options.chat, '--chat');
	const files = workspaceReference.chats.fileSystem(chat);
	if (operation === 'list') return sdkEnvelope(await files.list());
	if (operation === 'read') {
		const encoding = options.encoding ?? 'utf8';
		if (!['utf8', 'base64'].includes(encoding)) throw new CliError(422, 'Choose utf8 or base64.');
		return sdkEnvelope(
			await files.read(textOption(options.path, 'path'), {
				encoding,
				revision: options.revision === undefined ? undefined : textOption(options.revision, 'revision'),
				offset: options.offset === undefined ? undefined : integerOption(options.offset, 'offset', 0),
			}),
		);
	}
	if (operation === 'preview')
		return sdkEnvelope(
			await files.preview({
				revision: textOption(options.revision, 'revision'),
				entryPoint: options.path === undefined ? undefined : textOption(options.path, 'path'),
			}),
		);
	if (operation === 'write' || operation === 'apply') {
		const data =
			operation === 'apply'
				? await input(options, ['revision', 'changes', 'dryRun'])
				: {
						revision: textOption(options.revision, 'revision'),
						changes: [],
					};
		if (operation === 'write') {
			const path = textOption(options.path, 'path');
			const file = await open(textOption(options.file, 'file'), 'r');
			try {
				const info = await file.stat();
				if (!info.isFile() || info.size > 20 * 1024 * 1024)
					throw new CliError(422, 'Choose a regular file up to 20 MiB.');
				data.changes.push({ operation: 'write', path, encoding: 'base64', content: await file.readFile('base64') });
			} finally {
				await file.close();
			}
		}
		if (options['dry-run'] === true) data.dryRun = true;
		else if (options['dry-run'] !== undefined && options['dry-run'] !== false)
			throw new CliError(422, 'Use --dry-run without a value.');
		if (data.dryRun !== true) await confirm(options, `Apply changes to Chat ${chat} in Workspace ${workspaceUuid}?`);
		return sdkEnvelope(await files.apply(data));
	}
	if (operation === 'download') {
		if (typeof options.output !== 'string')
			throw new CliError(422, 'Provide a destination with --output. Existing files are never overwritten.');
		const response = await files.download();
		await writeFile(options.output, response, { flag: 'wx', mode: 0o600 });
		return { data: { path: options.output, bytes: response.length } };
	}
	if (operation === 'get') return sdkEnvelope(await files.get());
	if (operation === 'treePreview')
		return sdkEnvelope(await files.preview(await input(options, ['revision', 'entryPoint', 'path'])));
	if (operation !== 'replace') throw new CliError(422, 'Unsupported file operation.');
	const data = await input(options, ['revision', 'files']);
	await confirm(
		options,
		`Replace ALL files in Chat ${chat} in Workspace ${workspaceUuid}? Omitted files will be removed.`,
	);
	return sdkEnvelope(await files.replace(data));
};
export const conversationPlans = async (options: any, operation: 'get' | 'create' | 'revise') => {
	if (options.chat !== undefined && options.project !== undefined)
		throw new CliError(422, 'Choose either --chat or --project.');
	const { conversationResource } = await (options.project === undefined
		? workspaceConversationContext(options)
		: projectConversationContext(options));
	const plans = conversationResource.plans;
	if (operation === 'get') {
		if (options.plan === undefined) {
			if (options.revision !== undefined) throw new CliError(422, '--revision requires --plan.');
			return sdkEnvelope(await plans.current());
		}
		const revision = options.revision === undefined ? undefined : textOption(options.revision, 'revision');
		return sdkEnvelope(await plans.get(identifier(options.plan, '--plan'), revision));
	}
	if (operation === 'create') return sdkEnvelope(await plans.create(await input(options, ['title', 'content'])));
	return sdkEnvelope(
		await plans.revise(identifier(options.plan, '--plan'), await input(options, ['revision', 'content'])),
	);
};

export const readChatConversation = async (options: any) => {
	identifier(options.chat, '--chat');
	const throughMessageId = integerOption(options['through-message-id'], 'through-message-id', 0);
	const observedAt = textOption(options['observed-at'], 'observed-at');
	const { conversationResource } = await workspaceConversationContext(options);
	return sdkEnvelope(await conversationResource.markRead({ throughMessageId, observedAt }));
};
