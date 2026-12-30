# Workspace access and sharing

Start with the [client quick starts](../README.md#choose-a-client). Use the Workspace that owns a resource, even if someone shared it with you. A direct grant gives you access to the selected work without making you a member of its Workspace.

## Find shared work

```sh
playbooks shared resources --type all --limit 20 --json
playbooks resource members --workspace W --kind projects --resource P --json
playbooks resource invitations --workspace W --kind projects --resource P --json
```

Use the Workspace and Project UUIDs returned by the first command for `W` and `P`. Use `--kind chats` and a Chat UUID for a Chat. Search with `--q`, filter with `--workspace-uuid` and page with `--cursor`. In MCP, use `playbooks_shared_resources` to discover grants. Enable `workspace` for access management.

| Task | TypeScript | Python |
| --- | --- | --- |
| List external grants | `client.session.sharedResources({ type: 'all', limit: 20 })` | `client.session.shared_resources(type="all", limit=20)` |
| Select a Project | `client.resourceSharing(workspaceId, 'projects', projectId)` | `client.resource_sharing(workspace_id, "projects", project_id)` |
| Select a Chat | `client.resourceSharing(workspaceId, 'chats', chatId)` | `client.resource_sharing(workspace_id, "chats", chat_id)` |

Use `members()` and `invitations.list()` before changing access. Roles are Viewer, Editor and Admin. Private resources require explicit grants. Check the [Artifact audience](content.md#edit-an-existing-artifact) independently.

### Change access

- For Chat grants, use User UUIDs. Revoking `self` removes your own direct grant.
- For Project grants, use the numeric User ID to grant access. Update or revoke with the returned collaborator ID.
- Invite by email and role. Resend or revoke an invitation using its ID. To change visibility, supply the exact revision with `visibility`.
- CLI access changes require `--yes`. MCP uses `confirm: true`. SDK methods act immediately. Check the result before making another change.

For Workspace membership changes, review `workspace.members.governance(memberId)` first. Check capabilities, blockers and the current revision for each action. Reassignment requires the recipient and removal requires the typed name. Inspect retention settings before restoring retained content.

## Manage shared messaging destinations

Connect Slack, Microsoft Teams, or Discord and link your provider identity in Studio. With Workspace Connection management access, you can then list eligible destinations and manage their bindings to authorized Chats and Projects. Use a Workspace-wide developer key with `plugins.read` for account discovery and `plugins.manage` for destinations and bindings.

```sh
playbooks workspace connections --workspace "$WORKSPACE_ID" --service-target operator.channels
playbooks workspace connection destinations --workspace "$WORKSPACE_ID" --provider slack --account "$ACCOUNT_ID"
playbooks workspace connection conversation-bindings --workspace "$WORKSPACE_ID" --provider slack --account "$ACCOUNT_ID"
```

Choose the account ID from the first command. Without a filter, the list shows integrations. Use `--purpose service_provider` for all service accounts or `--purpose all` for both kinds. In TypeScript, call `workspace.connections.list({ serviceTarget: "operator.channels" })`. In Python, use `workspace.connections.list(service_target="operator.channels")`.

The TypeScript SDK exposes these operations through `workspace.connections.shared("slack", accountId)`. The Python SDK exposes the same account through `workspace.connections.shared("slack", account_id)` in both clients. The MCP Workspace tools use the same CLI operations.

To move or disconnect a binding, inspect its current ID and revision first. If a change fails with a revision conflict or the response is lost, read the current bindings before resubmitting.

For a known Workspace UUID, use `client.workspaces.reference(uuid)` in either SDK to avoid fetching Workspace metadata. The CLI also uses this approach for Commands, Connections, Chat schedules, domains and Sites. Each operation still requires its own permissions.

## Review a Plugin package

Use `workspace.pluginPackages` in TypeScript or `workspace.plugin_packages` in synchronous and asynchronous Python. Both expose `sources`, `list`, `preview`, `submit`, `manage`, `execute` and `receipts`. In the CLI, start with `playbooks workspace plugin-packages sources --workspace W --key KEY`.

Review the proposal preview and submit its exact digest. When installing, include the previous release UUID or `null` for a first install.

Set up and manage named connections in Studio. Every Official HTTP package operation and every authenticated Community HTTP package operation needs a named connection. Select it from the installed package's `connections` list and send its `connectionId` and `revision` together with the package's `uuid` and `digest`. Use the same fields in TypeScript, Python, and the CLI's `--data` JSON. A Community package with reviewed authentication set to `none` can omit both connection fields.

Call `execute` without confirmation to preview a write. Confirm only the reviewed request, keeping its request ID, inputs, and both pins. If the connection changed, select its current revision and review a fresh preview. If the outcome is uncertain, inspect receipts before retrying.

## Check the Inbox

```sh
playbooks workspace inbox --workspace W --view attention --page 0 --page-size 20
playbooks workspace inbox count --workspace W
```

```ts
const inbox = await workspace.inbox.list({ view: 'attention', page: 0, pageSize: 20 });
const counts = await workspace.inbox.count();
```

```python
page = workspace.inbox.list(view="attention", page=0, page_size=20)
counts = workspace.inbox.count()
```

Filter by view (`attention`, `mentions` or `all`), scope, type or search text. A conversation UUID bypasses the other filters. Page metadata includes counts and available scopes. The count method returns Workspace totals for the current user.

Listing keeps read state intact. To mark a conversation read, supply the last reviewed `throughMessageId` and, for Projects, the matching `branchId`. Use `workspace.inbox.markRead`, Python's `mark_read`, `workspace inbox read` or `playbooks_workspace_inbox_read`. This acknowledges the receipt without approving or executing work.

**Mark all read affects every accessible conversation in the Workspace**, even when filters hide some of them.

### Chat history and Plans

Enable the `workspace` MCP toolset for Inbox and Chat read receipts. Chat read receipts are separate. Load `conversation.messages.list()`, review the messages, then pass `meta.readObservedAt` as `observedAt` and the last reviewed ID as `throughMessageId` to `conversation.markRead`. Use zero for empty history. Python calls `mark_read(through_message_id=message_id, observed_at=observed_at)`.

In the CLI use `workspace messages --chat C --conversation V --json` followed by `workspace chat conversation read --chat C --conversation V --observed-at TIMESTAMP --through-message-id MESSAGE_ID` in the selected Workspace. MCP uses `playbooks_workspace_messages` and `playbooks_workspace_chat_conversation_read` with explicit targets.

On a loaded Chat or Project conversation, `conversation.plans.current()` returns the current Plan or null. Use `get` for a revision, `source` for a message part, `create` with title and Markdown content or `revise` with the current revision and content.

## Find a template

```sh
playbooks templates --kind artifact --view discover --query workshop --json
playbooks template --template TEMPLATE_UUID --json
```

Use `client.templates.list` with `kind` set to `all` to include Artifact, Site and Workspace templates. Public discovery is anonymous. The Following view needs a key and a Workspace. Use Playbooks to review or publish a source version and remix a listing in Explore. Workspace templates create a private Workspace with eligible Artifacts, Site editing copies and settings.

For a previously adopted Chat, inspect `workspace chat template setup --chat C`. Use `workspace chat template item` to review each immutable File, Design or Skill. In the SDKs, use `templateSetup` and `templateSetupItem` or Python's `template_setup` and `template_setup_item` on `workspace.chats`.

Import only reviewed package keys. Send `category`, `keys`, `acknowledgment: true` and a stable `idempotencyKey`. Use the same key after an uncertain response. Import installs resources in the Workspace. Chat assignment and Plugin and MCP setup are separate steps.

For owned listings, use `workspace.templates` or the `templates` MCP group. The CLI calls the unarchive action `workspace template restore`. Inspect listing versions and permissions before changing availability.

## Query results and handle errors

```ts
const { data: projects, meta } = await workspace.projects.list({
  query: 'portal',
  page: 0,
  pageSize: 20,
  sortProp: 'name',
  sortValue: 'asc',
});

for (const project of projects) console.log(project.uuid, project.name);
```

Numbered pages start at zero and generally default to 20 records, with sizes from 1 to 100. For messages, logs and search results, pass `meta.nextCursor` unchanged while `meta.hasMore` is true. Use `--include` for supported relations and `--select` to narrow CLI output.

```ts
import { PlaybooksError } from '@playbooks/sdk';

try {
  await workspace.projects.get('PROJECT_UUID');
} catch (error) {
  if (error instanceof PlaybooksError) {
    console.error(error.status, error.title, error.message);
  } else {
    throw error;
  }
}
```

The SDKs retain error status, title, message, source and debug details. Keep sensitive details out of logs. Transient read failures may retry twice. Inspect current state before repeating a write or any read with side effects.

Use named methods when available. For lower-level access, TypeScript accepts `client.request(path, { workspace, method, data, params, binary, raw })` and Python accepts `client.request(path, workspace=uuid, method="GET", params=params)`. Keep API field names in raw parameters. The response preserves the API envelope. See the [API reference](https://www.playbooks.ai/reference).
