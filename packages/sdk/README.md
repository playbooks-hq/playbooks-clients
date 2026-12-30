# Playbooks TypeScript SDK

Use `@playbooks/sdk` in a Node.js backend or script to manage Playbooks from your own application. List Projects, update an event guide or ask an Operator to review your work.

[Quick start](#quick-start) · [Projects](#find-or-create-a-project) · [Files](#update-an-event-guide) · [Artifacts](#edit-a-document) · [Operators](#ask-an-operator) · [Plugin cards](#visualize-a-plugin-read) · [Sites](#find-a-site) · [Troubleshooting](#troubleshooting)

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

## Visualize a plugin read

Set optional `visualization` and `actions` fields on a version-one read card. This example charts daily packing totals from a `totals` object with parallel `day` and `count` arrays.

```ts
import { pluginCards } from '@playbooks/sdk';

const card = pluginCards.custom({
  title: 'Packing totals',
  fallback: 'Packing totals are unavailable.',
  attribution: 'Daily totals from the warehouse packing log.',
  visualization: {
    views: ['line', 'bar', 'table'],
    labelColumn: 0,
    valueColumn: 1,
    summary: 'sum',
    unit: 'boxes',
    ranges: [7, 14],
    xAxis: 'time',
    gapAfterMs: 86_400_000,
  },
  actions: ['expand', 'download', 'artifact', 'source'],
  sourceLink: { host: 'packing.example', path: ['reports', { field: 'reportId' }] },
}, [{
  kind: 'collection',
  source: 'result',
  field: 'totals',
  layout: 'table',
  limit: 14,
  columns: [
    { label: 'Day', property: 'day', type: 'timestamp' },
    { label: 'Packed', property: 'count', type: 'number' },
  ],
  transform: {
    rows: 'parallel',
    cells: [{ column: 0, kind: 'unixTime', unit: 'seconds' }],
    sort: { column: 0, direction: 'asc' },
    window: { position: 'tail', count: 14 },
  },
}]);
```

Use one table or table-layout collection with up to 6 columns and 20 displayed rows. Set distinct zero-based indices for `labelColumn`, numeric `valueColumn` and optional `seriesColumn`. Declare one or more unique views from `line`, `area`, `bar`, `sparkline`, `comparison`, `donut`, `progress` and `table`. The first opens by default and Table stays available as a fallback. Choose `last` or `sum` for the summary and supply a positive `goal` for `progress`. Each `ranges` entry is a unique trailing row count per series, from 1 through the table row count or collection limit.

For a `last` summary, set `showChange: false` to display the latest value alone, such as a reported economic rate. Set `unit` to plain text up to 24 characters, or bind it to a result string. For revenue, `{ source: 'result', field: 'currency' }` can resolve to `USD`. Use `property` for one child lookup. The resolved card carries the plain-text unit when the result supplies a valid string.

Use `xAxis: 'category'` to preserve row order or `xAxis: 'time'` to require valid time labels. Omit `xAxis` for automatic detection. Use `YYYY-MM-DD` dates or ISO timestamps with `Z` or a `±HH:mm` offset. Studio also recognizes the host's older space-separated `UTC` and offset labels. Fractional seconds can contain up to nine digits. The chart sorts each time series at millisecond precision before applying `ranges`. Invalid labels on an explicit time axis, or times within a series that fall in the same millisecond, use Table with the original values. In time-based lines, missing values leave gaps. Set `gapAfterMs` to a positive safe integer to break a line when adjacent samples are farther apart than that many milliseconds. Use it with time or automatic axes.

#### Prepare a collection

Use `collection.transform` when the result needs reshaping before display. Declare at least one step. Server applies steps in the order shown, then applies the collection's `limit`. A transform inspects up to 2,000 source rows.

| Step | Declaration | Requirements |
| --- | --- | --- |
| Read parallel columns | `rows: 'parallel'` | Bind equal-length arrays by unique column `property` names. Use direct properties of the collection object. |
| Convert cells | `cells` | Use distinct zero-based indices. `{ column, kind: 'scale', factor }` multiplies a numeric column by a finite factor from `1e-9` to `1e9`. `{ column, kind: 'unixTime', unit }` converts safe integer `seconds` or `milliseconds` to UTC ISO timestamps in a timestamp column. |
| Sort by time | `sort: { column, direction }` | Use a required timestamp column and `asc` or `desc`. Supply one consistent kind of timestamp throughout the source. |
| Select a window | `window: { position, count }` | Use `head` or `tail` with a count from 1 through the collection limit. |

Optional missing values stay missing. A missing collection, unequal parallel arrays or invalid sort keys make the transformed data unavailable. For HTTP packages, bind the collection through a named result field. Native reads can also declare a compatible root collection.

#### Offer result actions

Declare only distinct actions that fit the card. Studio checks the current result and permissions before making actions available.

| Declaration | Studio behavior |
| --- | --- |
| `refresh` | Requests a fresh native read only when the operation can run automatically under current authority. Installed HTTP operations use their normal approval flow. |
| `expand` | Opens the saved card for inspection. |
| `download` | Requires one bounded table. Exports CSV for the selected series and range when those filters apply. Includes Unit, Source and Attribution when available. |
| `artifact` | Requires a usable visualization and permission to create an Artifact. Creates a private editable Data Artifact from the full bounded result table with its export context, including rows outside the current series or range. |
| `source` | Opens a host-verified HTTPS destination for a signed-in user with current result access. |

Set `attribution` to a single line of plain text up to 200 characters. Server supplies the trusted plugin name in resolved `exportSource` and may supply the resolved table's `columnTypes` for eligible exports. Author column types on the collection columns.

To open a specific resource, declare a `sourceLink` together with the `source` action. `host` is the exact approved HTTPS hostname. Use 1–12 `path` segments, each a literal or `{ field }` bound to one top-level result ID. Literal segments and string IDs start with an ASCII letter or digit and accept up to 128 ASCII letters, digits, underscores, hyphens and periods. An ID can also be a nonnegative safe integer. Supply unescaped path segments. Missing or invalid IDs hide Source for that result. Without a `sourceLink`, an eligible installed HTTP read opens the reviewed host's origin. Studio obtains the destination through an authorized Source request.

Studio places up to two controls in the card header. **Refresh** gets its own button when eligible. With **Refresh** visible or hidden, Studio shows one eligible secondary control directly, including the **Switch view** picker, and groups two or more under **More**. Studio omits the secondary slot when empty and the whole control area when no controls are available. Range and series selectors stay in the card body. Declare the available views and requested actions in your package. Studio owns their placement and Server decides whether a request can run.

Studio uses one muted, left-aligned footer. **Updated** comes from the Server-owned `cardHeader.updatedAt` and reports when the read succeeded. The provider supplies any data freshness information separately. Historical results with only `requestedAt` show **Requested**. Studio joins optional card metadata with a middle dot and retains the last successful time if refresh fails. Put supplemental text in `metadata` and leave the trusted read timestamp to Server.

In an HTTP package, attach the card under `manifest.http.routes[operation].presentation.card`. For a native presentation override, use `manifest.presentations[operation].card`. Check the declaration with `workspace.pluginPackages.validate(proposal, samples)` and inspect a fictional result with `workspace.pluginPackages.preview(proposal, sample)`. Reviewing a sample, replaying a saved result and switching views make no provider calls.

## Find a Site

```ts
const sites = await project.sites.list();
for (const site of sites.data) console.log(site.name, site.uuid);
```

The Project holds development source. The Site owns production. [Review and release a revision](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/projects-and-sites.md) with `site.preflight()` and `site.releases.create()`.

### Call a reviewed Plugin operation

Use the Site Runtime SDK in server-side application code after authorizing the visitor's action. Use the runtime gateway URL and key provisioned for the current environment. Assign and configure each Plugin for Project Preview and Site Production separately, and use release preflight to check the production dependencies.

```ts
import { createSiteRuntime } from '@playbooks/sdk';

const runtime = createSiteRuntime({
  url: process.env.PLAYBOOKS_CONNECTORS_URL!,
  key: process.env.PLAYBOOKS_CONNECTORS_KEY!,
});

const { properties, count, requestId } = await runtime.run(
  'data-attom',
  'lookup_property',
  { address1: '100 Main St', address2: 'Sampletown, MA 01000' },
);
```

`run` supports reviewed reads with typed inputs and results. Use `get_property_profile` with an `attomId` for a selected ATTOM property. With a CoinGecko assignment, use `runtime.run('data-coingecko', 'search_coins', { query: 'Bitcoin' })`. Pass `{ signal }` as the fourth argument to cancel a request. The gateway checks the current assignment on every call. Keep the runtime key in the backend and retain the returned `requestId` for support and reconciliation. The Calendar, n8n and Attio convenience methods continue to use their existing operation contracts.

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
