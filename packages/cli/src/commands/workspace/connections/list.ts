import { CliError } from 'src/services/cli-client';
import { workspaceReferenceContext } from 'src/services/command-context';
import { listParams, textOption } from 'src/utils/cli-input';
import { sdkList } from 'src/utils/sdk-output';

export const listWorkspaceConnections = async (options: any) => {
	const params = listParams(options, { sort: ['id', 'createdAt', 'updatedAt'] });
	if (options.purpose !== undefined) {
		if (!['integration', 'service_provider', 'all'].includes(options.purpose))
			throw new CliError(422, 'Choose --purpose integration, service_provider or all.');
		params.purpose = options.purpose;
	}
	if (options['service-target'] !== undefined) {
		if (options.purpose !== undefined) throw new CliError(422, 'Choose either --purpose or --service-target.');
		params.serviceTarget = textOption(options['service-target'], 'service-target');
	}
	const context = await workspaceReferenceContext(options);
	return sdkList(await context.workspaceReference.connections.list(params));
};
