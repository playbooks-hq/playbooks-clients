import { CliError } from 'src/services/cli-client';
import { workspaceContext } from 'src/services/command-context';
import { input } from 'src/utils/cli-input';
import { sdkEnvelope } from 'src/utils/sdk-output';
export const connectorPackages =
	(operation: 'sources' | 'list' | 'preview' | 'submit' | 'manage' | 'execute' | 'receipts') =>
	async (options: any) => {
		if (['submit', 'manage', 'execute'].includes(operation) && (!options.workspace || options.yes !== true))
			throw new CliError(422, 'Review the digest and confirm with --workspace and --yes.');
		const { workspaceResource } = await workspaceContext(options);
		const packages = workspaceResource.connectorPackages;
		if (operation === 'receipts') return sdkEnvelope(await packages.receipts(options.key));
		if (operation === 'sources') return sdkEnvelope(await packages.sources(options.key));
		if (operation === 'list') return sdkEnvelope(await packages.list());
		const body = await input(options);
		return sdkEnvelope(await packages[operation](body));
	};
