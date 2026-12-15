import { PlaybooksError } from 'src/error.js';
import { action, get, identifier, record } from 'src/resource.js';
import type { Transport } from 'src/transport.js';
import type { Identifier } from 'src/types.js';

export interface FileSystemFile {
	path: string;
	kind?: 'file' | 'directory';
	/** Base64-encoded bytes; omitted for directories. */
	content?: string;
}
export interface FileSystemTree {
	revision: string;
	checksum: string;
	readOnly: boolean;
	files: FileSystemFile[];
}
export interface FileEntry {
	path: string;
	kind: 'file' | 'directory';
	size: number;
	checksum?: string;
}
export interface FileListing {
	revision: string;
	readOnly: boolean;
	files: FileEntry[];
}
export interface FileContent extends FileEntry {
	kind: 'file';
	revision: string;
	readOnly: boolean;
	checksum: string;
	encoding: 'utf8' | 'base64';
	content: string;
	nextOffset: number | null;
}
export type FileChange =
	| { operation: 'write'; path: string; content: string; encoding?: 'utf8' | 'base64' }
	| { operation: 'move'; path: string; destination: string }
	| { operation: 'remove'; path: string };
export interface FileChangeReceipt {
	chat: string;
	previousRevision: string;
	revision: string;
	dryRun: boolean;
	changed: boolean;
	changes: { operation: FileChange['operation']; path: string; destination?: string; checksum?: string }[];
}
export interface PlanDocument {
	uuid: string;
	title: string;
	currentRevisionId: string;
	readOnly: boolean;
	revision: { uuid: string; content: string; checksum: string };
}

/** Working content, never background Files. */
export class FileSystem {
	constructor(
		private transport: Transport,
		private path: string,
	) {}
	get() {
		return get<FileSystemTree>(this.transport, this.path);
	}
	download(): Promise<Uint8Array> {
		return this.transport.request(this.path, 'GET', undefined, { download: true }, true, true);
	}
	replace(input: { revision: string; files: FileSystemFile[] }) {
		return action<FileSystemTree>(this.transport, this.path, 'PUT', input);
	}
	preview(input: { revision: string; entryPoint?: string }) {
		return action<{ html: string; revision: string }>(this.transport, `${this.path}/preview`, 'POST', input);
	}
	list() {
		return get<FileListing>(this.transport, `${this.path}/entries`);
	}
	read(path: string, options: { revision?: string; encoding?: 'utf8' | 'base64'; offset?: number } = {}) {
		if (!path) throw new PlaybooksError(422, 'Select a working file.');
		return get<FileContent>(this.transport, `${this.path}/entries`, { ...options, path });
	}
	apply(input: { revision: string; changes: FileChange[]; dryRun?: boolean }) {
		return action<FileChangeReceipt>(this.transport, `${this.path}/changes`, 'POST', input);
	}
}

export class ConversationPlans {
	#transport: Transport;
	#path: string;
	constructor(transport: Transport, path: string) {
		this.#transport = transport;
		this.#path = path;
	}
	async current() {
		const { data }: { data: PlanDocument | null } = await this.#transport.request(`${this.#path}/current`);
		return data === null ? null : record(data);
	}
	source(messageId: Identifier, partId: string) {
		if (!partId || partId === '.' || partId === '..') throw new PlaybooksError(422, 'Provide a Plan source part.');
		return get<PlanDocument>(
			this.#transport,
			`${this.#path}/source/${identifier(messageId)}/${encodeURIComponent(partId)}`,
		);
	}
	get(id: Identifier, revision?: string) {
		return get<PlanDocument>(this.#transport, `${this.#path}/${identifier(id)}`, revision ? { revision } : {});
	}
	create(input: { title: string; content: string }) {
		return action<PlanDocument>(this.#transport, this.#path, 'POST', input);
	}
	revise(id: Identifier, input: { revision: string; content: string }) {
		return action<PlanDocument>(this.#transport, `${this.#path}/${identifier(id)}`, 'PUT', input);
	}
}
