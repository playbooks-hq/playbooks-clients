import { Collection } from 'src/collection.js';
import { Commands } from 'src/commands.js';
import { CustomerArtifacts } from 'src/customer-artifacts.js';
import { PlaybooksError } from 'src/error.js';
import { ConversationPlans, FileSystem } from 'src/file-system.js';
import { Files } from 'src/files.js';
import { Inbox } from 'src/inbox.js';
import { Conversation, Conversations, Runs } from 'src/operators.js';
import { PluginPackages } from 'src/plugin-packages.js';
import { Projects } from 'src/project.js';
import { action, get, identifier, listing, record, Resource } from 'src/resource.js';
import type { SiteData } from 'src/sites.js';
import { Sites } from 'src/sites.js';
import { Sources } from 'src/sources.js';
import type { Transport } from 'src/transport.js';
import type { BudgetUpdate, TemplateListOptions } from 'src/types.js';
import type {
	MemberData,
	MemberGovernance,
	MemberListOptions,
	MemberUpdate,
	TemplateData,
	TemplateUpdate,
} from 'src/types.js';
import type {
	ChatCreate,
	ChatData,
	ChatScheduleCreate,
	ChatScheduleMutation,
	ChatScheduleTiming,
	ChatTemplateImport,
	ChatTemplateImportResult,
	ChatTemplateSetup,
	ChatTemplateSetupItem,
	ChatUpdate,
	DnsRecordInput,
	DomainData,
	Identifier,
	ListOptions,
	SettingsInput,
	WorkspaceData,
	WorkspaceUpdate,
} from 'src/types.js';
import { Workers } from 'src/workers.js';
import { WorkspaceConnections } from 'src/workspace-connections.js';

export interface Workspace extends Readonly<WorkspaceData> {
	readonly uuid: string;
}

