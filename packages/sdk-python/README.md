# Playbooks Python SDK

Synchronous and asynchronous backend clients for the Playbooks platform API. Python 3.11+ is required. Server owns permissions, billing, and execution. The package covers the same platform operations as `@playbooks/sdk`; terminal configuration and credential discovery remain CLI responsibilities.

## Install and connect

After publication, install with `pip install playbooks-sdk`. For development, run `pnpm python:setup` from the repository root; this creates an isolated Python environment and installs the package in editable mode with its development tools. No global Python packages are modified.

```python
import os
from playbooks_sdk import PlaybooksSDK

with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    workspace = client.workspaces.get("WORKSPACE_UUID")
    page = workspace.projects.list(page=0, page_size=20)
    for project in page["data"]:
        print(project.uuid, project.name)
```

```python
import asyncio
import os
from playbooks_sdk import AsyncPlaybooksSDK

async def main():
    async with AsyncPlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
        workspace = await client.workspaces.get("WORKSPACE_UUID")
        project = await workspace.projects.get("PROJECT_UUID")
        await project.update({"name": "Customer Portal"})
        print(project.to_dict())

asyncio.run(main())
```

The application reads the environment in these examples. The SDK never reads API keys, saved CLI credentials, or an active Workspace from local configuration. Pass an optional `base_url` to select another endpoint; remote endpoints require HTTPS. Public discovery does not send private credentials. Each Workspace resource retains its own scope, including concurrent asynchronous calls.

Use context managers to close connections. Explicit `client.close()` and `await client.aclose()` are also available. Resources depend on their originating client's lifetime.

Chat scheduled messages use `workspace.chat_schedules.list/get/preview/create/update`. Both sync and async clients use the Server fields: creation requires an `idempotencyKey` and may include `originConversationId` for provenance; mutation requires `action` and `expectedRevision`. Each occurrence starts a fresh Chat conversation. Run-now also requires a stable `idempotencyKey`; reuse it after an uncertain response. Save the complete instruction, references, and media attachments rather than relying on conversation history.

## Marketplace templates

Use `client.templates` to discover published Artifact, Site, and Workspace templates. Open Playbooks to review and publish a source version or remix a listing in Explore. A Workspace template bundles eligible Artifacts, Site editing copies, and Workspace settings into a new private Workspace.

Previously adopted Chats expose `workspace.chats.template_setup(chat_id)` and `template_setup_item(chat_id, category, key)` to review the exact immutable File, Design, or Skill before `import_template_resources(chat_id, data)`. Import data requires `category`, package `keys`, `acknowledgment: true`, and a stable `idempotencyKey`; reuse the key after an uncertain response. Connector and MCP setup remains separate.

Use `client.templates.versions(template_id)` and `client.templates.version(template_id, version_id)` to read published versions anonymously. Workspace listing managers can call `workspace.templates.unpublish(template_id)`, `archive(template_id)`, `unarchive(template_id)`, and `delete(template_id)`.

## Workspace Commands

The sync and async SDKs expose `workspace.commands.list/get/create/update/duplicate/archive/restore/delete`. List active Commands by default or pass `archived=True` for archived Commands and `query="customer"` to filter by search text. Creation takes `name`, `slug`, `description`, and `instructions`, plus optional configuration. Update and duplicate take the current `revision` in the payload. Archive, restore, and delete take `(command_id, revision)`. Only archived Commands can be deleted.

```python
workspace = client.workspaces.reference(workspace_id)
command = workspace.commands.get(command_id)
conversation = workspace.chats.conversation(chat_id)
message = conversation.messages.create({
    "command": {"uuid": command.uuid, "revision": command.revision},
    "text": "Focus on customer questions from this week.",
    "idempotencyKey": "weekly-customer-questions-2026-12-14",
})
```

Await each network call with the async client. Message text is optional when submitting a Command. Use its current revision and inspect the response metadata's `operatorCommand` field for the recorded identity. API keys require `chats.resources` for Commands and additionally `chats.run` to submit one to a Chat.

