import { CliError } from 'src/services/cli-client';
import { workspaceReferenceContext } from 'src/services/command-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input, integerOption } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

export const sharedConnection =
	(operation: 'destinations' | 'conversation-bindings' | 'bind-conversation' | 'disconnect-conversation') =>
	async (options: any) => {
		const provider = options.provider;
		if (provider !== 'slack' && provider !== 'teams' && provider !== 'discord')
			throw new CliError(422, 'Choose --provider slack, teams, or discord.');
		const account = integerOption(options.account, 'account', 1);
		const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
		const connection = workspaceReference.connections.shared(provider, account);
		const context = `${provider} account ${account} in Workspace ${workspaceUuid}`;
		if (operation === 'destinations') return sdkList(await connection.listDestinations());
		if (operation === 'conversation-bindings') return sdkList(await connection.listConversationBindings());
		if (operation === 'disconnect-conversation') {
			const binding = integerOption(options.binding, 'binding', 1);
			const revision = integerOption(options.revision, 'revision', 1);
			const { data } = await connection.listConversationBindings();
			const selected = data.find(item => item.id === binding && item.revision === revision);
			if (!selected) throw new CliError(409, 'The binding changed. List current bindings before retrying.');
			await confirm(
				options,
				`Disconnect destination ${destinationLabel(selected.destination.id)} from ${selected.resource.type} ${identifier(selected.resource.id)} using binding ${binding} revision ${revision} on ${context}?`,
			);
			await connection.removeConversationBinding(binding, revision);
			return { data: { id: binding, disconnected: true } };
		}
		const data = await input(options, ['destinationId', 'resourceType', 'resourceId', 'bindingId', 'bindingRevision']);
		if (data.resourceType !== 'chat' && data.resourceType !== 'project')
			throw new CliError(422, 'Choose resourceType chat or project.');
		const resource = identifier(data.resourceId);
		const destination = destinationLabel(data.destinationId);
		const reassignment = data.bindingId !== undefined || data.bindingRevision !== undefined;
		const binding = reassignment
			? ` using binding ${integerOption(data.bindingId, 'binding', 1)} revision ${integerOption(data.bindingRevision, 'revision', 1)}`
			: '';
		await confirm(
			options,
			`${reassignment ? 'Reassign' : 'Bind'} destination ${destination} to ${data.resourceType} ${resource}${binding} on ${context}?`,
		);
		return sdkEnvelope(await connection.saveConversationBinding(data));
	};

function destinationLabel(value: unknown) {
	if (typeof value !== 'string' || !value.trim() || /\p{Cc}/u.test(value))
		throw new CliError(422, 'Provide an exact destination ID from discovery.');
	return value;
}
