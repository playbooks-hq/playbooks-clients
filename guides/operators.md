# Ask an Operator and follow the result

Use a [direct edit](content.md) when you already know the change. Send an Operator request when you want Playbooks to investigate or do work for you. Messages can consume credits, including in Plan mode.

## Send a Project request

Use the [TypeScript](../packages/sdk/README.md) or [Python](../packages/sdk-python/README.md) quick start to open an existing Project. Project messages run in the Sandbox. Choose a conversation and verify its numeric branch ID. Replace `123` below with that ID. For a Chat, send through `workspace.chats.conversation(chatId)` directly.

```ts
const conversation = await project.conversations.get('CONVERSATION_UUID');
const branch = await conversation.branches.get(123);
const requestKey = crypto.randomUUID();
const message = await branch.messages.create({
  text: 'Check registration dates against the workshop schedule.',
  mode: 'plan',
  idempotencyKey: requestKey,
});
console.log(message.id, message.status, message.latestRun?.id);
```

```python
from uuid import uuid4

conversation = project.conversations.get("CONVERSATION_UUID")
branch = conversation.branches.get(123)
request_key = str(uuid4())
message = branch.messages.create({
    "text": "Check registration dates against the workshop schedule.",
    "mode": "plan",
    "idempotencyKey": request_key,
})
print(message.id, message.to_dict().get("status"))
```

Keep the key with the request. If the connection fails, inspect history before retrying with the same key and identical input. A message may queue, request clarification or return a comment without a run.

### CLI and MCP

