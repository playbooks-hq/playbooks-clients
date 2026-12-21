# Playbooks Python SDK

Use `playbooks-sdk` to automate work in Playbooks. Start with a script that lists your Workspaces, then inventory Projects, edit a guide or ask an Operator to check the schedule.

[Quick start](#quick-start) · [Projects](#list-projects-and-chats) · [Files](#update-an-event-guide) · [Artifacts](#edit-a-document) · [Operators](#ask-an-operator) · [Async](#use-asyncio) · [Troubleshooting](#troubleshooting)

## Installation

Use Python 3.11 or newer. For an unpublished build, follow the [local setup instructions](https://github.com/playbooks-hq/playbooks-clients/blob/main/CONTRIBUTING.md#try-a-local-build). Once 2.0.0 is published, install it in your virtual environment.

```sh
python -m pip install playbooks-sdk==2.0.0
```

## Quick start

Create a developer key in **Account settings → Developers**. Set `PLAYBOOKS_API_KEY` in your environment and run this script. You should see the names and IDs of the Workspaces your key can access.

```python
import os

from playbooks_sdk import PlaybooksSDK

with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    for workspace in client.workspaces.list()["data"]:
        print(workspace.name, workspace.uuid)
```

Your script supplies the key explicitly. The SDK leaves saved CLI credentials and Workspace preferences alone. For a custom endpoint, pass `base_url` with the key. Remote endpoints require HTTPS.

## List Projects and Chats

Reuse the imports above. Replace the quoted IDs with your own. Keep resource calls inside the `with` block so the client stays open.

```python
workspace_id = "WORKSPACE_UUID"
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    workspace = client.workspaces.get(workspace_id)
    projects = workspace.projects.list(page=0, page_size=20)
    for project in projects["data"]:
        print(project.name, project.uuid)
    for chat in workspace.chats.list()["data"]:
        print(chat.to_dict().get("name"), chat.uuid)
```

Lists return `data` and optional `meta`. Pages start at zero. Check `meta.get("hasMore")` for another page or pass the returned `nextCursor` unchanged for cursor-based lists.

If you need a new Project, call `workspace.projects.create({"name": "Workshop planner"})` once. To work with a resource directly under a limited key, use `client.workspaces.reference(workspace_id)` without fetching the Workspace.

> **Python names and API fields**
>
> Use `page_size` for a Python argument. Keep API field names such as `dryRun` and `expectedRevision` in dictionaries. Use `resource.to_dict()` for an independent snapshot.

## Import and export Commands

Workspace managers can validate a portable Command definition before creating a new Command. Each reference requires an explicit destination Workspace resource binding. Model bindings use numeric IDs; other bindings use resource IDs.

```python
from playbooks_sdk import CommandDefinitionInput

payload: CommandDefinitionInput = {
    "definition": {
        "schemaVersion": 1,
        "kind": "command",
        "name": "Review a launch brief",
        "slug": "review-launch-brief",
        "description": "Check a launch brief for gaps.",
        "instructions": "Review the launch brief and identify missing decisions.",
    },
}
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    commands = client.workspaces.reference(workspace_id).commands
    review = commands.validate(payload)
    if review["valid"]:
        saved = commands.import_definition(payload)
        print(commands.export_definition(saved["uuid"]))
```

Validation reports issues and required references without saving. Add `bindings` to the payload for definitions with references. Export returns a portable definition. Review it and supply the destination bindings before importing into another Workspace. Import rejects conflicting slash names. The asynchronous SDK exposes the same methods with `await`.

## Update an event guide

The workshop dates changed from October 10–11 to October 16–17. This example reads a small Chat file, checks that the old date appears once and validates the change without saving it.

```python
chat_id = "CHAT_UUID"
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    chats = client.workspaces.reference(workspace_id).chats
    tree = chats.list_files(chat_id)
    page = chats.read_file(chat_id, "index.html", revision=tree.revision)
    old_date = "October 10–11"
    if page.nextOffset is not None or page.content.count(old_date) != 1:
        raise ValueError("Review the complete guide and identify the date to change.")

    edit = {
        "revision": tree.revision,
        "changes": [{
            "operation": "write",
            "path": page.path,
            "content": page.content.replace(old_date, "October 16–17"),
        }],
    }
    review = chats.apply_file_changes(chat_id, {**edit, "dryRun": True})
    print(review["changes"])
```

After reviewing the change, submit the same batch and check the preview at the saved revision.

```python
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    chats = client.workspaces.reference(workspace_id).chats
    saved = chats.apply_file_changes(chat_id, edit)
    preview = chats.preview_file_system(chat_id, {"revision": saved["revision"]})
    print(saved["revision"], "October 16–17" in preview["html"])
```

This edits the Chat's working files. The live Site stays on its current release. Render preview HTML only in a sandbox without credentials.

## Edit a document

For a guide saved as a Doc, find the existing Artifact in its Project or use `workspace.chats.artifacts(chat_id)` for a Chat.

```python
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    workspace = client.workspaces.reference(workspace_id)
    project = workspace.projects.get("PROJECT_UUID")
    for item in project.artifacts.list()["data"]:
        print(item.name, item.artifactId)
```

**Check who can see it.** Read `project.artifacts.source(artifact_id).to_dict()` before editing. A checkpoint can reach existing viewers immediately, including public viewers. Follow the [edit and verification guide](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/content.md#edit-an-existing-artifact) for Docs, Sheets and Custom Artifacts.

## Ask an Operator

Sending a message can consume credits, including in Plan mode. Keep a request key for the submission so you can recover an interrupted request.

```python
from uuid import uuid4

request_key = str(uuid4())
with PlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
    workspace = client.workspaces.reference(workspace_id)
    conversation = workspace.chats.conversation(chat_id)
    message = conversation.messages.create({
        "text": "Review the workshop guide for conflicting dates. Leave the files unchanged.",
        "mode": "plan",
        "idempotencyKey": request_key,
    })
    print(message.id, message.to_dict().get("status"))
```

A message may queue or need clarification. [Follow the selected run](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/operators.md) to verify completion.

## Use asyncio

Use `AsyncPlaybooksSDK` in an async service. Await each network call. Each Workspace keeps its own scope.

```python
import asyncio
import os

from playbooks_sdk import AsyncPlaybooksSDK


async def main() -> None:
    async with AsyncPlaybooksSDK(api_key=os.environ["PLAYBOOKS_API_KEY"]) as client:
        workspace = await client.workspaces.get("WORKSPACE_UUID")
        project = await workspace.projects.get("PROJECT_UUID")
        sites = await project.sites.list()
        for site in sites["data"]:
            print(site.name, site.uuid)


asyncio.run(main())
```

The Project holds development source. The Site owns production. [Review a Site release](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/projects-and-sites.md) with `site.preflight()` before calling `site.releases.create()`.

## Troubleshooting

Catch `PlaybooksError` from `playbooks_sdk` and inspect `status` and `message`. Keep credentials and raw debug data out of logs.

| Problem | What to do |
| --- | --- |
| 401 or 403 | Check the developer key, Workspace and permissions for this operation. |
| 409 during an edit | Read the source and audience again. Reconcile changes before saving. |
| A write timed out | Inspect the resource or run history before retrying. |

The SDK retries selected transient read failures up to twice. It never automatically replays writes.

## Resources and support

[Playbooks Docs](https://www.playbooks.ai/docs) · [SDK overview (Markdown)](https://www.playbooks.ai/docs/sdks/overview.md) · [API reference](https://www.playbooks.ai/reference) · [Workspace and sharing](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/workspace.md) · [TypeScript SDK](https://github.com/playbooks-hq/playbooks-clients/blob/main/packages/sdk/README.md) · [Support](mailto:support@playbooks.ai)
