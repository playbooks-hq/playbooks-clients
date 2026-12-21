# Playbooks TypeScript SDK

Use `@playbooks/sdk` in a Node.js backend or script to manage Playbooks from your own application. List Projects, update an event guide or ask an Operator to review your work.

[Quick start](#quick-start) · [Projects](#find-or-create-a-project) · [Files](#update-an-event-guide) · [Artifacts](#edit-a-document) · [Operators](#ask-an-operator) · [Sites](#find-a-site) · [Troubleshooting](#troubleshooting)

## Installation

Use Node.js 22.12 or newer. The package includes TypeScript declarations, ESM and CommonJS builds. These examples use ESM with top-level `await`.

For an unpublished build, follow the [local setup instructions](https://github.com/playbooks-hq/playbooks-clients/blob/main/CONTRIBUTING.md#try-a-local-build). Once 2.0.0 is published, install it with npm.

```sh
npm install @playbooks/sdk@2.0.0
```

## Quick start

Create a developer key in **Account settings → Developers** with access to the Workspace you want to use. Set `PLAYBOOKS_API_KEY` in your server environment. This first request prints the names and IDs of your accessible Workspaces.

```ts
import { PlaybooksSDK } from '@playbooks/sdk';

const client = new PlaybooksSDK({ apiKey: process.env.PLAYBOOKS_API_KEY });
const { data: workspaces } = await client.workspaces.list();

for (const workspace of workspaces) {
  console.log(workspace.name, workspace.uuid);
}
```

> [!NOTE]
> Keep developer keys out of browser code. Your application passes the key explicitly. Signing in to the CLI leaves your SDK configuration unchanged.

## Choose a Workspace

Use the ID from the first example. The remaining examples reuse `client` and `workspace`. Replace quoted IDs with values from your own results.

```ts
const workspace = await client.workspaces.get('WORKSPACE_UUID');
const { data: chats } = await workspace.chats.list();
for (const chat of chats) console.log(chat.name, chat.uuid);
```

Each Workspace keeps its own scope. If your key allows access to a specific resource only, use `client.workspaces.reference(id)` to address it without fetching Workspace details. To select another API endpoint, pass `baseUrl` alongside `apiKey`. Remote endpoints require HTTPS.

## Import and export Commands

Workspace managers can validate, import and export portable Command definitions. Bind each reference explicitly to a resource in the destination Workspace. Model bindings use numeric IDs; other bindings use resource IDs. Validation reports issues and required references without saving.

```ts
import type { CommandDefinitionInput } from '@playbooks/sdk';

const input: CommandDefinitionInput = {
  definition: {
    schemaVersion: 1,
    kind: 'command',
    name: 'Review a launch brief',
    slug: 'review-launch-brief',
    description: 'Check a launch brief for gaps.',
    instructions: 'Review the launch brief and identify missing decisions.',
  },
};
const validation = await workspace.commands.validate(input);
if (validation.valid) {
  const saved = await workspace.commands.importDefinition(input);
  const exported = await workspace.commands.exportDefinition(saved.uuid);
  console.log(exported);
}
```

For definitions with references, add `bindings` keyed by the reference keys in `configuration`. Export contains the reusable definition and reference requirements. Review the contents and choose new bindings before importing into another Workspace. Import creates a new Command and rejects conflicting slash names.

## Find or create a Project

List Projects before creating one. Numbered pages start at zero. Check `meta?.hasMore` before requesting another page. For cursor-based lists, pass back `meta.nextCursor` unchanged.

```ts
const projects = await workspace.projects.list({ page: 0, pageSize: 20 });
for (const project of projects.data) console.log(project.name, project.uuid);
```

Choose an existing Project for the Artifact and Site examples.

```ts
const project = await workspace.projects.get('PROJECT_UUID');
```

Starting a new application? Run `await workspace.projects.create({ name: 'Workshop planner' })` once. A successful `project.update({ name: 'Autumn workshops' })` refreshes that object. Use `project.toJSON()` for a snapshot you can edit independently.

## Update an event guide

Suppose the guide lives in a Chat's `index.html`. The workshop dates changed from October 10–11 to October 16–17. Read the complete file and validate a single replacement before saving.

```ts
const files = workspace.chats.fileSystem('CHAT_UUID');
const tree = await files.list();
const page = await files.read('index.html', { revision: tree.revision });
const oldDate = 'October 10–11';
if (page.nextOffset !== null || page.content.split(oldDate).length !== 2) {
  throw new Error('Review the complete guide and identify the date to change.');
}

const edit = {
  revision: tree.revision,
  changes: [{
    operation: 'write' as const,
    path: page.path,
    content: page.content.replace(oldDate, 'October 16–17'),
  }],
};
const review = await files.apply({ ...edit, dryRun: true });
console.log(review.changes);
```

After reviewing the change, save the same batch and check the preview at the returned revision.

```ts
const saved = await files.apply(edit);
const preview = await files.preview({ revision: saved.revision });
console.log(preview.revision, preview.html.includes('October 16–17'));
```

> [!TIP]
> This updates the Chat's working files. The live Site stays on its current release. Render preview HTML only in a sandbox without credentials.

## Edit a document

If the guide is a saved Doc, work on its existing Artifact. Use `project.artifacts` for a Project or `workspace.chats.artifacts(chatId)` for a Chat.

```ts
const artifacts = project.artifacts;
for (const item of (await artifacts.list()).data) {
  console.log(item.name, item.artifactId);
}
```

`artifacts.source(id)` returns the current editable source and audience. Keep one `toJSON()` snapshot while editing because resource getters return copies.

> [!WARNING]
> A new checkpoint can be visible to everyone who already has access, including public viewers. Review the audience before saving.

Follow the [complete edit and verification example](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/content.md#edit-an-existing-artifact) for Docs, Sheets and Custom Artifacts.

## Ask an Operator

For a second opinion, open the Chat's conversation. Sending a message may consume credits, including in Plan mode. Keep a unique request key for each submission and reuse it only for an identical retry.

```ts
const conversation = await workspace.chats.conversation('CHAT_UUID');
const requestKey = crypto.randomUUID();
const message = await conversation.messages.create({
  text: 'Review the workshop guide for conflicting dates. Leave the files unchanged.',
  mode: 'plan',
  idempotencyKey: requestKey,
});
console.log(message.id, message.status, message.latestRun?.id);
```

A message may queue or need clarification. [Inspect and follow the selected run](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/operators.md) to verify completion. Disconnecting leaves accepted work running.

## Find a Site

```ts
const sites = await project.sites.list();
for (const site of sites.data) console.log(site.name, site.uuid);
```

The Project holds development source. The Site owns production. [Review and release a revision](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/projects-and-sites.md) with `site.preflight()` and `site.releases.create()`.

## Troubleshooting

Catch `PlaybooksError` from `@playbooks/sdk` and inspect `status` and `message`. Avoid logging credentials or raw debug data.

| Problem | What to do |
| --- | --- |
| 401 or 403 | Check the developer key, Workspace and permissions for this operation. |
| 409 during an edit | Reload the source and audience. Reconcile intervening edits before saving. |
| A write timed out | Inspect the saved resource or run history before retrying. |

The SDK retries selected transient read failures up to twice. It never automatically replays writes.

## Resources and support

[Playbooks Docs](https://www.playbooks.ai/docs) · [SDK overview (Markdown)](https://www.playbooks.ai/docs/sdks/overview.md) · [API reference](https://www.playbooks.ai/reference) · [Workspace and sharing](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/workspace.md) · [Python SDK](https://github.com/playbooks-hq/playbooks-clients/blob/main/packages/sdk-python/README.md) · [Support](mailto:support@playbooks.ai)
