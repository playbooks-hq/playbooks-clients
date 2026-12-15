# Playbooks SDK

Use `@playbooks/sdk` from a Node.js backend or automation script to work with Playbooks resources. The SDK covers the platform operations exposed by the CLI: discovery, Workspaces, Projects, configuration, Operators, files, source, publication, and administration. Server remains authoritative for permissions, billing, and execution.

Requires Node.js 22.12 or newer. ESM, CommonJS, and TypeScript declarations are included. The [Python SDK](../sdk-python/README.md) is a separate package in this repository. Browser managed-service clients are not included.

## Install and connect

For published releases:

```sh
npm install @playbooks/sdk
```

```ts
import { PlaybooksSDK } from '@playbooks/sdk';

const client = new PlaybooksSDK({
  apiKey: process.env.PLAYBOOKS_API_KEY,
});

const user = await client.session.get();
const { data: workspaces } = await client.workspaces.list();
const workspace = await client.workspaces.get('WORKSPACE_UUID');
```

Public discovery methods do not send credentials, even when the client has an API key. Supply a developer API key explicitly for private resources. The SDK never reads environment variables, saved CLI credentials, or an active Workspace; the example reads the environment in your application. Keep platform credentials on your backend. Application keys do not replace developer credentials.

An optional `baseUrl` selects another API endpoint; the default is `https://api.playbooks.ai`. Remote endpoints require HTTPS. Each Workspace object retains its own scope, so concurrent operations against different Workspaces do not change shared client state.

## Read and update resources

```ts
await workspace.update({ name: 'Acme Operations' });
console.log(workspace.name);

const project = await workspace.projects.create({
  name: 'Customer Portal',
  description: 'Customer support and account management',
});

await project.update({ name: 'Acme Customer Portal' });

// Collection updates do not require fetching the resource first.
await client.workspaces.update('WORKSPACE_UUID', { name: 'Acme' });
await workspace.projects.update('PROJECT_UUID', { name: 'Portal' });

const snapshot = project.toJSON();
```

`get()` returns a resource directly. `update()` sends an immediate request, refreshes the same object's fields from the response, and returns that object. Failed updates leave its snapshot unchanged. Fields are read-only; assigning a property is not a persistence operation. There is no `save()` or dirty tracking.

`toJSON()` and `JSON.stringify(resource)` serialize API data only, including extra Server fields, and exclude client credentials and transport internals. Mutating a returned snapshot does not change the resource. Returned operation receipts remain receipts: accepting work does not mean execution has finished.

## Managed Agents

Author the draft through `project.agents` and inspect the version selected by the current release through `site.agents`. Authorized builders can use `project.agents.conversations(agentId)` and `site.agents.conversations(agentId)`. Builder conversation history belongs to the person and environment.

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

## Project Test execution

Select a Test environment using its parent Project UUID and Test environment UUID:

```ts
const test = await workspace.projects.get('PARENT_UUID', { testId: 'TEST_ENVIRONMENT_UUID' });
const preferences = await test.settings.get();
const testRuns = await test.runs.list();
const control = await test.runs.control(123);
const usage = await test.usage.get();
```

These objects keep the child execution path for subsequent requests. Unsupported capabilities fail; they never fall back to the parent. General settings updates require the child's current `resourceRevision` as `revision`. Preference updates use the revision returned by `settings.get()`. Parent and Workspace policy and budget ceilings remain authoritative. `sandbox.get()` returns health for Tests; application Projects retain Sandbox configuration reads.

For an application Project, `sandbox.configure({ expectedVersionId, resources: { cpu, memoryGiB, storageGiB } }, { idempotencyKey })` requests numeric compute resources. The Server validates each field and reports its limits when a value is unsupported. Save resources separately from services and network; reuse the same idempotency key after an uncertain resize response. The platform applies the resources and manages Sandbox lifecycle automatically. Service changes retain `expectedVersionId`; credentials use their private flow.

`conversations.create({ branchId })` and `conversations.fork(conversationUuid, { submissionKey, throughMessageId, branchId })` stay in the selected environment. Forking summarizes context and starts no run. `runs.cancel(runId)` requests a stop; inspect its status for acknowledgement. `runs.replace(runId, { text, idempotencyKey })` uses server eligibility checks, retains history, and does not undo prior working-copy changes or external effects. `messages.respond(messageId, { idempotencyKey, parts })` sends the current structured prompt response parts to the dedicated response endpoint. Attachments use authorized `mediaId` references.