export class Workspace extends Resource<WorkspaceData> {
	declare readonly id: number;
	declare readonly uuid: string;
	declare readonly name: string;
	#transport: Transport;
	#identity: string;
	constructor(transport: Transport, data: WorkspaceData) {
		super(data);
		this.#transport = transport;
		this.#identity = data.uuid;
	}
	async update(input: WorkspaceUpdate) {
		const data = await updateWorkspace(this.#transport, this.#identity, input);
		if (data.id !== this.id) throw new PlaybooksError(502, 'The updated Workspace identity did not match.');
		this.replace(data);
		return this;
	}
	get commands() {
		return new Commands(this.#transport);
	}
	get projects() {
		return new Projects(this.#transport);
	}
	get sites() {
		return new Sites(this.#transport);
	}
	get conversations() {
		return new Conversations(this.#transport, this.id, false);
	}
	get runs() {
		return new Runs(this.#transport, '/chats/runs');
	}
	get chats() {
		return chats(this.#transport);
	}

	conversationPlans(conversationId: Identifier, projectId?: Identifier) {
		return new ConversationPlans(
			this.#transport,
			`${projectId === undefined ? '' : `/projects/${identifier(projectId)}`}/conversations/${identifier(conversationId)}/plans`,
		);
	}
	get chatSchedules() {
		return chatSchedules(this.#transport);
	}
	get files() {
		return new Files(this.#transport, '/files');
	}
	get templates() {
		const collection = new Collection<TemplateData, TemplateUpdate>(this.#transport, '/templates', 'PATCH');
		return {
			list: (options?: TemplateListOptions) => {
				if (options?.kind && !['artifact', 'site', 'workspace', 'chat', 'project'].includes(options.kind))
					throw new PlaybooksError(422, 'Select a current Template kind.');
				return collection.list(options);
			},
			get: (id: Identifier, options: { include?: string } = {}) => collection.get(id, options),
			update: (id: Identifier, input: TemplateUpdate) => collection.update(id, input),
			unpublish: (id: Identifier) =>
				action<TemplateData>(this.#transport, `/templates/${identifier(id)}/unpublish`, 'POST'),
			archive: (id: Identifier) =>
				action<TemplateData>(this.#transport, `/templates/${identifier(id)}/archive`, 'POST'),
			unarchive: (id: Identifier) =>
				action<TemplateData>(this.#transport, `/templates/${identifier(id)}/unarchive`, 'POST'),
			delete: async (id: Identifier): Promise<void> => {
				await action(this.#transport, `/templates/${identifier(id)}`, 'DELETE');
			},
			versions: (id: Identifier, options?: ListOptions) =>
				listing(this.#transport, `/templates/${identifier(id)}/versions`, options),
		};
	}
	get members() {
		const collection = new Collection<MemberData, MemberUpdate>(this.#transport, '/workspace/members');
		return {
			list: (options?: MemberListOptions) => {
				const { status, role, ...filters } = options || {};
				return collection.list({
					...filters,
					...(status && status !== 'all' ? { status } : {}),
					...(role && role !== 'all' ? { role } : {}),
				});
			},
			get: (id: Identifier, options: { include?: string } = {}) => collection.get(id, options),
			update: (id: Identifier, input: MemberUpdate) => collection.update(id, input),
			governance: (id: Identifier) =>
				get<MemberGovernance>(
					this.#transport,
					`/session/workspaces/${identifier(this.#identity)}/members/${identifier(id)}/governance`,
				),
			deactivate: (id: Identifier, revision: string) => this.memberGovernanceAction(id, 'deactivate', { revision }),
			reactivate: (id: Identifier, revision: string) => this.memberGovernanceAction(id, 'reactivate', { revision }),
			reassign: (id: Identifier, input: { revision: string; recipientUserId: number }) =>
				this.memberGovernanceAction(id, 'reassign', input),
			remove: (id: Identifier, input: { revision: string; typedName: string }) =>
				this.memberGovernanceAction(id, 'remove', input),
		};
	}
	private memberGovernanceAction(id: Identifier, operation: string, input: Record<string, unknown>) {
		return action(
			this.#transport,
			`/session/workspaces/${identifier(this.#identity)}/members/${identifier(id)}/${operation}`,
			'POST',
			input,
		);
	}
	get invitations() {
		return {
			list: (options?: ListOptions) => listing(this.#transport, '/workspace/access-invitations', options),
			create: (input: { email: string; role: string }) =>
				action(this.#transport, '/workspace/access-invitations', 'POST', input),
			revoke: (id: Identifier) => action(this.#transport, `/workspace/access-invitations/${identifier(id)}`, 'DELETE'),
		};
	}
	get settings() {
		return {
			get: () => get(this.#transport, '/workspace/preferences'),
			update: (input: SettingsInput) => action(this.#transport, '/workspace/preferences', 'PUT', input),
		};
	}
	get resourceRetention() {
		const path = '/workspace/policies/resource-retention';
		return {
			get: () => get(this.#transport, path),
			update: (retainDeletedResources30Days: boolean) =>
				action(this.#transport, path, 'PUT', { retainDeletedResources30Days }),
		};
	}
	get retainedResources() {
		return {
			restore: (type: 'chat' | 'project' | 'site' | 'artifact', resourceId: Identifier) =>
				action(this.#transport, `/workspace/retained-resources/${type}/${identifier(resourceId)}/restore`, 'POST', {}),
		};
	}
	get designs() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/workspace/designs', options) };
	}
	get skills() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/workspace/skills', options) };
	}
	get mcps() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/mcps', options) };
	}
	get pluginPackages() {
		return new PluginPackages(this.#transport);
	}
	get connections() {
		return new WorkspaceConnections(this.#transport);
	}
	get secrets() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/secrets', options) };
	}
	get inbox() {
		return new Inbox(this.#transport);
	}
	get activity() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/activities', options) };
	}
	get usage() {
		return { get: () => get(this.#transport, '/workspace/usage') };
	}
	get budget() {
		return {
			get: () => get(this.#transport, '/workspace/budget'),
			update: (input: BudgetUpdate) => action(this.#transport, '/workspace/budget', 'PUT', input),
		};
	}
	get credits() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/workspace/credits', options) };
	}
	get invoices() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/workspace/invoices', options) };
	}
	get settlements() {
		return {
			list: (options?: ListOptions) => listing(this.#transport, '/workspace/settlements', options),
			get: (id: Identifier) => get(this.#transport, `/workspace/settlements/${identifier(id)}`),
		};
	}
	get transfers() {
		return { list: (options?: ListOptions) => listing(this.#transport, '/workspace/transfers', options) };
	}
	get domains() {
		return domains(this.#transport);
	}
}

export const updateWorkspace = async (transport: Transport, id: Identifier, input: WorkspaceUpdate) => {
	const data = await action<WorkspaceData>(transport, '/workspace', 'PUT', input);
	if (data.uuid !== String(id)) throw new PlaybooksError(502, 'The updated Workspace identity did not match.');
	return data;
};

export const chats = (transport: Transport) => {
	const path = '/chats';
	const fetchChat = (id: Identifier) => get<ChatData>(transport, `${path}/${identifier(id)}`);
	return {
		workers: (id: Identifier) => new Workers(transport, `${path}/${identifier(id)}/workers`),
		sites: (id: Identifier) => listing<SiteData>(transport, `${path}/${identifier(id)}/sites`),
		list: (
			options?: ListOptions & { archived?: boolean; tab?: 'all' | 'owner' | 'collaborator' | 'pinned' | 'archive' },
		) => listing<ChatData>(transport, path, options),
		get: fetchChat,
		conversation: async (id: Identifier) => {
			const chat = await fetchChat(id);
			if (!transport.workspace || chat.workspace?.uuid !== transport.workspace)
				throw new PlaybooksError(403, 'The Chat does not belong to the requested Workspace.');
			const conversation = chat.conversation;
			if (
				chat.uuid !== String(id) ||
				!Number.isSafeInteger(chat.id) ||
				!Number.isSafeInteger(chat.conversationId) ||
				!conversation?.uuid ||
				conversation.id !== chat.conversationId ||
				conversation.chatId !== chat.id
			)
				throw new PlaybooksError(502, 'The returned conversation does not match the requested Chat.');
			return new Conversation(transport, conversation, false);
		},
		templateSetup: (id: Identifier) => get<ChatTemplateSetup>(transport, `${path}/${identifier(id)}/template-setup`),
		templateSetupItem: (id: Identifier, category: ChatTemplateSetupItem['category'], key: string) => {
			if (!key) throw new PlaybooksError(422, 'Provide a Template package key.');
			return get<ChatTemplateSetupItem>(
				transport,
				`${path}/${identifier(id)}/template-setup/items/${category}/${encodeURIComponent(key)}`,
			);
		},
		importTemplateResources: (id: Identifier, input: ChatTemplateImport) =>
			action<ChatTemplateImportResult>(transport, `${path}/${identifier(id)}/template-setup/import`, 'POST', input),
		create: (input: ChatCreate) => action<ChatData>(transport, path, 'POST', input),
		update: (id: Identifier, input: ChatUpdate) =>
			action<ChatData>(transport, `${path}/${identifier(id)}`, input.action === 'delete' ? 'DELETE' : 'PUT', input),
		sources: (id: Identifier) => new Sources(transport, `${path}/${identifier(id)}/sources`),
		artifacts: (id: Identifier) => new CustomerArtifacts<'chat'>(transport, `${path}/${identifier(id)}/artifacts`),
		fileSystem: (id: Identifier) => new FileSystem(transport, `${path}/${identifier(id)}/file-system`),
	};
};

export const domains = (transport: Transport) => {
	return {
		list: (options?: ListOptions) => listing(transport, '/domains', options),
		get: (id: Identifier) => get<DomainData>(transport, `/domains/${identifier(id)}`),
		add: (input: { name: string }) => action<DomainData>(transport, '/domains', 'POST', input),
		verify: (id: Identifier) => action<DomainData>(transport, `/domains/${identifier(id)}/verify`, 'POST', {}),
		records: (domainId: Identifier) => {
			const path = `/domains/${identifier(domainId)}/dns-records`;
			return {
				list: (options?: ListOptions) => listing(transport, path, options),
				create: (input: DnsRecordInput) => action(transport, path, 'POST', input),
				update: (id: Identifier, input: DnsRecordInput) => action(transport, `${path}/${identifier(id)}`, 'PUT', input),
				delete: (id: Identifier) => action(transport, `${path}/${identifier(id)}`, 'DELETE'),
			};
		},
	};
};

export const chatSchedules = (transport: Transport) => {
	const path = '/chats/schedules';
	return {
		list: async (options: { originConversationId?: string; conversationOnly?: boolean } = {}) => {
			const response = await transport.request(path, 'GET', undefined, options);
			return { ...response, data: response.data.map(record) };
		},
		get: (id: Identifier) => get(transport, `${path}/${identifier(id)}`),
		preview: (input: ChatScheduleTiming) => action(transport, `${path}/preview`, 'POST', input),
		create: (input: ChatScheduleCreate) => action(transport, path, 'POST', input),
		update: (id: Identifier, input: ChatScheduleMutation) =>
			action(transport, `${path}/${identifier(id)}`, 'PUT', input),
	};
};
