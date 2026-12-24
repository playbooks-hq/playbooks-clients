import type { Transport } from 'src/transport.js';
export type ConnectorPublisher = { organization: string; domain: string; support: string; publicKey: string };
export type ConnectorPresentation = {
	running: string;
	completed: string;
	icon: 'plug' | 'calendar' | 'file-lines' | 'database' | 'magnifying-glass' | 'box';
	group?: { noun: string; verb: 'Read' | 'Checked' | 'Reviewed'; fields: string[] };
};
export type ConnectorManifest = {
	sourceRevision?: string;
	format: 1;
	key: string;
	version: string;
	audience: 'private' | 'workspace' | 'community' | 'official';
	name: string;
	description: string;
	operations: string[];
	publisher?: ConnectorPublisher;
	evidence?: { operations: Record<string, string>; gallery: string[] };
	http?: {
		host: string;
		setup?: string;
		apiKeyHeader?: 'X-API-Key' | 'Authorization';
		oauth?: { grant: 'client_credentials'; tokenPath: string; scopes: string[] };
		authentication: 'none' | 'oauth2' | 'apiKey';
		routes: Record<
			string,
			{
				method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
				path: string;
				fields?: string[];
				presentation?: ConnectorPresentation;
				effect: 'read' | 'standard' | 'destructive' | 'external_irreversible';
			}
		>;
	};
};
export type ConnectorProposal =
	| { kind: 'package'; manifest: ConnectorManifest }
	| {
			kind: 'claim';
			claim: {
				sourceRevision?: string;
				key: string;
				publisher: ConnectorPublisher;
				identity: string;
				domainControl: string;
				productAuthority: string;
				maintenanceTerms: string;
			};
	  };
export type ConnectorPackageTarget = { uuid: string; digest: string };
export type ConnectorPackageInvocation = ConnectorPackageTarget & {
	operation: string;
	requestId: string;
	input: Record<string, string | number | boolean>;
	confirmation?: string;
};
export type ConnectorSourcePackage = {
	format: 1;
	status: 'active';
	scopes: string[];
	key: string;
	name: string;
	sourceRevision: string;
	published: boolean;
	ownership: 'preview_only' | 'unclaimed' | 'submitted' | 'disputed' | 'maintainer' | 'claimed';
	operations: {
		name: string;
		routes: string[];
		executionOwners: Record<string, string>;
		presentation?: {
			running: string;
			completed: string;
			action: string;
			icon: string;
			submitted?: { label: string; detail: string };
			resultCount?: { field: string; singular: string; plural: string };
			group?: { noun: string; fields: string[]; verb?: 'Checked' | 'Read' | 'Reviewed' };
		};
		effect: string;
		readback: string | null;
		verification: Record<string, unknown> | null;
	}[];
};
export class ConnectorPackages {
	#transport: Transport;
	constructor(transport: Transport) {
		this.#transport = transport;
	}
	async sources(key?: string): Promise<ConnectorSourcePackage[]> {
		return (await this.#transport.request('/connector-packages/sources', 'GET', undefined, key ? { key } : {})).data;
	}
	async list() {
		return (await this.#transport.request('/connector-packages')).data;
	}
	async preview(proposal: ConnectorProposal) {
		return (await this.#transport.request('/connector-packages/preview', 'POST', proposal)).data;
	}
	async submit(input: { proposal: ConnectorProposal; digest: string; signature?: string }) {
		return (await this.#transport.request('/connector-packages/submit', 'POST', input)).data;
	}
	async receipts(key?: string): Promise<
		Array<
			ConnectorPackageTarget & {
				requestId: string;
				key: string;
				version: string;
				operation: string;
				createdAt: string;
				state: 'pending' | 'acknowledged' | 'unconfirmed';
				presentation?: ConnectorPresentation;
				effect: string;
			}
		>
	> {
		return (await this.#transport.request('/connector-packages/receipts', 'GET', undefined, key ? { key } : {})).data;
	}
	async execute(input: ConnectorPackageInvocation) {
		return (await this.#transport.request('/connector-packages/execute', 'POST', input)).data;
	}
	async manage(
		input: ConnectorPackageTarget &
			({ action: 'share' | 'remove' | 'withdraw' } | { action: 'install'; previous: string | null }),
	) {
		return (await this.#transport.request('/connector-packages/manage', 'POST', input)).data;
	}
}
