import { action, get, identifier, listing } from 'src/resource.js';
import type { Transport } from 'src/transport.js';
import type {
	CommandCreate,
	CommandData,
	CommandDefinition,
	CommandDefinitionInput,
	CommandDefinitionValidation,
	CommandDuplicate,
	CommandListOptions,
	CommandUpdate,
} from 'src/types.js';

export class Commands {
	#transport: Transport;
	constructor(transport: Transport) {
		this.#transport = transport;
	}
	list(options?: CommandListOptions) {
		return listing<CommandData>(this.#transport, '/commands', options);
	}
	get(id: string) {
		return get<CommandData>(this.#transport, `/commands/${identifier(id)}`);
	}
	create(input: CommandCreate) {
		return action<CommandData>(this.#transport, '/commands', 'POST', input);
	}
	validate(input: CommandDefinitionInput) {
		return action<CommandDefinitionValidation>(this.#transport, '/commands/validate', 'POST', input);
	}
	importDefinition(input: CommandDefinitionInput) {
		return action<CommandData>(this.#transport, '/commands/import', 'POST', input);
	}
	async exportDefinition(id: string): Promise<CommandDefinition> {
		return (await this.#transport.request(`/commands/${identifier(id)}/export`, 'GET')).data;
	}
	update(id: string, input: CommandUpdate) {
		return action<CommandData>(this.#transport, `/commands/${identifier(id)}`, 'PUT', input);
	}
	duplicate(id: string, input: CommandDuplicate) {
		return action<CommandData>(this.#transport, `/commands/${identifier(id)}/duplicate`, 'POST', input);
	}
	archive(id: string, revision: string) {
		return action<CommandData>(this.#transport, `/commands/${identifier(id)}/archive`, 'POST', { revision });
	}
	restore(id: string, revision: string) {
		return action<CommandData>(this.#transport, `/commands/${identifier(id)}/restore`, 'POST', { revision });
	}
	async delete(id: string, revision: string): Promise<void> {
		await action(this.#transport, `/commands/${identifier(id)}`, 'DELETE', undefined, { revision });
	}
}
