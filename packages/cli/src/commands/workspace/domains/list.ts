import { workspaceReferenceContext } from 'src/services/command-context';
import { listParams } from 'src/utils/cli-input';
import { sdkList } from 'src/utils/sdk-output';

export const listDomains = async (options: any) => {
	const params = listParams(options, { pageSizeMax: 100 });
	const context = await workspaceReferenceContext(options);
	return sdkList(await context.workspaceReference.domains.list(params));
};
