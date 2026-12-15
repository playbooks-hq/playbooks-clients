import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

import { CliError } from 'src/services/cli-client';
import { authenticated, projectContext, workspaceReferenceContext } from 'src/services/command-context';
import { submit, target } from 'src/services/operator-request';
import { streamRun } from 'src/services/run-stream';
import { confirm } from 'src/utils/cli-confirm';
import { identifier, integerOption, textOption } from 'src/utils/cli-input';
import { output, reportError } from 'src/utils/cli-output';
import { outputMessages } from 'src/utils/message-output';
import { openResource } from 'src/utils/open-resource';
import { sdkEnvelope } from 'src/utils/sdk-output';
import { terminalText } from 'src/utils/terminal-text';

const prompt = async (label: string) => {
	const input = createInterface({ input: process.stdin, output: process.stdout });
	try {
		return await input.question(label);
	} finally {
		input.close();
	}
};

const choose = async (label: string, resources: any[], key = 'uuid') => {
	if (!resources.length)
		throw new CliError(404, `No available ${label}. Check access or supply an explicit identifier.`);
	for (const [index, resource] of resources.entries())
		console.log(terminalText(`${index + 1}. ${resource.name || resource.title || label}  (${resource[key]})`));
	const selected = integerOption(await prompt(`Choose ${label} by number > `), 'selection', 1, resources.length);
	return identifier(resources[selected - 1][key]);
};

const selectTarget = async (options: any, resume: boolean) => {
	if (options.chat !== undefined && options.project !== undefined)
		throw new CliError(422, 'Select either a Chat or a Project.');
	if (options.workspace === undefined) {
		const { client, store } = await authenticated(options);
		options.workspace =
			(await store.read()).workspace || (await choose('Workspace', (await client.workspaces.list()).data));
	}
	if (options.chat === undefined && options.project === undefined) {
		const { workspaceReference, client, workspaceUuid } = await workspaceReferenceContext(options);
		const kind = await prompt(`Workspace ${workspaceUuid} • chat, project${resume ? '' : ' or new chat'} > `);
		if (kind === 'chat') options.chat = await choose('Chat', (await workspaceReference.chats.list()).data);
		else if (kind === 'project') {
			const workspace = await client.workspaces.get(workspaceUuid);
			options.project = await choose('Project', (await workspace.projects.list()).data);
		} else if (
			!resume &&
			kind === 'new chat' &&
			!options.conversation &&
			!options.branch &&
			options['max-credits'] === undefined
		) {
			const name = textOption(await prompt('New Chat name > '), 'name');
			await confirm(
				options,
				terminalText(`Create Chat "${name}" in Workspace ${workspaceUuid} with its default visibility?`),
			);
			const chat = await workspaceReference.chats.create({ name, idempotencyKey: randomUUID() });
			options.chat = identifier(chat.uuid);
		} else throw new CliError(422, 'Select one Chat or Project.');
	}
	if (options.project !== undefined && options.conversation === undefined) {
		const { projectResource } = await projectContext(options);
		const conversations: { uuid: string; title?: unknown }[] = (await projectResource.conversations.list()).data.map(
			c => ({ uuid: c.uuid, title: c.toJSON().title }),
		);
		if (!resume) conversations.unshift({ uuid: 'new', title: 'Start a new conversation' });
		const selection = await choose('conversation', conversations);
		if (resume || selection !== 'new') {
			options.conversation = selection;
			return;
		}
		const branchId = integerOption(
			options.branch ?? (await choose('branch', (await projectResource.branches.list()).data, 'id')),
			'branch',
			1,
		);
		await confirm(
			options,
			`Start a conversation in ${options.workspace} / ${projectResource.uuid} on branch ${branchId}?`,
		);
		options.conversation = (await projectResource.conversations.create({ branchId })).uuid;
		options.branch = branchId;
	}
};

export const ask = (text: string, options: any) => submit(options, text);

