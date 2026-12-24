import type { Transport } from 'src/transport.js';
export type ConnectorPublisher = { organization: string; domain: string; support: string; publicKey: string };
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
		authentication: 'none' | 'oauth2' | 'apiKey';
		routes: Record<
			string,
			{
				method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
				path: string;
				fields?: string[];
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
	key: string;
	name: string;
	sourceRevision: string;
	published: boolean;
	ownership: 'preview_only' | 'unclaimed' | 'submitted' | 'disputed' | 'maintainer' | 'claimed';
	operations: {
		name: string;
		routes: string[];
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
