import { workspaceReferenceContext } from 'src/services/command-context';
import { identifier } from 'src/utils/cli-input';
import { sdkEnvelope } from 'src/utils/sdk-output';

export const getDomain = async (options: any) => {
	const context = await workspaceReferenceContext(options);
	return sdkEnvelope(await context.workspaceReference.domains.get(identifier(options['domain'])));
};

export const verifyDomain = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	return sdkEnvelope(await workspaceReference.domains.verify(identifier(options.domain, '--domain')));
};