The [CLI](../packages/cli/README.md#ask-once-from-a-script) supports interactive sessions and one-shot `ask`. For structured input, use `project message create` or `workspace message create` with `--conversation` and `--data -`. A Project uses the latest branch unless you pass `--branch`. Pin the branch on retries. Use `project conversations` and `project branches` to find the IDs.

Use `mode`, `modelId`, `deliveryMode` (`queue` or `steer`), `replyToMessageId` and `idempotencyKey` as needed. A Project also accepts `maxCredits`. Only pending queued messages can be edited. Deleting one cancels the queued work and retains history. Use run controls to stop active work.

For MCP, authorize `playbooks_project_message_create` with the exact destination and a fresh key. Pass `confirm` alongside `data`.

```json
{
  "workspace": "WORKSPACE_UUID",
  "project": "PROJECT_UUID",
  "conversation": "CONVERSATION_UUID",
  "data": { "text": "Check registration dates against the workshop schedule.", "mode": "plan", "idempotencyKey": "UNIQUE_REQUEST_KEY" },
  "confirm": true
}
```

## Follow one attempt

List runs for the accepted message. Select the attempt you intend to observe. Replace `789` with its returned numeric ID.

```ts
if (typeof message.id !== 'number') throw new Error('Inspect the message receipt.');
const runs = await project.runs.list({ messageId: message.id });
for (const attempt of runs.data) console.log(attempt.id, attempt.status);
```

```ts
const controller = new AbortController();
for await (const event of project.runs.stream(789, { signal: controller.signal })) {
  console.log(event.event, event.data);
}
```

Use a Python context manager to close the stream. With the async client, use `async with` and `async for`.

```python
with project.runs.stream(789, timeout=90) as events:
    for event in events:
        print(event["event"], event["data"])
```

```sh
playbooks project runs --workspace W --project P --message MESSAGE_ID
playbooks project run --workspace W --project P --run RUN_ID
playbooks project run stream --workspace W --project P --run RUN_ID --json
```

CLI streams emit one JSON record per line and a `run-status` event when the server reports a finish. The default limit is 1,800 seconds. Use `--timeout` to change it. Streams do not automatically reconnect. In MCP, inspect `playbooks_project_runs` and `playbooks_project_run` explicitly. MCP has no streaming or automatic polling.

**Verify the final state.** Waiting for approval, losing the connection and closing a stream all leave the outcome open. Inspect the selected attempt for completion, cancellation or failure.

- Read `runs.control(id)` before requesting `runs.cancel(id)` or `runs.replace(id, data)`. Verify cancellation. Replacement preserves history and prior side effects. Give it a new idempotency key.
- Use `messages.respond` with current response `parts` and an idempotency key for structured decisions. Use authorized `mediaId` values for attachments.
- Use `conversations.create({ branchId })` for a new Project conversation. A fork takes a `submissionKey` and can include `throughMessageId` and `branchId`. Forking summarizes context without starting a run.

## Reuse a saved Command

A Workspace Command stores instructions you can send to a Chat. Load the current revision. The key needs `chats.resources` for Commands and `chats.run` to submit one.

```ts
const command = await workspace.commands.get('COMMAND_UUID');
const commandChat = await workspace.chats.conversation('CHAT_UUID');
const commandMessage = await commandChat.messages.create({
  command: { uuid: command.uuid, revision: command.revision },
  text: 'Focus on customer questions from this week.',
  idempotencyKey: crypto.randomUUID(),
});
```

```python
from uuid import uuid4

command = workspace.commands.get("COMMAND_UUID")
conversation = workspace.chats.conversation("CHAT_UUID")
message = conversation.messages.create({
    "command": {"uuid": command.uuid, "revision": command.revision},
    "text": "Focus on customer questions from this week.",
    "idempotencyKey": str(uuid4()),
})
```

Inspect `metadata.operatorCommand` for the recorded identity. List active Commands with `workspace.commands.list()`. Creation takes `name`, `slug`, `description` and `instructions`. Use the current revision to update, duplicate, archive, restore or delete. Only archived Commands can be deleted.

## Schedule a Chat message

Each occurrence starts a fresh conversation by default. Set `targetConversationUuid` to continue a specific conversation. Omit the field on update to keep the existing destination, or send `null` to return to fresh conversations. Save the complete instruction, references and attachments. An optional `originConversationId` records provenance. Preview the timing with `workspace.chatSchedules.preview` or `workspace.chat_schedules.preview`. Use elapsed minutes for an interval or a local time and IANA time zone for a calendar schedule.

To limit an interval to part of each day, supply a `dailyWindow` such as `{"start":"09:00","end":"17:00","timezone":"Europe/Paris","minutes":60}` with `intervalMinutes` set to 60. In a Chat update, put changed fields inside `changes`. Confirm email delivery in Studio. An API key can turn it off with `emailCondition: "off"`.

Project schedules use the Project model. A destination must be active on the selected branch. For Project updates, send `revision` and the changed fields together at the top level. A Project daily window requires a daily recurrence with matching start time and time zone. Project Tests accept `modelId` and always start fresh.

Creation and run-now for Chat schedules need stable `idempotencyKey` values. Updates need an `action` and `expectedRevision`. In MCP, enable `workspace` for `playbooks_workspace_chat-schedules` and the individual schedule tools. Check occurrence history for the conversation, model and outcome.

## Managed Agents

Managed Agents serve users of your application. Author a draft in `project.agents` and inspect the released definition in `site.agents`. Builder conversations belong to the signed-in builder and environment.

| Client | Open a Project Agent's builder conversations |
| --- | --- |
| TypeScript | `project.agents.conversations(agentId)` |
| Python | `project.agent_conversations(agent_id)` |
| CLI | `playbooks project agent conversation list --workspace W --project P --agent A` |
| MCP | `playbooks_project_agent_conversation_list` with `workspace`, `project` and `agent` |

For MCP, enable `project` or `sites` for the selected owner. Use the corresponding Site operation for a released Agent. Inspect `project agent-access` or `site agent-access` before changing runtime access.

### Authorize an order lookup

In backend code, authenticate the application user and derive a stable opaque subject from their verified identity. Use the runtime URL and credential issued for the current Project or Site.

```ts
import { managedAgentRuntime } from '@playbooks/sdk';

async function checkOrder(input: {
  subject: string;
  agentId: string;
  conversationRequestId: string;
  messageRequestId: string;
  verifiedOrder: { id: string; customerId: string };
}) {
  const conversations = managedAgentRuntime({
    baseUrl: process.env.PLAYBOOKS_AGENTS_URL!,
    apiKey: process.env.PLAYBOOKS_AGENTS_KEY!,
    subject: input.subject,
  }, input.agentId);
  const conversation = await conversations.create({ idempotencyKey: input.conversationRequestId });
  const accepted = await conversations.send(conversation.uuid, {
    text: 'Check my order status.',
    idempotencyKey: input.messageRequestId,
    operationGrant: {
      capability: 'commerce-bigcommerce-orders',
      operation: 'get_order',
      args: { orderId: input.verifiedOrder.id, customerId: input.verifiedOrder.customerId },
    },
  });
  return conversations.execution(accepted.execution.id);
}
```

Verify the order belongs to the signed-in customer before constructing the grant. Set up a dedicated BigCommerce store-level API account with Orders read-only access in each environment where the Agent should use it. Use a sandbox store for Project testing and assign the intended store connection in Site settings. Pass credentials only through the platform's connection settings. The runtime checks the exact approved arguments and returns order status fields. A request without a grant has no application operation authority.

Keep runtime keys in backend code. Reuse the same idempotency key only for the same request and subject. Read execution state, usage, and saved messages after acceptance. Use the scoped `control`, `retry`, `continueQueue`, or `cancel` operations when the run state allows it. Stream authorized events with `stream` or read conversation-owned bytes with `attachment`.

### Python runtime

In application backend code, construct `PlaybooksSDK` with `PLAYBOOKS_AGENTS_URL` and `PLAYBOOKS_AGENTS_KEY`. Use `client.managed_agent_runtime(agent_id, subject=authenticated_user.subject)` after verifying the application's user session. Derive the opaque subject from verified backend identity and keep the runtime key server-side.

Call `create(idempotency_key=...)`, then `send(conversation_id, text, idempotency_key=..., operation_grant=...)`. Before granting a connection operation, verify the application user has access to the exact domain record. A BigCommerce order status grant uses capability `commerce-bigcommerce-orders`, operation `get_order`, and exact arguments `orderId` and `customerId` from the verified order. The environment must have its intended read-only account configured.

Read `execution(execution_id)` and `messages(conversation_id)` to verify completion and usage. Use `stream` for live events and `attachment` for authorized conversation bytes. Use `control`, `retry`, `continue_queue`, and `cancel` according to the run state. All I/O methods have async equivalents.

### Site settings

Read a released Agent with `site agent settings --site SITE_UUID --agent AGENT_UUID`. Use the returned `settingsRevision` as `expectedRevision` in `site agent settings update --yes --data ...`. Supply `enabled` to disable or restore the Agent and `bindings` to set the exact Site connection overrides. An empty array restores inherited connections. The released Agent’s definition revision is separate from these settings.

Use `site agent mcp-bindings --preparation draft --site SITE_UUID --agent AGENT_UUID` before the first release or when preparing an updated source revision. Save with `preparation: "draft"`, the returned `settingsRevision` and `sourceRevision` as `expectedRevision` and `expectedSourceRevision`, and the selected `mcpBindings`. For an active release, omit `preparation`.
