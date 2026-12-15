import { randomUUID } from 'node:crypto';

import { CliError } from 'src/services/cli-client';
import { workspaceReferenceContext } from 'src/services/command-context';
import { projectMessageContext, workspaceConversationContext } from 'src/services/conversation-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, integerOption, textOption } from 'src/utils/cli-input';
import { validateMessage } from 'src/utils/message-input';
import { sdkEnvelope } from 'src/utils/sdk-output';
import { terminalText } from 'src/utils/terminal-text';

export const target = async (options: any) => {
	if (!options.workspace || Boolean(options.project) === Boolean(options.chat))
		throw new CliError(422, 'Specify --workspace and exactly one of --chat or --project.');
	if (options.project) {
		const context = await projectMessageContext(options);
		const branch = integerOption(options.branch ?? context.conversation.latestBranchId, 'branch', 1);
		return {
			messages: context.messages,
			runs: context.projectResource.runs,
			owner: context.project,
			conversation: context.conversation,
			branch,
		};
	}
	if (options.branch !== undefined || options['max-credits'] !== undefined)
		throw new CliError(422, 'Branch and credit limits here require a Project.');
	const { workspaceReference } = await workspaceReferenceContext(options);
	const chat = await workspaceReference.chats.get(identifier(options.chat, '--chat'));
	const context = await workspaceConversationContext({
		...options,
		conversation: options.conversation ?? chat.conversation?.uuid,
	});
	return {
		messages: context.messages,
		runs: workspaceReference.runs,
		owner: sdkEnvelope(chat),
		conversation: context.conversation,
		branch: undefined,
	};
};

export const submit = async (options: any, text: string) => {
	const request = validateMessage({
		text,
		mode: options.mode ?? 'plan',
		idempotencyKey: options['request-id'] ?? randomUUID(),
		...(options.model !== undefined && { modelId: options.model }),
		...(options.delivery !== undefined && { deliveryMode: options.delivery }),
		...(options['max-credits'] !== undefined && {
			maxCredits: Number(textOption(String(options['max-credits']), 'max-credits')),
		}),
	});
	const selected = await target(options);
	await confirm(
		options,
		terminalText(
			`Submit ${request.mode} to ${selected.owner.data.uuid} / ${selected.conversation.uuid}${selected.branch ? ' branch ' + selected.branch : ''} in ${options.workspace} with model ${request.modelId ?? 'default'}? ${request.maxCredits === undefined ? 'May consume credits.' : 'Request limit ' + request.maxCredits + ' credits.'}`,
		),
	);
	try {
		const response = await selected.messages.create(request);
		return {
			data: {
				message: response.toJSON(),
				workspace: options.workspace,
				owner: selected.owner.data.uuid,
				webPath: selected.conversation.webPath || selected.owner.data.webPath,
				idempotencyKey: request.idempotencyKey,
				conversation: selected.conversation.uuid,
				branch: selected.branch,
			},
		};
	} catch (error) {
		if (!(error instanceof CliError) || error.status >= 500 || !error.status)
			throw new CliError(
				error instanceof CliError && error.status ? error.status : 503,
				`Outcome uncertain. Inspect history before retrying identical input with --request-id ${request.idempotencyKey}.`,
			);
		throw error;
	}
};
