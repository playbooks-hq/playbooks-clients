import { workspaceContext } from 'src/services/command-context';
import { identifier, includeParams, listParams, templateKindOption } from 'src/utils/cli-input';
import { sdkList } from 'src/utils/sdk-output';

export const listTemplates = async (options: any) => {
	const params = {
		...listParams(options, { sort: ['id', 'name', 'createdAt', 'updatedAt'] }),
		...includeParams(options, ['categories', 'license', 'stats']),
	};
	if (options.kind !== undefined) params.kind = templateKindOption(options.kind, true);
	if (options.category !== undefined) params.category = identifier(options.category, '--category');
	const context = await workspaceContext(options);
	return sdkList(await context.workspaceResource.templates.list(params));
};
