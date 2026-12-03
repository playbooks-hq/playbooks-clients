import { CliError } from 'src/services/cli-client';
import { workspaceContext, workspaceReferenceContext } from 'src/services/command-context';
import { identifier, input, integerOption, listParams } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

export const workerOperation = (operation: string) => async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	const owner = identifier(options.owner, '--owner');
	if (!['chat', 'project', 'project-agent', 'site-agent'].includes(options.kind))
		throw new CliError(422, 'Provide --kind chat, project, project-agent, or site-agent.');
	const agent = options.kind.endsWith('-agent') ? identifier(options.agent, '--agent') : null;
	let collection;
	let conversationId;
	if (agent) {
		const environment =
			options.kind === 'site-agent'
				? await (await workspaceContext(options)).workspaceResource.sites.get(owner)
				: await workspaceReference.projects.get(owner);
		const conversations = environment.agents.conversations(agent);
		const parent = identifier(options.conversation, '--conversation');
		conversationId = integerOption((await conversations.get(parent)).toJSON().id, 'conversation', 1);
		collection = conversations.workers(parent);
	} else {
		if (options.agent !== undefined) throw new CliError(422, '--agent requires a managed Agent owner kind.');
		conversationId = integerOption(options.conversation, 'conversation', 1);
		collection =
			options.kind === 'chat'
				? workspaceReference.chats.workers(owner)
				: (await workspaceReference.projects.get(owner)).workers;
	}
	if (operation === 'list') return sdkList(await collection.list({ ...listParams(options), conversationId }));
	if (operation === 'create') {
		const data = await input(options, [
			'idempotencyKey',
			'conversationId',
			'name',
			'description',
			'instructions',
			'modelId',
			'deliveryMode',
			'skillIds',
			'resourceSelection',
			'agentScope',
		]);
		if (data.conversationId !== undefined && integerOption(data.conversationId, 'conversationId', 1) !== conversationId)
			throw new CliError(422, 'Worker conversationId must match --conversation.');
		data.conversationId = conversationId;
		return sdkEnvelope(await collection.create(data));
	}
	const id = identifier(options.worker, '--worker');
	if (operation === 'cancel-task')
		return sdkEnvelope(await collection.cancelTask(id, identifier(options.task, '--task'), conversationId));
	if (operation === 'get') return sdkEnvelope(await collection.get(id, conversationId));
	if (operation === 'tasks') return sdkList(await collection.tasks(id, conversationId, listParams(options)));
	if (operation === 'update') {
		const data = await input(options, [
			'revision',
			'action',
			'name',
			'description',
			'instructions',
			'modelId',
			'deliveryMode',
			'skillIds',
			'resourceSelection',
			'agentScope',
		]);
		if (data.conversationId !== undefined && integerOption(data.conversationId, 'conversationId', 1) !== conversationId)
			throw new CliError(422, 'Worker conversationId must match --conversation.');
		data.conversationId = conversationId;
		return sdkEnvelope(await collection.update(id, data));
	}
	if (!options.yes) throw new CliError(422, 'Review the Worker and its revision, then confirm deletion with --yes.');
	const data = await input(options, ['revision']);
	return sdkEnvelope(await collection.delete(id, data.revision, conversationId));
};
