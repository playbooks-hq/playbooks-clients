import { workspaceReferenceContext } from 'src/services/command-context';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, input } from 'src/utils/cli-input';
import { sdkEnvelope, sdkList } from 'src/utils/sdk-output';

export const listChatSchedules = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	const filter =
		options.conversation === undefined
			? {}
			: {
					originConversationId: identifier(options.conversation, '--conversation'),
					conversationOnly: true,
				};
	return sdkList(await workspaceReference.chatSchedules.list(filter));
};
export const getChatSchedule = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	return sdkEnvelope(await workspaceReference.chatSchedules.get(identifier(options.schedule)));
};
export const previewChatSchedule = async (options: any) => {
	const { workspaceReference } = await workspaceReferenceContext(options);
	const data = await input(options, [
		'frequency',
		'intervalMinutes',
		'dailyWindow',
		'weekday',
		'monthDay',
		'time',
		'timezone',
	]);
	return sdkEnvelope(await workspaceReference.chatSchedules.preview(data));
};
export const createChatSchedule = async (options: any) => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const data = await input(options, [
		'originConversationId',
		'originMessageId',
		'targetConversationUuid',
		'dailyWindow',
		'emailCondition',
		'idempotencyKey',
		'name',
		'instructions',
		'references',
		'attachments',
		'enabled',
		'frequency',
		'intervalMinutes',
		'weekday',
		'monthDay',
		'time',
		'timezone',
	]);
	if (data.originConversationId)
		data.originConversationId = identifier(data.originConversationId, 'originConversationId');
	if (data.enabled) await confirm(options, `Enable Chat schedule execution and usage in Workspace ${workspaceUuid}?`);
	return sdkEnvelope(await workspaceReference.chatSchedules.create(data));
};
export const updateChatSchedule = async (options: any) => {
	const { workspaceReference, workspaceUuid } = await workspaceReferenceContext(options);
	const schedule = identifier(options.schedule);
	const data = await input(options, ['action', 'expectedRevision', 'changes', 'idempotencyKey']);
	if (
		['run', 'resume', 'delete'].includes(data.action) ||
		data.changes?.enabled ||
		data.changes?.targetConversationUuid !== undefined
	)
		await confirm(
			options,
			`Apply ${data.action} to Chat schedule ${schedule} in Workspace ${workspaceUuid}, including its execution effects and usage?`,
		);
	return sdkEnvelope(await workspaceReference.chatSchedules.update(schedule, data));
};
