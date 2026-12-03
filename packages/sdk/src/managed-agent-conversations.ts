import { PlaybooksError } from 'src/error.js';
import { action, get, identifier, listing } from 'src/resource.js';
import { readEvents } from 'src/sse.js';
import { Transport } from 'src/transport.js';
import type { Identifier, ListOptions, MessageOptions, StreamOptions } from 'src/types.js';
import { Workers } from 'src/workers.js';

export interface ManagedAgentOperationGrant {
	capability: string;
	operation: string;
	args: Record<string, unknown>;
}

export class ManagedAgentConversations {
	constructor(
		protected readonly transport: Transport,
		private readonly path: string,
	) {}

	list(options?: ListOptions) {
		return listing(this.transport, this.path, options);
	}

	get(id: Identifier) {
		return get(this.transport, this.conversationPath(id));
	}

	create(input: { title?: string; idempotencyKey: string }) {
		return this.submit(this.path, { title: input.title }, input.idempotencyKey);
	}

	messages(id: Identifier, options?: MessageOptions) {
		return listing(this.transport, this.conversationPath(id) + '/messages', options);
	}

	send(
		id: Identifier,
		input: {
			text: string;
			idempotencyKey: string;
			operationGrant?: ManagedAgentOperationGrant;
			attachments?: { mediaId: number }[];
		},
	) {
		const { idempotencyKey, ...message } = input;
		return this.submit(this.conversationPath(id) + '/messages', message, idempotencyKey);
	}

	execution(executionId: Identifier) {
		return get(this.transport, this.path.replace(/\/conversations$/, '') + '/executions/' + identifier(executionId));
	}

	control(id: Identifier, executionId: Identifier) {
		return get(this.transport, this.executionPath(id, executionId) + '/control');
	}

	retry(id: Identifier, executionId: Identifier) {
		return action(this.transport, this.executionPath(id, executionId) + '/retry', 'POST');
	}

	continueQueue(id: Identifier, executionId: Identifier, holdId: string) {
		return action(this.transport, this.executionPath(id, executionId) + '/continue', 'POST', { holdId });
	}

	continueFunding(id: Identifier, executionId: Identifier, dispatchGeneration: number) {
		return action(this.transport, this.executionPath(id, executionId) + '/continue', 'POST', { dispatchGeneration });
	}

	uploadAttachment(
		id: Identifier,
		input: { name: string; mimeType: string; bytes: Uint8Array; idempotencyKey: string },
	) {
		return this.submit(
			this.conversationPath(id) + '/attachments/uploads',
			{
				name: input.name,
				mimeType: input.mimeType,
				contentBase64: Buffer.from(input.bytes).toString('base64'),
			},
			input.idempotencyKey,
		);
	}

	attachment(id: Identifier, attachmentId: Identifier, action: 'download' | 'preview' = 'download'): Promise<Buffer> {
		return this.transport.request(
			this.conversationPath(id) + '/attachments/' + identifier(attachmentId) + '/' + action,
			'GET',
			undefined,
			{},
			true,
			true,
		);
	}

	cancel(id: Identifier, executionId: Identifier) {
		return action(this.transport, this.executionPath(id, executionId) + '/cancel', 'POST');
	}

	async *stream(id: Identifier, options: StreamOptions) {
		const body = await this.transport.openStream(this.conversationPath(id) + '/stream', options.signal);
		options.onActivity?.();
		yield* readEvents(body, options.onActivity ?? (() => {}));
	}

	private executionPath(id: Identifier, executionId: Identifier) {
		return this.conversationPath(id) + '/executions/' + identifier(executionId);
	}

	protected conversationPath(id: Identifier) {
		return this.path + '/' + identifier(id);
	}

	private async submit(path: string, data: object, idempotencyKey: string) {
		const response = await this.transport.request(path, 'POST', data, {}, false, false, false, undefined, {
			'Idempotency-Key': idempotencyKey,
		});
		return response.data;
	}
}

/** A human builder's scoped conversation collection. */
export class ManagedAgentBuilderConversations extends ManagedAgentConversations {
	workers(id: Identifier) {
		return new Workers(this.transport, this.conversationPath(id) + '/workers');
	}
}

/** Construct one backend conversation client for an already authenticated application user. */
export function managedAgentRuntime(
	options: { baseUrl: string; apiKey: string; subject: string },
	agentId: Identifier,
) {
	if (!options.apiKey.startsWith('pb_agt_') || !/^[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}$/.test(options.subject))
		throw new PlaybooksError(422, 'A runtime credential and a valid authenticated application subject are required.');
	return new ManagedAgentConversations(
		new Transport(options, undefined, undefined, { 'Playbooks-Agent-Subject': options.subject }),
		'/agents/' + identifier(agentId) + '/conversations',
	);
}
