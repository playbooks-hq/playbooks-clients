import { CliError } from 'src/services/cli-client';
import { workspaceReferenceContext } from 'src/services/command-context';
import { input } from 'src/utils/cli-input';
import { sdkEnvelope } from 'src/utils/sdk-output';
export const pluginPackages =
	(operation: 'sources' | 'list' | 'preview' | 'validate' | 'submit' | 'manage' | 'execute' | 'receipts') =>
	async (options: any) => {
		if (['submit', 'manage', 'execute'].includes(operation) && (!options.workspace || options.yes !== true))
			throw new CliError(422, 'Review the digest and confirm with --workspace and --yes.');
		const { workspaceReference } = await workspaceReferenceContext(options);
		const packages = workspaceReference.pluginPackages;
		if (operation === 'receipts') return sdkEnvelope(await packages.receipts(options.key));
		if (operation === 'sources') return sdkEnvelope(await packages.sources(options.key));
		if (operation === 'list') return sdkEnvelope(await packages.list());
		const body = await input(
			options,
			operation === 'execute'
				? ['uuid', 'digest', 'connectionId', 'revision', 'operation', 'requestId', 'input', 'confirmation']
				: undefined,
		);
		if (operation === 'validate') {
			const wrapped = Object.hasOwn(body, 'proposal');
			if (wrapped && Object.keys(body).some(key => key !== 'proposal' && key !== 'samples'))
				throw new CliError(422, 'Provide a proposal and optional samples only.');
			const report = wrapped ? await packages.validate(body.proposal, body.samples) : await packages.validate(body);
			if (report.status === 'failed' || report.samples.some(sample => sample.status !== 'rendered'))
				process.exitCode = 2;
			return sdkEnvelope(report);
		}
		return sdkEnvelope(await packages[operation](body));
	};
