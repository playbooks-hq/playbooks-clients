import { projectContext, workspaceContext } from 'src/services/command-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input, listParams } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

type Operation = 'list' | 'create' | 'get' | 'messages' | 'send' | 'result' | 'cancel' | 'retry';

export const managedAgentConversation = (kind: 'project' | 'site', operation: Operation) => async (options: any) => {
	const environment = identifier(options[kind], '--' + kind);
	const agent = identifier(options.agent, '--agent');
	const resource =
		kind === 'project'
			? (await projectContext(options)).projectResource
			: await (await workspaceContext(options)).workspaceResource.sites.get(environment);
	const conversations = resource.agents.conversations(agent);
	if (operation === 'list') return sdkList(await conversations.list(listParams(options)));
	if (operation === 'create')
		return sdkEnvelope(await conversations.create(await input(options, ['title', 'idempotencyKey'])));
	if (operation === 'result')
		return sdkEnvelope(await conversations.execution(identifier(options.execution, '--execution')));
	const conversation = identifier(options.conversation, '--conversation');
	if (operation === 'get') return sdkEnvelope(await conversations.get(conversation));
	if (operation === 'messages') return sdkList(await conversations.messages(conversation));
	await confirm(
		options,
		'Confirm ' +
			operation +
			' for ' +
			kind +
			' ' +
			environment +
			' Agent ' +
			agent +
			' conversation ' +
			conversation +
			'?',
	);
	if (operation === 'send')
		return sdkEnvelope(await conversations.send(conversation, await input(options, ['text', 'idempotencyKey'])));
	const execution = identifier(options.execution, '--execution');
	return sdkEnvelope(await conversations[operation](conversation, execution));
};