Manage Tests from their parent:

```ts
const parent = await workspace.projects.get('PARENT_UUID');
const inventory = await parent.tests.list(); // Object containing environments and operation history, not a paginated array.
const environment = await parent.tests.get('TEST_ENVIRONMENT_UUID');
const operation = await parent.tests.operation('TEST_ENVIRONMENT_UUID', 'OPERATION_UUID');
```

`tests.create({ requestKey, name, instructions })` prepares an isolated environment and may incur usage. `tests.action(testId, action, input)` supports test/data requests, sleep, refresh, reset-workspace, reset, delete, stop, and preview-start/stop/restart. Preserve request keys on retries. Stop and preview restart require an explicit operation UUID; destructive changes require the current environment revision and explicit confirmation. Read capabilities and unavailable reasons before mutation. Use child `update()` and `settings.update()` for profile/preferences rather than legacy environment configuration actions. Admission closure, maintenance and policy failures remain server errors; clients do not bypass them or retry mutations automatically.

## Lists and pagination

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

SDK pages start at **0**, matching the Server, CLI, and MCP. Resource lists default to 20 records and accept page sizes from 1–100. No pages are fetched automatically. Follow `meta.hasMore`; numbered pages return `meta.pagination: "page"`. Messages, logs, and dedicated search use `cursor`/`pageSize` and return `meta.pagination: "cursor"`; pass `meta.nextCursor` unchanged. Additional Server metadata is preserved.

Chat schedules use `workspace.chatSchedules.list/get/preview/create/update`. Creation requires a stable `idempotencyKey`, a self-contained instruction, and timing; `originConversationId` is optional provenance. Use frequency "interval" with a whole number of elapsed minutes in intervalMinutes, or supply a local time and IANA timezone for a calendar recurrence. Explicit references and attachments travel with the saved instruction. Each occurrence starts a fresh Chat conversation under current authority. Mutations require `expectedRevision`; `action: "run"` also requires a stable `idempotencyKey`. Reuse that key after an uncertain response. Inspect occurrence history for its exact conversation, completion, and actual model.

## Workspace Commands

Use `workspace.commands` to list, read, create, update, duplicate, archive, restore, and delete saved Commands. The list defaults to active Commands. Pass `{ archived: true }` to list archived Commands, or `{ query: 'customer' }` to filter by search text. Creation takes `name`, `slug`, `description`, and `instructions`, plus optional configuration. Update and duplicate take the current `revision` in the input object. Archive, restore, and delete take `(commandId, revision)`. Only archived Commands can be deleted.

```ts
const command = await workspace.commands.get('COMMAND_UUID');
const commandChat = await workspace.chats.conversation('CHAT_UUID');
const commandMessage = await commandChat.messages.create({
  command: { uuid: command.uuid, revision: command.revision },
  text: 'Focus on customer questions from this week.',
  idempotencyKey: 'weekly-customer-questions-2026-12-14',
});
```

Message text is optional when submitting a Command. Use its current revision and inspect `commandMessage.metadata?.operatorCommand` for the recorded Command identity. API keys require `chats.resources` for Commands and additionally `chats.run` to submit one to a Chat.

## Chat working files

Use the tree revision returned by `list()`. A single batch updates selected files under the caller’s Chat permissions. Dry runs validate the batch on Server and leave the revision unchanged.

```ts
const files = workspace.chats.fileSystem('CHAT_UUID');
const { revision } = await files.list();
const label = await files.read('date.txt', { revision });
const receipt = await files.apply({
  revision,
  changes: [{ operation: 'write', path: label.path, content: 'September 18–20' }],
});
const savedFile = await files.read(label.path, { revision: receipt.revision });
```

