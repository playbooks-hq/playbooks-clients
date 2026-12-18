# Edit files and Artifacts

Use the [TypeScript](../packages/sdk/README.md), [Python](../packages/sdk-python/README.md), [CLI](../packages/cli/README.md) or [MCP](../packages/mcp/README.md) quick start to select your Workspace. In Python, keep the client open for the whole example.

| Where is the content? | What to change |
| --- | --- |
| A page under construction in a Chat | [Working files](#change-chat-files) |
| An existing Doc, Sheet or Custom Artifact | [The current checkpoint](#edit-an-existing-artifact) |
| An input supplied to a conversation | [Copy a Source version](#copy-a-source) |
| Private context or application code | [Managed Files or Project source](#managed-files-and-project-source) |

## Change Chat files

Follow the [CLI example](../packages/cli/README.md#update-an-event-guide) for one file. Use the tree revision throughout. A write replaces the complete file. For binary files or text over 512 KiB, request Base64 with `--encoding base64`. Pass each `nextOffset` as `--offset` until it is null. The SDK equivalents are `encoding` and `offset`. The CLI accepts local files up to 20 MiB with `--file`.

### Change several files together

To update the dates and archive an old guide in one operation, save this as `changes.json`. Replace the revision and check all paths first.

```json
{
  "revision": "REVIEWED_REVISION",
  "changes": [
    {"operation":"write","path":"date.txt","content":"October 16–17"},
    {"operation":"move","path":"guide.pdf","destination":"archive/guide.pdf"}
  ]
}
```

```sh
playbooks content apply --workspace W --chat C --data - --dry-run --json < changes.json
```

A dry run sends the proposed content to Playbooks for validation. After review, replace `--dry-run` with `--yes`. Each path can appear once. Moves need an unused destination. Use `{"operation":"remove","path":"expired.txt"}` for a deliberate deletion. JSON input is limited to 1 MiB.

**Check the saved revision.** Read back changed files. After a conflict or uncertain response, compare current checksums and content before retrying. A full `workspace chat file-system replace` removes omitted files. A ZIP download writes a new local file.

### In an assistant

Use `playbooks_workspace_chats` and `playbooks_workspace_chat` to find the target. Pass `workspace` and `chat` to `playbooks_content_list` and `playbooks_content_read`. Put the batch in `data` for `playbooks_content_apply` with `data.dryRun: true`. After approval, omit `dryRun` and set `confirm: true` outside `data`. Read the saved revision and call `playbooks_content_preview` when supported. Render HTML in a credential-free sandbox. Local ZIP downloads require the `local` toolset and write access.

## Edit an existing Artifact

Use `source` to read editable content and `revise` to append a checkpoint. Use `update` for metadata. Typed `prepare` creates a new Artifact.

**Review the audience first.** Check `audience.visibility`, `publicAccess` and `directGrants`. Existing viewers can see a new checkpoint immediately. If the content or audience changed, load the latest source and reconcile the request.

These examples change only the first plain text block of a single-tab Doc. For a Sheet, edit the selected cells in the full source. For a Custom Artifact, keep its `collection`, `view` and any local assets. Preserve all other fields and the schema version.

### TypeScript

Use `project.artifacts` for a Project or `workspace.chats.artifacts(chatId)` for a Chat. Edit one snapshot because getters return copies.

```ts
const artifacts = project.artifacts;
const artifactId = 'ARTIFACT_UUID';
const review = (await artifacts.source(artifactId)).toJSON();
console.log(review.audience);
```

After reviewing the audience and confirming the intended block, save and check the result.

```ts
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
const blocks = latest.typedSource.source.blocks;
if (latest.sourceRevisionId !== saved.sourceRevisionId ||
    !Array.isArray(blocks) || blocks[0]?.text !== 'October 16–17') {
  throw new Error('Inspect the latest checkpoint before continuing.');
}
```

### Python

```python
from uuid import uuid4

from playbooks_sdk import ArtifactRevision

artifacts = project.artifacts
artifact_id = "ARTIFACT_UUID"
review = artifacts.source(artifact_id).to_dict()
print(review["audience"])
```

After the same review, update the snapshot. With the async client, await both `source` and `revise`.

```python
typed = review["typedSource"]
blocks = typed["source"].get("blocks", [])
if (typed["artifactKind"] != "docs" or not blocks
        or blocks[0].get("text") != "October 10–11" or blocks[0].get("runs")):
    raise ValueError("Review the current document before editing.")
blocks[0]["text"] = "October 16–17"
request: ArtifactRevision = {
    "requestId": str(uuid4()),
    "expectedVersionId": review["versionId"],
    "expectedSourceRevision": review["sourceRevisionId"],
    "expectedAudienceRevision": review["audienceRevision"],
    "typedSource": review["typedSource"],
}
saved = artifacts.revise(artifact_id, request)
latest = artifacts.source(artifact_id).to_dict()
if (latest["sourceRevisionId"] != saved["sourceRevisionId"]
        or latest["typedSource"] != request["typedSource"]):
    raise RuntimeError("Inspect the latest checkpoint before continuing.")
```

### CLI and MCP

Use `workspace chat artifact` with `--chat C` for a Chat or `project artifact` with `--project P` for a Project. Read the source first and build `reviewed-edit.json` from the reviewed response.

| Request field | Value |
| --- | --- |
| `requestId` | Fresh UUID for this edit |
| `expectedVersionId` | `versionId` |
| `expectedSourceRevision` | `sourceRevisionId` |
| `expectedAudienceRevision` | `audienceRevision` |
| `typedSource` | Complete edited snapshot |

```sh
playbooks project artifact source --workspace W --project P --artifact A --json
```

After approval, save and compare the returned source revision and edited text with a fresh read.

```sh
playbooks project artifact revise --workspace W --project P --artifact A --data - --yes --json < reviewed-edit.json
playbooks project artifact source --workspace W --project P --artifact A --json
playbooks project artifact versions --workspace W --project P --artifact A --json
```

MCP exposes `playbooks_workspace_chat_artifact_source` and `playbooks_project_artifact_source` in `core`. Send the same body as `data` to the matching `_revise` tool with `confirm: true` alongside it. If fields are masked, use Studio to preserve them.

An unchanged submission is rejected. For an uncertain response, inspect the latest checkpoint before retrying. Reuse the request ID only with the identical body.

### Inspect a saved version

Use `versions` to find the version ID. Pass it to `open` for isolated viewing information, `preview` for HTML and checksum, or `export` and `download` for bytes. CLI and MCP return `data.contentBase64`. Use a direct client for large files because MCP limits output to 8 MiB.

For registration or preparation from saved files, pass a numeric `origin.conversationId` and the numeric `origin.chatId` or `origin.projectId`. `register` requires an exact editing source or source receipt. `prepare` takes a saved editing source revision, entry point, and dependency paths. Use `update(artifactId, { name, description, activityConversationId })` for metadata.

## Copy a Source

Use `workspace.chats.sources(chatId)` or `project.sources` to work with Sources. Select an exact version using both `version` and `conversationId`. Source previews and downloads return bytes. To copy a Source, read `copyTarget(sourceId, selection)` and use the returned revision with your destination path in `copyToFileSystem(sourceId, { ...selection, revision, path })`. Project copies also require `expectedBranchId` from the target's `branchId`.

For Python, select the Source and originating conversation from `project.sources.list()`. Review the destination and path before copying.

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

Use the `workspace chat` or `project` prefix with the owning resource UUID. List supplied inputs with `sources`. Use `workspace chat source` or `project source get` to inspect one. Source inspection, preview, download, and copying require `--source`, `--version`, and `--conversation` from the Source list. Run `source copy-target` before `source copy-to-file-system` and submit the returned revision and a new destination path in `--data`. Project copies also require the returned `branchId` as `expectedBranchId`.

In MCP, enable `workspace` or `project` for the owner. `playbooks_project_source_get` reads a supplied Source. `playbooks_project_source` addresses Git source control.

## Managed Files and Project source

Use managed Files for private context. Set the expected revision to null for a new File and supply its current revision for a replacement. Use a safe relative name and keep each File within the 20 MiB limit. Replace `FILE_ID` with the uploaded File's ID.

```ts
await project.files.upload({
  name: 'background/overview.txt',
  content: new Blob(['Project background'], { type: 'text/plain' }),
  expectedRevision: null,
});

const bytes = await project.files.download('FILE_ID');
const archive = await project.source.export();
```

```python
project.files.upload(
    name="background/overview.txt",
    content=b"Project background",
    expected_revision=None,
)
content = project.files.download("FILE_ID")
archive = project.source.export()
```

The SDK returns bytes. Your application handles local paths. `project.source.export()` retrieves the Project archive. Importing it through `project.source.import(...)` or Python's `project.source.import_(...)` replaces Project source. Review the destination before importing.
