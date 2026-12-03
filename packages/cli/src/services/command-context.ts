import { CliClient, CliError } from 'src/services/cli-client';
import { CliContext } from 'src/services/cli-context';
import { identifier } from 'src/utils/cli-input';
import { sdkEnvelope } from 'src/utils/sdk-output';

export const authenticated = async (options: any) => {
	const store = new CliContext(options.config);
	const credential = await store.credential();
	if (!credential?.token) throw new CliError(401, 'Sign in with playbooks login or set PLAYBOOKS_TOKEN.');
	const { token, source: credentialSource } = credential;
	if (/^pb_(sand|prod)_/.test(token))
		throw new CliError(401, 'Application keys cannot authenticate the CLI. Use a developer API key.');
	return { store, token, credentialSource, client: new CliClient(token) };
};

/** Select an explicit tenant for operation handles without requiring Workspace metadata access. */
export const workspaceReferenceContext = async (options: any) => {
	const explicitWorkspace = options.workspace !== undefined ? identifier(options.workspace, '--workspace') : undefined;
	const { store, client } = await authenticated(options);
	const state = await store.read();
	const workspaceValue = explicitWorkspace ?? state.workspace;
	if (workspaceValue === undefined)
		throw new CliError(422, 'Provide --workspace <id> or select a workspace with playbooks workspace use.');
	const workspaceUuid = identifier(workspaceValue, '--workspace');
	return { store, state, client, workspaceUuid, workspaceReference: client.workspaces.reference(workspaceUuid) };
};

export const workspaceContext = async (options: any) => {
	const context = await workspaceReferenceContext(options);
	const { client, workspaceUuid } = context;
	const workspaceResource = await client.workspaces.get(workspaceUuid);
	const workspace = sdkEnvelope(workspaceResource);
	if (workspace.data.uuid !== workspaceUuid)
		throw new CliError(403, 'The server did not resolve the requested workspace.');
	return { ...context, workspace, workspaceResource };
};

export const projectContext = async (options: any, params: { include?: string } = {}) => {
	if (options['target-agent'] !== undefined)
		throw new CliError(422, 'Use Project Agent conversation commands for managed Agents.');
	const id = identifier(options.project, '--project');
	const context = await workspaceReferenceContext(options);
	const projectResource = await context.workspaceReference.projects.get(id, {
		...params,
		...(options['target-test'] === undefined ? {} : { testId: identifier(options['target-test'], '--target-test') }),
	});
	const project = sdkEnvelope(projectResource);
	return { ...context, project, projectResource };
};