## Chat working files

Both Python clients support individual reads and atomic changes. Await each network operation with the asynchronous client.

```python
chats = client.workspaces.reference(workspace_id).chats
tree = chats.list_files(chat_id)
label = chats.read_file(chat_id, "date.txt", revision=tree.revision)
receipt = chats.apply_file_changes(chat_id, {
    "revision": tree.revision,
    "changes": [{"operation": "write", "path": label.path, "content": "September 18–20"}],
})
saved = chats.read_file(chat_id, label.path, revision=receipt["revision"])
```

Pass `"dryRun": True` in the batch to validate without saving. For binary reads use `encoding="base64"` and continue with the same revision and `offset` from `nextOffset` until it is null. On conflict or uncertain outcome inspect the current revision before retrying. See [available changes](../cli/README.md#chat-working-files).

## Sources and Artifacts

Chat and Project Source and Artifact routes are pending public API publication and operational acceptance.

Use `workspace.chats.sources(chat_id)` or `project.sources` to list Sources. Use the Source's version and originating conversation to call `get`, `preview`, or `download`. Preview and download return bytes. To copy a Source to the working File system, fetch a copy target first.

```python
selection = {"version": version_id, "conversation_id": conversation_id}
target = project.sources.copy_target(source_id, **selection)
project.sources.copy_to_file_system(
    source_id,
    **selection,
    revision=target.revision,
    expected_branch_id=target.branchId,
    path=target.suggestedPath,
)
```

Add `activity_conversation_id` when the copy should appear in an authorized destination conversation.

Use `workspace.chats.artifacts(chat_id)` or `project.artifacts` to list retained Artifacts and inspect their versions. `open(artifact_id, version=version_id)` and `preview(artifact_id, version=version_id)` return JSON-derived records. `export` and `download` return bytes. For `register(data)` and `prepare(data)`, pass Server field names. For saved files the `origin` dictionary uses a numeric `conversationId` and the numeric `chatId` or `projectId`. Preparation takes an `editingSource` with the saved revision and entry point, plus the selected `paths`. `update(artifact_id, data)` accepts `name`, `description`, and `activityConversationId`.

For existing Docs, Sheets and Custom Artifacts edit a single snapshot. Review the audience before saving because viewers may see the new checkpoint immediately.

A Custom source can contain `collection`, `view` or both. Keep both parts and any local assets when revising a checkpoint. Only Custom Artifacts qualify for Marketplace publication.

```python
from uuid import uuid4

artifacts = workspace.chats.artifacts(chat_id)
review = artifacts.source(artifact_id).to_dict()
# After reviewing the audience, update the date in this single-tab Doc.
typed = review["typedSource"]
blocks = typed["source"].get("blocks", [])
if (typed["artifactKind"] != "docs" or not blocks
        or blocks[0].get("text") != "October 10–11" or blocks[0].get("runs")):
    raise ValueError("Review the current document before editing.")
blocks[0]["text"] = "October 16–17"
request = {
    "requestId": str(uuid4()),
    "expectedVersionId": review["versionId"],
    "expectedSourceRevision": review["sourceRevisionId"],
    "expectedAudienceRevision": review["audienceRevision"],
    "typedSource": review["typedSource"],
}
saved = artifacts.revise(artifact_id, request)
latest = artifacts.source(artifact_id).to_dict()
```

With the async client, await `source` and `revise`. Compare the checkpoint and saved content, reload on conflict and reuse a request ID only for the identical request. An unchanged submission is rejected. Typed `prepare` creates a new Artifact using conversation and owner UUIDs.

## Conversation Plans

Use `conversation.plans` on a loaded Chat or Project conversation. `current()` returns `None` when no Plan exists. Read a specific Plan or message part with `get(plan_id, revision=revision_id)` or `source(message_id, part_id)`. Create with `create({"title": title, "content": markdown})` and revise with `revise(plan_id, {"revision": revision_id, "content": markdown})`.

For a Chat, use `workspace.chats.conversation(chat_id)` or `client.workspaces.reference(workspace_id).chats.conversation(chat_id)`. Load history with `conversation.messages.list()` and call `conversation.mark_read(through_message_id=message_id, observed_at=history["meta"]["readObservedAt"])`.

## Resources and inputs

Both clients have matching resource methods. Async I/O methods must be awaited; resource properties and `domains.records(id)` are immediate. Streams have their own context managers.

| Owner | Resources and operations |
| --- | --- |
| Client | `session.get/shared_resources()`, `workspaces.list/get/update/reference()`, `resource_sharing(workspace, kind, id)`, public `templates.list/get()`, `categories`, `collections`, `creators` |
| Workspace | `projects`, `templates`, `members`, `invitations`, `settings`, `designs`, `skills`, `mcps`, `connectors`, `secrets`, `files`, `domains` |
| Workspace observations | `inbox`, `activity`, `usage`, `budget`, `credits`, `invoices`, `settlements`, `transfers` |
| Project | `update`, `move`, `archive`, `restore`, `delete`, `lifecycle`, `collaborators`, `agents`, `settings`, `resources`, `designs`, `skills`, `mcps`, `connectors` |
| Project development | `files`, `source`, `branches`, `checkpoints`, `schedules`, `sandbox`, `logs` |
| Publication | `publication.get()`, `preflight()`, `publish()`, `releases.list/get/rollback/wait()` |
| Operators | `conversations`, `runs`; verified conversations expose messages, with a selected branch for Project messages |

For an application Project, pass `resources` with numeric `cpu`, `memoryGiB`, and `storageGiB` fields plus the current `expectedVersionId` to `project.sandbox.configure(data, idempotency_key=key)`. The Server validates each field and reports its limits when a value is unsupported. Save resources separately from services and network; reuse the same key after an uncertain resize response. The platform applies the resources and manages Sandbox lifecycle automatically. Credentials use their private flow. Await both methods in the async client.

`client.templates.list(kind="all", view="discover")` uses anonymous public discovery across Artifact, Site, and Workspace templates. The default kind is `"all"`. `view="following"` requires an API key and `workspace="WORKSPACE_UUID"`; the SDK sends that value as the Workspace header and keeps it out of the query string. The async client uses the same inputs.

Methods and keyword arguments use Python names: `governance`, `page_size`, `expected_revision`, `timeout_ms`, and `on_activity`. `source.import_()` uses a trailing underscore because `import` is a Python keyword. Payload dictionaries, response attributes, snapshots, and page metadata retain Server field names such as `expectedRevision`, `projectId`, and `hasMore`. Arbitrary nested data is never renamed.

`get()` returns a resource directly. Successful resource `update(data)` refreshes that same object and returns it. Failed updates preserve the previous snapshot. Resource fields are read-only; use `to_dict()` for an independent snapshot, including extra Server fields and excluding transport internals and credentials. Use `json.dumps(resource.to_dict())` for JSON serialization. Collection updates do not require fetching the resource first.

Lists return dictionaries with `data` and optional `meta`; other Server envelope fields are retained. Pages start at zero. Resource lists normally default to 20 records with Server-supported sizes of 1–100. Follow `meta["hasMore"]`; cursor lists use `meta["nextCursor"]` unchanged. The SDK does not automatically fetch additional pages.

## Workspace Inbox

```python
page = workspace.inbox.list(view="attention", page=0, page_size=20)
counts = workspace.inbox.count()
workspace.inbox.mark_read("CONVERSATION_UUID", {"throughMessageId": 456, "branchId": 123})
# Explicitly mark every accessible conversation read, regardless of list filters.
workspace.inbox.mark_all_read()
```

Await these methods when using the async client. Inbox supports `view` (`attention`, `mentions`, `all`), `scope` (`all`, `workspace`, `project:<uuid>`), request `type`, `search`, and `conversation` filters. The default view is `attention`; reports use all activity. A conversation UUID bypasses other filters. Page metadata retains counts and available scopes; `count()` returns Workspace-wide totals for the current user.

Supply the actual loaded `throughMessageId` and matching `branchId` for Project conversations; omit the branch for unbranched conversations. Marking read acknowledges receipts, without approving requests or executing work. Server checks access and message/branch ownership.

## Operator messages and streams

```python
conversation = project.conversations.get("CONVERSATION_UUID")
branch = conversation.branches.get(123)  # Actual verified conversation branch ID.
message = branch.messages.create({
    "text": "Review the application and suggest improvements.",
    "mode": "plan",
    "idempotencyKey": "stable-key-for-this-submission",
})
# Inspect the submission and discover its actual run ID before observing it.
with project.runs.stream(789, timeout=90) as events:
    for event in events:
        print(event["event"], event["data"])
```

```python
async with project.runs.stream(789, timeout=90) as events:
    async for event in events:
        print(event["event"], event["data"])
```

These are sync and async alternatives; use resources from the matching client and supply actual returned IDs. Schedules may record an origin conversation for provenance and start a fresh conversation per occurrence. Worker operations remain conversation-owned. Project messages are Sandbox-scoped and require a selected branch. Workspace conversations expose `conversation.messages` directly.

Streams yield parsed Server events, including waiting, failure, cancellation, and completion. A closed stream does not establish successful execution. Leaving the stream context or canceling an async task closes observation without canceling accepted remote work. `timeout` is the HTTP stream inactivity timeout in seconds; `None` disables it. The optional synchronous `on_activity` callback runs when a connection opens or bytes arrive.

## Files and publication

```python
project.files.upload(
    name="background/overview.txt",
    content=b"Project background",
    expected_revision=None,
)
content = project.files.download("FILE_ID")
archive = project.source.export()
```

Files use bytes; local filesystem access belongs to the caller. Managed Files have a 20 MB limit and safe relative names; replacement requires the expected revision. `source.import_(name="source.zip", content=archive)` replaces project source and is consequential.

```python
site = workspace.sites.get("SITE_UUID")
options = site.release_options()
source = site.source_connection.get()
if source is None:
    raise RuntimeError("Connect a Site source before releasing.")
# Select the component and saved revision from options.components and options.revisions.
selection = {
    "expectedSource": source.to_dict(),
    "sourceRevision": "SAVED_REVISION",
    "componentKey": "website",
    "expectedCurrentReleaseId": options.expectedCurrentReleaseId,
    "expectedConfigRevision": options.configRevision,
}
preflight = site.preflight(selection)
if preflight["status"] != "ready":
    raise RuntimeError("Resolve the preflight blockers before releasing.")
# Review the exact destination, source, component and configuration before submitting.
release = site.releases.create({
    **selection,
    "sourceRevision": preflight["source"]["revision"],
    "componentKey": preflight["component"]["key"],
    "expectedCurrentReleaseId": preflight["expectedCurrentReleaseId"],
    "expectedConfigRevision": preflight["configRevision"],
})
completed = site.releases.wait(release["uuid"], timeout_ms=300_000)
```

Sites own production independently of their source. Discover connections with `project.sites.list()` or `workspace.chats.sites(chat_uuid).list()`. The source must be explicitly connected before preflight. `source_connection.get()` can include display fields; the SDK sends only `type`, `id`, and `componentKey` when comparing the current source during connect, disconnect, preflight, and release. A source change requires the current source as `expected_source`; use `None` only when the Site has no source. Deployment may incur charges. `wait()` observes the accepted release without replaying it. `site.redeploy()` applies current Site configuration to retained content; disconnecting the source preserves the live Site and history. The asynchronous SDK exposes the same methods with `await` for requests.

## Errors and lower-level requests

Catch `PlaybooksError` and inspect `status`, `message`, `source`, `debug`, and `title`. Do not log secrets or unreviewed error details. Read operations retry selected transient HTTP responses at most twice; writes and GET operations with side effects are not automatically retried. A transport failure during a mutation means the Server may already have accepted it.

`client.request(path, workspace=uuid, method="GET", params={...})` provides lower-level access. It returns the API envelope; `binary=True` returns bytes and `raw=True` wraps the unmodified response body in `data`. Raw `params` retain Server field names. Named resources provide the supported interface.

## Development and release

Run `pnpm lint` and `pnpm typecheck` from the root after `pnpm python:setup`. They include Ruff and strict mypy checks. Python shares the repository version. Explicit `pnpm release:prepare` creates a wheel and source distribution alongside npm artifacts and records their integrity; it publishes nothing. The existing isolated package compatibility verifier covers npm packages, not Python runtime acceptance. Live platform behavior requires separately authorized verification. Check PyPI name/version availability and publishing access before any publication.

## Resource sharing

Both clients expose `resource_sharing(workspace, kind, id)` and `workspaces.reference(workspace).resource_sharing(kind, id)` without loading Workspace metadata. The handle offers `members()`, `grant(id, role)`, `update_grant(id, role)`, `revoke(id)`, `set_visibility(visibility, revision)`, and `invitations.list/create/resend/revoke`. Async I/O methods are awaited. Chat member IDs are User UUIDs; `revoke("self")` leaves a direct grant. Project creation uses a numeric User ID; update and revoke use the numeric collaborator ID returned by Server.

`session.shared_resources(type="all", limit=20, cursor=...)` lists accepted external grants with `data.items` and `data.nextCursor`, independently of Workspace membership. The Server applies Workspace or private visibility and current roles.

## Managed Agents

Use `project.agents` to author drafts and `site.agents` to inspect released definitions. Builder conversations open with `project.agent_conversations(agent_id)` or `site.agent_conversations(agent_id)`. The same builder has separate histories in the Project and each Site.

In application backend code, construct `PlaybooksSDK` with `PLAYBOOKS_AGENTS_URL` and `PLAYBOOKS_AGENTS_KEY`. Use `client.managed_agent_runtime(agent_id, subject=authenticated_user.subject)` after verifying the application's user session. Derive the opaque subject from verified backend identity and keep the runtime key server-side.

Call `create(idempotency_key=...)`, then `send(conversation_id, text, idempotency_key=..., operation_grant=...)`. Before granting a connection operation, verify the application user has access to the exact domain record. A BigCommerce order status grant uses capability `commerce-bigcommerce-orders`, operation `get_order`, and exact arguments `orderId` and `customerId` from the verified order. The environment must have its intended read-only account configured.

Read `execution(execution_id)` and `messages(conversation_id)` to verify completion and usage. Use `stream` for live events and `attachment` for authorized conversation bytes. Use `control`, `retry`, `continue_queue`, and `cancel` according to the run state. All I/O methods have async equivalents.

## Project workers and Tests

Select an Agent with `workspace.projects.get("PARENT_UUID", agent_id="AGENT_UUID")`, or a Test with `test_id="TEST_ENVIRONMENT_UUID"`. The options are mutually exclusive. Both sync and async clients retain child scope for subsequent settings, resources, conversations, run controls, usage, and budget operations. Unsupported capabilities never fall back to parent execution.

Use `child.update({"name": "Checkout", "revision": child.resourceRevision})` for revision-checked profile edits and `child.settings.update(...)` with the current preference revision. `child.runs.control(id)`, `cancel(id)`, and `replace(id, data)` expose the shared run APIs. Replacement needs an `idempotencyKey`, retains history, and does not undo side effects. `child.conversations.create(data)` and `fork(uuid, data)` remain in the child. Structured decisions use `messages.respond(id, data)` with current response parts and an idempotency key.

The parent exposes `tests.list(**options)`, `get(uuid)`, `create(data)`, `operation(uuid, operation_uuid)`, and `action(uuid, name, data)`. The list response is an inventory object, not a paginated array. Creation may incur usage. Preserve request keys when retrying; stop requires an explicit operation UUID. Destructive resets/deletion require current revision and confirmation. Use child settings for configuration. The [TypeScript SDK guide](../sdk/README.md#agent-and-test-execution) describes the common lifecycle, admission, and policy boundaries. Add `await` for all corresponding async calls.
