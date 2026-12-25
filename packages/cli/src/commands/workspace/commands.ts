import { writeFile } from 'node:fs/promises';

import { workspaceReferenceContext } from 'src/services/command-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input, textOption } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

const definitionFields = [
	'name',
	'slug',
	'description',
	'instructions',
	'modelId',
	'reasoningEffort',
	'designId',
	'skillIds',
	'fileIds',
	'connectorIds',
	'mcpIds',
];

export const listWorkspaceCommands = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	return sdkList(
		await workspaceReference.commands.list({
			query: options.query === undefined ? undefined : textOption(options.query, 'query'),
			archived: Boolean(options.archived),
		}),
	);
};

export const workspaceCommands = async (
	options: any,
	operation:
		| 'get'
		| 'create'
		| 'update'
		| 'duplicate'
		| 'archive'
		| 'restore'
		| 'delete'
		| 'validate'
		| 'import'
		| 'export',
) => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const commands = workspaceReference.commands;
	if (operation === 'validate' || operation === 'import') {
		const data = await input(options, ['definition', 'bindings']);
		if (operation === 'validate') return sdkEnvelope(await commands.validate(data));
		await confirm(options, `Import Command in Workspace ${workspaceUuid}?`);
		return sdkEnvelope(await commands.importDefinition(data));
	}
	if (operation === 'create') {
		const data = await input(options, definitionFields);
		await confirm(options, `Create Command in Workspace ${workspaceUuid}?`);
		return sdkEnvelope(await commands.create(data));
	}

	const command = identifier(options.command, '--command');
	if (operation === 'get') return sdkEnvelope(await commands.get(command));
	if (operation === 'export') {
		const definition = await commands.exportDefinition(command);
		if (options.output === undefined) return sdkEnvelope(definition);
		const path = textOption(options.output, 'output');
		const content = JSON.stringify(definition, null, 2) + '\n';
		await writeFile(path, content, { flag: 'wx', mode: 0o600 });
		return sdkEnvelope({ path, bytes: Buffer.byteLength(content) });
	}
	if (operation === 'update' || operation === 'duplicate') {
		const fields = operation === 'update' ? definitionFields : ['name', 'slug'];
		const data = await input(options, [...fields, 'revision']);
		textOption(data.revision, 'revision');
		await confirm(
			options,
			`${operation === 'update' ? 'Update' : 'Duplicate'} Command ${command} in Workspace ${workspaceUuid}?`,
		);
		return sdkEnvelope(await commands[operation](command, data));
	}
	const revision = textOption(options.revision, 'revision');
	await confirm(options, `${operation} Command ${command} at revision ${revision} in Workspace ${workspaceUuid}?`);
	if (operation === 'delete') {
		await commands.delete(command, revision);
		return sdkEnvelope({ uuid: command, deleted: true });
	}
	return sdkEnvelope(await commands[operation](command, revision));
};