export const terminal = async (options: any, resume: boolean) => {
	if (!process.stdin.isTTY || !process.stdout.isTTY || options.json || options.select !== undefined)
		throw new CliError(422, 'An interactive terminal is required. Use ask or the resource commands for automation.');
	await selectTarget(options, resume);
	const selected = await target(options);
	options.conversation = selected.conversation.uuid;
	options.branch = selected.branch;
	const { runs, messages, owner, conversation, branch } = selected;
	const scope = { conversationId: conversation.uuid, ...(branch && { branchId: branch }) };
	const header = () =>
		console.log(
			terminalText(
				`\n${options.workspace} / ${owner.data.name || owner.data.uuid} (${owner.data.uuid}) / ${conversation.uuid}${branch ? ' • branch ' + branch : ''}\n${options.mode || 'plan'} • model ${options.model || 'default'} • ${options['max-credits'] === undefined ? 'Workspace limits apply' : options['max-credits'] + ' credits per request'}\n`,
			),
		);
	const history = async () => {
		const page = await messages.list({ pageSize: 10 });
		outputMessages(page, options);
		for (const message of page.data) {
			if (Array.isArray(message.approvals) && message.approvals.some(item => item.status === 'pending'))
				console.log(terminalText(`Review pending for message ${message.id}. Use /open ${message.id}.`));
		}
	};
	const recent = async () => (await runs.list({ ...scope, pageSize: 10 })).data;
	const status = async (current = conversation) => {
		if (current.needsAttention || current.status === 'needs_action')
			console.log('A decision is pending. Use /open to review it in the Studio.');
		const items = await recent();
		for (const run of items) console.log(terminalText(`Run ${run.id} • ${run.status}`));
		if (!items.length) console.log('No runs in this conversation.');
	};
	const inspect = `playbooks resume --workspace ${options.workspace} ${options.project ? '--project ' + options.project + ' --branch ' + branch : '--chat ' + options.chat} --conversation ${conversation.uuid}`;
	header();
	await history();
	await status(conversation);
	console.log(
		terminalText(
			`Resume with ${inspect}\nMessages request cloud work and may consume credits. /help shows controls. /exit disconnects.`,
		),
	);
	while (true) {
		const line = await prompt('playbooks > ');
		if (!line.trim()) continue;
		const [command, arg] = line.trim().split(/\s+/);
		if (command === '/exit' || command === '/quit') return;
		try {
			if (command === '/help')
				console.log(
					'/history  /status  /follow ID  /stop ID  /open [message ID]  /plan  /execute  /model ID|default  /queue TEXT  /steer TEXT  /multi (/send or /cancel)  /exit' +
						(branch ? '' : '  /files'),
				);
			else if (command === '/history') await history();
			else if (command === '/status') {
				header();
				await status((await target(options)).conversation);
			} else if (command === '/open') {
				const params: Record<string, string> = { workspace: options.workspace };
				if (branch) params.branch = String(branch);
				if (arg) {
					const id = integerOption(arg, 'message', 1);
					await messages.get(id);
					params.message = String(id);
				}
				await openResource(conversation, params);
			} else if (command === '/files' && options.chat) {
				const { workspaceReference } = await workspaceReferenceContext(options);
				const tree = await workspaceReference.chats.fileSystem(options.chat).list();
				console.log(terminalText(`Revision ${tree.revision}${tree.readOnly ? ' • read only' : ''}`));
				for (const file of tree.files) console.log(terminalText(`${file.path}  ${file.size ?? 0} bytes`));
			} else if (command === '/plan' || command === '/execute') {
				options.mode = command.slice(1);
				header();
			} else if (command === '/model') {
				options.model = arg === 'default' ? undefined : integerOption(arg, 'model', 1);
				header();
			} else if (command === '/follow' || command === '/stop') {
				const id = integerOption(arg, 'run', 1);
				if (!(await recent()).some(item => String(item.id) === String(id)))
					throw new CliError(404, 'Choose a recent run listed by /status.');
				if (command === '/follow') await streamRun(runs, id, options, inspect);
				else {
					await confirm(options, `Request cancellation of run ${id}?`);
					output(sdkEnvelope(await runs.cancel(id)), options);
				}
			} else {
				const delivery = ['/queue', '/steer'].includes(command) ? command.slice(1) : undefined;
				if (!delivery && command.startsWith('/') && command !== '/multi')
					throw new CliError(422, 'Unknown control. Use /help.');
				let text = delivery ? line.trim().slice(command.length).trim() : line;
				if (command === '/multi') {
					const lines: string[] = [];
					for (;;) {
						const next = await prompt('… ');
						if (next === '/send') break;
						if (next === '/cancel') {
							lines.length = 0;
							break;
						}
						lines.push(next);
					}
					text = lines.join('\n');
					if (!text.trim()) continue;
				}
				const { data } = await submit({ ...options, delivery }, text);
				const message = data.message;
				console.log(
					terminalText(`Message ${message.id} • ${message.status || 'submitted'} • request ${data.idempotencyKey}`),
				);
				const run =
					message.latestRun ||
					(await runs.list({ ...scope, messageId: integerOption(message.id, 'message', 1) })).data[0];
				if (run?.id) {
					console.log(terminalText(`Following run ${run.id}. Disconnecting leaves it running.`));
					await streamRun(runs, integerOption(run.id, 'run', 1), options, inspect);
					if (process.exitCode !== 130) await history();
				} else console.log('Use /status to check for admitted work and /open for pending decisions.');
			}
			if (process.exitCode === 130) return;
		} catch (error) {
			reportError(error, options);
			if (process.exitCode === 130 || [401, 403].includes(error.status)) return;
			process.exitCode = 0;
		}
	}
};
