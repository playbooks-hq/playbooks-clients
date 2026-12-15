import { version } from 'package.json';
import { authenticated } from 'src/services/command-context';
import { codexRegistration } from 'src/services/mcp-service';
import { sdkEnvelope } from 'src/utils/sdk-output';

export const status = async (options: any) => {
	const { client, store, credentialSource } = await authenticated(options);
	const session = sdkEnvelope(await client.session.get());
	return {
		data: {
			user: { id: session.data.id, uuid: session.data.uuid, name: session.data.name },
			credentialSource,
			...(await store.read()),
		},
	};
};

export const doctor = async (options: any) => {
	const codex = await codexRegistration();
	const diagnostics = { cliVersion: version, nodeVersion: process.version, codex };
	try {
		const { data } = await status(options);
		return {
			data: {
				...diagnostics,
				authenticated: true,
				credentialSource: data.credentialSource,
				workspace: data.workspace,
				next:
					codex === 'matched'
						? 'Reconnect and inspect playbooks_help to verify the running MCP version and toolsets.'
						: ['missing', 'version-mismatch'].includes(codex)
							? 'Run playbooks mcp install codex and reconnect.'
							: 'Review the Codex Playbooks registration.',
			},
		};
	} catch (error) {
		process.exitCode = 1;
		return {
			data: {
				...diagnostics,
				authenticated: false,
				next:
					error.status === 401
						? 'Run playbooks login or check PLAYBOOKS_TOKEN.'
						: 'Check API connectivity, configuration and credentials with playbooks status.',
			},
		};
	}
};
