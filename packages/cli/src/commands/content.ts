import type { CustomerArtifactKind } from '@playbooks/sdk';
import { CliError } from 'src/services/cli-client';
import { projectContext, workspaceReferenceContext } from 'src/services/command-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input, integerOption, textOption } from 'src/utils/cli-input';
import { redact } from 'src/utils/cli-output';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

type ContentOwner = 'chat' | 'project';

export const contentOwners = [
	{ owner: 'chat', command: 'workspace chat' },
	{ owner: 'project', command: 'project' },
] as const;

const chatContent = async (options: any) => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const id = identifier(options.chat, '--chat');
	const chat = await workspaceReference.chats.get(id);
	if (chat.uuid !== id || chat.workspace?.uuid !== workspaceUuid)
		throw new CliError(403, 'The Chat does not belong to the requested Workspace.');
	return { sources: workspaceReference.chats.sources(id), artifacts: workspaceReference.chats.artifacts(id) };
};

const page = (options: any) =>
	options.page === undefined ? {} : { page: integerOption(options.page, 'page', 0, 100000) };
const contentList = (options: any) => ({
	...page(options),
	...(options.query === undefined ? {} : { search: textOption(options.query, 'query') }),
});
const optionalText = (value: unknown, flag: string) => (value === undefined ? undefined : textOption(value, flag));
const bytes = (content: Uint8Array) => sdkEnvelope({ contentBase64: Buffer.from(content).toString('base64') });

export const sourceOperation = (owner: ContentOwner, operation: string) => async (options: any) => {
	const projectSources = owner === 'project' ? (await projectContext(options)).projectResource.sources : undefined;
	const chatSources = owner === 'chat' ? (await chatContent(options)).sources : undefined;
	const sources = projectSources ?? chatSources!;
	if (operation === 'list') {
		const type = options.type;
		if (type !== undefined && !['images', 'documents', 'data', 'email'].includes(type))
			throw new CliError(422, '--type must be images, documents, data, or email.');
		return sdkList(await sources.list({ ...contentList(options), ...(type === undefined ? {} : { type }) }));
	}
	const id = identifier(options.source, '--source');
	const selection = {
		version: textOption(options.version, 'version'),
		conversationId: identifier(options.conversation, '--conversation'),
	};
	switch (operation) {
		case 'get':
			return sdkEnvelope(await sources.get(id, selection));
		case 'preview':
		case 'download':
			return bytes(await sources[operation](id, selection));
		case 'copy-target':
			return sdkEnvelope(await sources.copyTarget(id, selection));
		case 'copy-to-file-system': {
			const data = await input(options, [
				'revision',
				'path',
				'activityConversationId',
				...(owner === 'project' ? ['expectedBranchId'] : []),
			]);
			const copy = {
				...selection,
				revision: textOption(data.revision, 'revision'),
				path: textOption(data.path, 'path'),
				activityConversationId: optionalText(data.activityConversationId, 'activityConversationId'),
			};
			if (projectSources) {
				const expectedBranchId = integerOption(data.expectedBranchId, 'expectedBranchId', 1);
				return sdkEnvelope(await projectSources.copyToFileSystem(id, { ...copy, expectedBranchId }));
			}
			return sdkEnvelope(await chatSources!.copyToFileSystem(id, copy));
		}
	}
	throw new CliError(422, 'Unknown Source operation.');
};

export const artifactOperation = (owner: ContentOwner, operation: string) => async (options: any) => {
	const artifacts =
		owner === 'chat'
			? (await chatContent(options)).artifacts
			: (await projectContext(options)).projectResource.artifacts;
	if (operation === 'list')
		return sdkList(
			await artifacts.list({
				...contentList(options),
				artifactKind: optionalText(options['artifact-kind'], 'artifact-kind') as CustomerArtifactKind | undefined,
			}),
		);
	if (operation === 'register' || operation === 'prepare') {
		const fields = ['requestId', 'name', 'type', 'origin', 'editingSource'];
		const data = await input(
			options,
			operation === 'register'
				? [...fields, 'sourceReceipt']
				: [...fields, 'artifactId', 'paths', 'routingMode', 'typedSource'],
		);
		return sdkEnvelope(await artifacts[operation](data));
	}
	const id = identifier(options.artifact, '--artifact');
	const version = optionalText(options.version, 'version');
	switch (operation) {
		case 'get':
			return sdkEnvelope(await artifacts.get(id, version));
		case 'versions':
			return sdkList(await artifacts.versions(id, page(options)));
		case 'export':
		case 'download':
			return bytes(
				await artifacts[operation](id, version, {
					format: optionalText(options.format, 'format'),
					sheetId: optionalText(options['sheet-id'], 'sheet-id'),
					editionId: optionalText(options['edition-id'], 'edition-id'),
					pageId: optionalText(options['page-id'], 'page-id'),
					frameId: optionalText(options['frame-id'], 'frame-id'),
				}),
			);
		case 'source': {
			const result = sdkEnvelope(await artifacts.source(id));
			const source = result.data.typedSource;
			if (JSON.stringify(redact(source)) !== JSON.stringify(source))
				throw new CliError(422, 'Source includes masked fields. Use the Studio to preserve their values.');
			return result;
		}
		case 'revise': {
			const data = await input(options, [
				'requestId',
				'expectedVersionId',
				'expectedSourceRevision',
				'expectedAudienceRevision',
				'typedSource',
			]);
			await confirm(options, `Save Artifact ${id} for the reviewed audience, including any public viewers?`);
			return sdkEnvelope(await artifacts.revise(id, data));
		}
		case 'update':
			return sdkEnvelope(
				await artifacts.update(id, await input(options, ['name', 'description', 'activityConversationId'])),
			);
		case 'open':
		case 'preview':
			return sdkEnvelope(await artifacts[operation](id, version));
	}
	throw new CliError(422, 'Unknown Artifact operation for this owner.');
};