Use `dryRun: true` for review. For binary content use `encoding: 'base64'`. Continue chunked reads with the same revision and `offset: nextOffset` until null. Reconcile conflicts and uncertain writes against the current file contents before retrying. See [available changes](../cli/README.md#chat-working-files).

## Chat and Project content

Load a Chat's conversation by Chat ID when you already know its Workspace. The SDK verifies the Chat and owning Workspace from the Chat response.

```ts
const scope = client.workspaces.reference('WORKSPACE_UUID');
const chat = await scope.chats.conversation('CHAT_UUID');
const history = await chat.messages.list();
const observedAt = history.meta?.readObservedAt;
if (typeof observedAt === 'string' && history.meta?.hasMore === false) {
  const throughMessageId = Math.max(0, ...history.data.map(message => Number(message.id)));
  await chat.markRead({ throughMessageId, observedAt });
}
const currentPlan = await chat.plans.current();
```

A Project conversation exposes the same Plan reads and edits through `project.conversations.get(conversationId)`. Use `current()` for the current Plan or `null`, `get(planId, revision?)` for a selected revision, and `source(messageId, partId)` for a Plan presented in a message. Use `create({ title, content })` or `revise(planId, { revision, content })` to make changes.

Use `scope.chats.sources(chatId)` or `project.sources` to work with Sources. Select an exact version using both `version` and `conversationId`. Source previews and downloads return bytes. To copy a Source, read `copyTarget(sourceId, selection)` and use the returned revision with your destination path in `copyToFileSystem(sourceId, { ...selection, revision, path })`. Project copies also require `expectedBranchId` from the target's `branchId`.

```ts
const sources = scope.chats.sources('CHAT_UUID');
const { data } = await sources.list();
const source = data[0];
if (source) {
  const selection = { version: source.versionId, conversationId: source.conversationId };
  const target = await sources.copyTarget(source.sourceId, selection);
  await sources.copyToFileSystem(source.sourceId, {
    ...selection,
    revision: target.revision,
    path: target.suggestedPath,
  });
}
```

`scope.chats.artifacts(chatId)` and `project.artifacts` expose `list`, `get`, `versions`, `open`, `preview`, `export`, and `download`. The reads for an individual Artifact accept an optional version, except `versions`, which takes pagination options. `open` returns isolated-preview details and a short-lived grant. `preview` returns JSON with HTML, version ID, and checksum. `export` and `download` return bytes.

For registration or preparation from saved files, pass a numeric `origin.conversationId` and the numeric `origin.chatId` or `origin.projectId`. `register` requires an exact editing source or source receipt. `prepare` takes a saved editing source revision, entry point, and dependency paths. Use `update(artifactId, { name, description, activityConversationId })` for metadata.

For a Doc, Sheet or Custom Artifact use `source` and `revise` on the existing Artifact. Keep one editable snapshot because SDK resource getters return copies. Check the audience before saving. Existing viewers can see the new checkpoint immediately.

A Custom source can contain `collection`, `view` or both. Keep both parts and any local assets when revising a checkpoint. Only Custom Artifacts qualify for Marketplace publication.

```ts
const artifacts = scope.chats.artifacts('CHAT_UUID');
const artifactId = 'ARTIFACT_UUID';
const review = (await artifacts.source(artifactId)).toJSON();
// After reviewing the audience, update the date in this single-tab Doc.
const { artifactKind, source: doc } = review.typedSource;
const first = Array.isArray(doc.blocks) ? doc.blocks[0] : undefined;
if (artifactKind !== 'docs' || first?.text !== 'October 10–11' || first.runs) {
  throw new Error('Review the current document before editing.');
}
first.text = 'October 16–17';
const request = {
  requestId: crypto.randomUUID(),
  expectedVersionId: review.versionId,
  expectedSourceRevision: review.sourceRevisionId,
  expectedAudienceRevision: review.audienceRevision,
  typedSource: review.typedSource,
};
const saved = await artifacts.revise(artifactId, request);
const latest = await artifacts.source(artifactId);
```

Compare the checkpoint and actual changes. An unchanged submission is rejected. On conflict reload and reconcile. Reuse the same request only to recover an identical submission. Typed `prepare` creates a new Artifact using conversation and owner UUIDs.

## Marketplace templates

Use `client.templates` to discover published Artifact, Site, and Workspace templates. Open Playbooks to review and publish a source version or remix a listing in Explore. A Workspace template bundles eligible Artifacts, Site editing copies, and Workspace settings into a new private Workspace.

For a previously adopted Chat, `workspace.chats.templateSetup(chatId)` lists safe package resources; `templateSetupItem(chatId, category, key)` reads the exact immutable File, Design, or Skill before import. `workspace.chats.importTemplateResources(chatId, { category, keys, acknowledgment: true, idempotencyKey })` explicitly imports selected items; retry uncertain imports with the same key. Configure Connector and MCP access separately.

Use `workspace.templates.unpublish`, `archive`, `unarchive`, and `delete` with the Template ID. Each action sends an empty request body. Unpublishing, archiving, and unarchiving return the updated listing. Deletion completes without a listing.

## Resource families

Only operations already supported by CLI are exposed; not every resource has every CRUD operation.

| Owner | Resources and operations |
| --- | --- |
| `client` | `session.get/sharedResources()`, `workspaces.list/get/update/reference()`, `resourceSharing(workspace, kind, id)`, public `templates.list/get()`, `categories`, `collections`, `creators` |
| `workspace` | `chats`, `projects`, `templates`, `members`, `invitations`, `settings`, `designs`, `skills`, `mcps`, `connectors`, `secrets`, `files`, `domains` |
| Workspace observations | `inbox`, `activity`, `usage`, `budget`, `credits`, `invoices`, `settlements`, `transfers` |
| `project` | `update`, `move`, `archive`, `restore`, `delete`, `lifecycle`, `collaborators`, `agents`, `settings`, `resources`, `designs`, `skills`, `mcps`, `connectors` |
| Project development | `files`, `source`, `sources`, `artifacts`, `branches`, `checkpoints`, `schedules`, `sandbox`, `logs` |
| Project publication | `publication.get()`, `preflight()`, `publish()`, `releases.list/get/rollback/wait()` |
| Workspace/Project Operators | `conversations`, `runs`; verified conversations provide messages, with Project messages scoped to a selected branch |

`client.templates.list({ kind: 'artifact', view: 'discover' })` uses anonymous public discovery. Pass `kind: 'all'` to search across Artifact, Site, and Workspace Templates. Listing responses report the actual kind and can include `remixable` to indicate whether the published version can be remixed. `view: 'following'` requires an API key and `workspace: 'WORKSPACE_UUID'`; the SDK sends that value as the Workspace header and keeps it out of the query string.

Examples of named actions:

```ts

const preview = await workspace.members.governance('MEMBER_ID');
// After reviewing status, blockers, and capabilities, supply its revision.
await workspace.members.deactivate('MEMBER_ID', preview.revision);
await workspace.members.reactivate('MEMBER_ID', preview.revision);
await workspace.members.reassign('MEMBER_ID', { revision: preview.revision, recipientUserId: 42 });
await workspace.members.remove('MEMBER_ID', { revision: preview.revision, typedName: preview.member.name });
const retention = await workspace.resourceRetention.get();
await workspace.resourceRetention.update(true);
await workspace.retainedResources.restore('artifact', 'ARTIFACT_UUID');

const records = await workspace.domains.records('DOMAIN_UUID').list();
const sourceStatus = await project.source.status();
const schedules = await project.schedules.list();
```

Consequential methods are explicit programmatic actions: the SDK does not prompt. Preserve the required revisions, recipients, confirmation values, and idempotency keys when calling them. Server validates authority and current state. SDK resource access never grants additional permissions.

## Resource sharing

Chats and Projects belong to their Workspace. Human roles are Viewer, Editor, and Admin; new resources use Workspace visibility, and private resources require explicit grants. Use `client.session.sharedResources({ type, q, workspaceUuid, limit, cursor })` for accepted external grants. Search matches resource or Workspace names before pagination; `workspaceUuid` narrows existing access. The SDK result has `items` and `nextCursor`; it does not grant Workspace membership or navigation.

`client.resourceSharing(workspaceId, 'chats' | 'projects', resourceId)` provides `members()`, `grant(id, role)`, `updateGrant(id, role)`, `revoke(id)`, `setVisibility({ visibility, revision })`, and `invitations.list/create/resend/revoke`. Chat member IDs are User UUIDs; `revoke('self')` leaves a direct grant. Project creation uses a numeric User ID; update and revoke use the returned numeric collaborator ID. Resource invitation acceptance and ownership of independent Sites and Artifacts remain separate.

## Workspace Inbox

```ts
const inbox = await workspace.inbox.list({ view: 'attention', page: 0, pageSize: 20 });
const counts = await workspace.inbox.count();
await workspace.inbox.markRead('CONVERSATION_UUID', { throughMessageId: 456, branchId: 123 });
// Explicitly mark every accessible conversation read, regardless of list filters.
await workspace.inbox.markAllRead();
```

Inbox supports `view` (`attention`, `mentions`, `all`), `scope` (`all`, `workspace`, `project:<uuid>`), request `type`, `search`, and `conversation` filters. The default view is `attention`; `type: 'report'` uses all activity. A conversation UUID selects that conversation directly, bypassing other filters. Page metadata preserves Server counts and available scopes. `count()` returns Workspace-wide totals for the current user.

Reading is an explicit mutation: supply the actual loaded `throughMessageId` and the matching `branchId` for Project conversations. Omit the branch for unbranched conversations. Marking read acknowledges receipts; it does not approve requests or execute work. Server enforces conversation access and message/branch ownership.

## Operator messages and streams

```ts
const conversation = await project.conversations.get('CONVERSATION_UUID');
const branch = await conversation.branches.get(123); // Verified conversation branch ID.
const message = await branch.messages.create({
  text: 'Review the application and suggest improvements.',
  mode: 'plan',
  idempotencyKey: 'stable-key-for-this-submission',
});

const runs = await project.runs.list({ messageId: 456 });
const controller = new AbortController();
for await (const event of project.runs.stream(789, { signal: controller.signal })) {
  console.log(event.event, event.data);
}
```

Use the actual returned message and run identifiers. Submitting a message can produce clarification, queued work, or a run; inspect the response before following a run. `conversations.get(id)` selects a specific conversation and verifies its ownership. Create a new Project conversation explicitly with `conversations.create({ branchId })`. Project messages use the Sandbox environment. Workspace conversations expose `conversation.messages` directly.

Streams yield parsed Server events; consumers must distinguish `waiting`, failure, cancellation, and authoritative completion. Ending observation or aborting a stream does not cancel accepted remote work. The SDK performs no terminal rendering.

## Files and source

```ts
await project.files.upload({
  name: 'background/overview.txt',
  content: new Blob(['Project background'], { type: 'text/plain' }),
  expectedRevision: null,
});

const bytes = await project.files.download('FILE_ID');
const archive = await project.source.export();
```

Uploads accept `Blob` or `Uint8Array`, a relative name, and an expected revision when replacing a File. Workspace files expose the same methods. Downloads return bytes; reading and writing local paths is the caller's responsibility. Managed Files provide private context, separate from project source. `project.source.import({ content, name })` replaces source using a supplied archive and is a consequential action.

## Sites and releases

Projects contain development source; Sites own production. Discover connected Sites through `project.sites.list()` or `workspace.chats.sites(chatUuid)`.

```ts
const site = await workspace.sites.get('SITE_UUID');
const options = await site.releaseOptions();
const expectedSource = await site.sourceConnection.get();
if (!expectedSource) throw new Error('Connect a Site source before releasing.');
// Select the component and saved revision from options.components and options.revisions.
const selection = {
  expectedSource,
  sourceRevision: 'SAVED_REVISION',
  componentKey: 'website',
  expectedCurrentReleaseId: options.expectedCurrentReleaseId as string | null,
  expectedConfigRevision: options.configRevision as string,
};
const preflight = await site.preflight(selection);
if (preflight.status !== 'ready') throw new Error('Resolve the preflight blockers before releasing.');
// Review the exact destination, source, component and configuration before submitting.
const release = await site.releases.create({
  ...selection,
  sourceRevision: preflight.source.revision,
  componentKey: preflight.component.key,
  expectedCurrentReleaseId: preflight.expectedCurrentReleaseId,
  expectedConfigRevision: preflight.configRevision,
});
if (!release.uuid) throw new Error('Inspect the release receipt for the release identifier.');
const completed = await site.releases.wait(release.uuid, { timeoutMs: 300_000 });
```

The Site source must be explicitly connected before preflight. `sourceConnection.get()` includes optional display fields; the SDK sends only `type`, `id`, and `componentKey` when comparing the current source during connect, disconnect, preflight, and release. A source change requires the current source as `expectedSource`; use `null` only when the Site has no source. Deployment can incur usage charges. `wait()` observes the accepted release without replaying it. `site.redeploy()` uses retained content with validated current Site configuration and does not require source access. Disconnecting the source preserves live content, data and release history. Site management, source release authority and visitor access are separate.

## Errors and lower-level access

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

Errors preserve `status`, `title`, `message`, `source`, and `debug`. HTTP requests have a 30-second timeout; eligible read requests retry selected transient HTTP failures up to twice. Mutations, conversation initialization, and source disconnection are not automatically replayed. A disconnected mutation may already have been accepted: inspect state before retrying. Preserve an operation's idempotency key when retrying that same intent.

`client.request(path, { workspace, method, data, params, readOnly, binary, raw, signal })` is an untyped escape hatch for direct API access. It returns the native response envelope and native pagination, without resource wrapping. All current CLI platform commands use named methods instead.

## Development

From the repository root, use `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`. For local consumption, use the tarballs produced by `pnpm release:prepare`; they are validated outside workspace links. See the [workspace README](../../README.md) for coordinated releases and publication boundaries.
