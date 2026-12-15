import { action, get, identifier, listing } from 'src/resource.js';
import type { Transport } from 'src/transport.js';
import type { CommandCreate, CommandData, CommandDuplicate, CommandListOptions, CommandUpdate } from 'src/types.js';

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
