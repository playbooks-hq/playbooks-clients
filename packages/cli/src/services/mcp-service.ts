import os from 'node:os';
import Path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { version } from 'package.json';
import { parse } from 'smol-toml';
import { CliError } from 'src/services/cli-client';
import { checkOrCreateFile, readFile, writeFile } from 'src/utils/fs';

const PLAYBOOKS_MCP_SERVER_NAME = 'playbooks';
const PLAYBOOKS_MCP_PACKAGE = `@playbooks/mcp@${version}`;

export const createPlaybooksMcpServerConfig = (platform: NodeJS.Platform = process.platform) => {
	if (platform === 'win32') {
		return {
			type: 'stdio',
			command: 'cmd',
			args: ['/c', 'npx', '-y', PLAYBOOKS_MCP_PACKAGE],
		};
	}

	return {
		type: 'stdio',
		command: 'npx',
		args: ['-y', PLAYBOOKS_MCP_PACKAGE],
	};
};

export const getClaudeConfigPath = (homeDir = os.homedir()) => {
	return Path.join(homeDir, '.claude.json');
};

export const getCursorConfigPath = (homeDir = os.homedir()) => {
	return Path.join(homeDir, '.cursor', 'mcp.json');
};

export const getCodexConfigPath = (homeDir = os.homedir()) => {
	return Path.join(homeDir, '.codex', 'config.toml');
};

export const getVscodeConfigPath = (homeDir = os.homedir()) => {
	return Path.join(homeDir, '.vscode', 'mcp.json');
};

const configError = () =>
	new CliError(422, 'Cannot safely update the existing MCP configuration. Check the Playbooks entry and file syntax.');
const isTable = (value: unknown): value is Record<string, any> =>
	!!value && typeof value === 'object' && !Array.isArray(value);

const parseMcpConfig = (contents: string) => {
	try {
		return contents.trim().length > 0 ? JSON.parse(contents) : {};
	} catch {
		throw configError();
	}
};

const packageArg = (value: unknown) => typeof value === 'string' && /^@playbooks\/mcp(?:@[^\s]+)?$/.test(value);

// Update only the package argument we manage. Preserve user-selected toolsets,
// environment, timeouts, read-only mode and editor-specific preferences.
const managedArgs = (existing: unknown) => {
	if (
		!isTable(existing) ||
		!Array.isArray(existing.args) ||
		!['cmd', 'npx'].includes(existing.command) ||
		existing.args.filter(packageArg).length !== 1
	)
		throw configError();
	return existing.args.map(arg => (packageArg(arg) ? PLAYBOOKS_MCP_PACKAGE : arg));
};

const mergeServer = (config: unknown, key: string, platform: NodeJS.Platform) => {
	if (!isTable(config) || (config[key] !== undefined && !isTable(config[key]))) throw configError();
	const servers = config[key] ?? {};
	const current = servers[PLAYBOOKS_MCP_SERVER_NAME];
	const next =
		current === undefined ? createPlaybooksMcpServerConfig(platform) : { ...current, args: managedArgs(current) };
	return { ...config, [key]: { ...servers, [PLAYBOOKS_MCP_SERVER_NAME]: next } };
};

const parseCodex = (contents: string) => {
	try {
		return parse(contents, { integersAsBigInt: true });
	} catch {
		throw configError();
	}
};

const codexServer = (config: ReturnType<typeof parseCodex>) => {
	const servers: unknown = config.mcp_servers;
	if (servers === undefined) return undefined;
	if (!isTable(servers)) throw configError();
	return servers.playbooks;
};

export const mergeCodexConfig = (contents: string) => {
	const config = parseCodex(contents);
	const current = codexServer(config);
	if (current === undefined) {
		const next =
			contents + '\n[mcp_servers.playbooks]\ncommand = "npx"\nargs = ["-y", "' + PLAYBOOKS_MCP_PACKAGE + '"]\n';
		parseCodex(next);
		return next;
	}
	const desired = managedArgs(current);
	if (!isTable(current)) throw configError();
	if (isDeepStrictEqual(current.args, desired)) return contents;
	const previous = current.args.find(packageArg);
	current.args = desired;
	// Preserve formatting and comments, including multiline arrays. Accept only
	// an edit that parses back to the original document with just args changed.
	for (const match of contents.matchAll(/(["'])@playbooks\/mcp(?:@[^\s"']+)?\1/g)) {
		if (match[0].slice(1, -1) !== previous) continue;
		const updated =
			contents.slice(0, match.index) +
			JSON.stringify(PLAYBOOKS_MCP_PACKAGE) +
			contents.slice(match.index + match[0].length);
		if (isDeepStrictEqual(parseCodex(updated), config)) return updated;
	}
	throw configError();
};

export const codexRegistration = async () => {
	try {
		const current = codexServer(parseCodex((await readFile(getCodexConfigPath())).toString()));
		if (current === undefined) return 'missing';
		if (!isTable(current) || !Array.isArray(current.args)) return 'custom';
		if (current.enabled === false) return 'disabled';
		if (current.args.includes(PLAYBOOKS_MCP_PACKAGE)) return 'matched';
		return current.args.some(packageArg) ? 'version-mismatch' : 'custom';
	} catch (error) {
		return error.code === 'ENOENT' ? 'missing' : 'unreadable';
	}
};

class McpService {
	async configureJsonMcpFile(props: { filePath: string; platform?: NodeJS.Platform }) {
		const filePath = props.filePath;
		const platform = props.platform || process.platform;
		const pathName = Path.dirname(filePath);
		const fileName = Path.basename(filePath);

		await checkOrCreateFile(pathName, fileName);

		const contents = await readFile(filePath);
		const config = parseMcpConfig(contents.toString());
		const formattedConfig = mergeServer(config, 'mcpServers', platform);

		await writeFile(filePath, `${JSON.stringify(formattedConfig, null, 2)}\n`);

		return { filePath, config: formattedConfig };
	}

	async configureClaude(props: { filePath?: string; platform?: NodeJS.Platform } = {}) {
		return await this.configureJsonMcpFile({
			filePath: props.filePath || getClaudeConfigPath(),
			platform: props.platform,
		});
	}

	async configureCursor(props: { filePath?: string; platform?: NodeJS.Platform } = {}) {
		return await this.configureJsonMcpFile({
			filePath: props.filePath || getCursorConfigPath(),
			platform: props.platform,
		});
	}

	async configureCodex(props: { filePath?: string } = {}) {
		const filePath = props.filePath || getCodexConfigPath();
		const pathName = Path.dirname(filePath);
		const fileName = Path.basename(filePath);

		await checkOrCreateFile(pathName, fileName);

		const contents = (await readFile(filePath)).toString();
		const formattedConfig = mergeCodexConfig(contents);

		if (formattedConfig !== contents) await writeFile(filePath, formattedConfig);

		return { filePath, config: formattedConfig };
	}

	async configureVscode(props: { filePath?: string; platform?: NodeJS.Platform } = {}) {
		const filePath = props.filePath || getVscodeConfigPath();
		const platform = props.platform || process.platform;
		const pathName = Path.dirname(filePath);
		const fileName = Path.basename(filePath);

		await checkOrCreateFile(pathName, fileName);

		const contents = await readFile(filePath);
		const config = parseMcpConfig(contents.toString());
		const formattedConfig = mergeServer(config, 'servers', platform);

		await writeFile(filePath, `${JSON.stringify(formattedConfig, null, 2)}\n`);

		return { filePath, config: formattedConfig };
	}
}

export { McpService };
