import { PlaybooksError } from 'src/error.js';
import { action, identifier, listing } from 'src/resource.js';
import type { Transport } from 'src/transport.js';
import type { ListOptions } from 'src/types.js';

export interface WorkspaceConnectionListOptions extends ListOptions {
	purpose?: 'all' | 'integration' | 'service_provider';
	serviceTarget?: string;
}

export type CollaborativeProvider = 'slack' | 'teams' | 'discord';
export type SharedDestination = { id: string; name: string; teamName?: string };
export type SharedDestinationReadiness = {
	ready: boolean;
	conversationAccountId?: number;
	installationRequired?: boolean;
	identityLinked?: boolean;
	linkInstructions?: string;
	installUrl?: string;
};
export type ConversationBinding = {
	id: number;
	revision: number;
	destination: SharedDestination;
	resource: { type: 'chat' | 'project'; id: string; name: string };
};
export type ConversationBindingInput = {
	destinationId: string;
	resourceType: 'chat' | 'project';
	resourceId: string;
} & ({ bindingId?: never; bindingRevision?: never } | { bindingId: number; bindingRevision: number });

export class WorkspaceConnections {
	readonly #transport: Transport;
	constructor(transport: Transport) {
		this.#transport = transport;
	}

	list(options?: WorkspaceConnectionListOptions) {
		return listing(this.#transport, '/plugins', options);
	}

	shared(provider: CollaborativeProvider, workspaceConnectionId: number) {
		if (!['slack', 'teams', 'discord'].includes(provider))
			throw new PlaybooksError(422, 'Choose Slack, Microsoft Teams, or Discord.');
		if (!Number.isSafeInteger(workspaceConnectionId) || workspaceConnectionId < 1)
			throw new PlaybooksError(422, 'Choose a valid Workspace Connection.');
		const account = `/plugins/${provider}/${identifier(workspaceConnectionId)}`;
		const bindings = `${account}/conversation-bindings`;
		return {
			listDestinations: () =>
				listing<SharedDestination, SharedDestinationReadiness>(this.#transport, `${account}/destinations`),
			listConversationBindings: () => listing<ConversationBinding>(this.#transport, bindings),
			saveConversationBinding: (input: ConversationBindingInput) =>
				action<ConversationBinding>(this.#transport, bindings, 'POST', input),
			removeConversationBinding: async (bindingId: number, bindingRevision: number) => {
				await action(this.#transport, `${bindings}/${identifier(bindingId)}`, 'DELETE', undefined, { bindingRevision });
			},
		};
	}
}
