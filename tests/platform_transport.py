"""Exercise both Python transports against the scoped Workspace contract."""

import asyncio
import inspect
import json
from unittest.mock import patch

import httpx

from playbooks_sdk import AsyncPlaybooksSDK, PlaybooksSDK

proposal = {"kind": "package", "manifest": {"key": "calendar"}}
sample = {"operation": "list", "input": {}}
submission = {"proposal": proposal, "digest": "reviewed", "signature": "signed"}
target = {"uuid": "package-one", "digest": "reviewed"}
install = {**target, "action": "install", "previous": None}
preview = {**target, **sample, "requestId": "request-one"}
confirmed = {**preview, "confirmation": "exact-preview"}
change = {
    "action": "update",
    "expectedRevision": 3,
    "changes": {"targetConversationUuid": None},
}
schedule = {
    "name": "Agenda",
    "instructions": "Prepare an agenda",
    "targetConversationUuid": "thread",
}
requests = []


def handle(request):
    assert request.headers["workspace"] == "workspace-one"
    body = json.loads(request.content) if request.content else None
    requests.append((request.method, request.url.raw_path.decode(), body))
    if request.method == "DELETE":
        return httpx.Response(204)
    if request.url.path.endswith("/verify"):
        data = {"verified": False, "tasks": {"verification": {"type": "TXT"}}}
    elif request.url.path == "/projects/project-one":
        data = {"uuid": "project-one"}
    elif request.method == "GET":
        data = [{"id": 12}]
    else:
        data = {"uuid": "agenda", "digest": "reviewed"}
    return httpx.Response(200, json={"data": data})


async def resolve(value):
    return await value if inspect.isawaitable(value) else value


async def exercise(client):
    workspace = client.workspaces.reference("workspace-one")
    await resolve(workspace.connectors.list(purpose="service_provider"))
    await resolve(workspace.connectors.list(service_target="operator.channels"))
    account = workspace.connectors.shared("slack", 12)
    await resolve(account.remove_conversation_binding(17, 4))
    packages = workspace.connector_packages
    assert await resolve(packages.sources("calendar")) == [{"id": 12}]
    assert await resolve(packages.list()) == [{"id": 12}]
    assert (await resolve(packages.preview(proposal)))["digest"] == "reviewed"
    await resolve(packages.preview(proposal, sample))
    await resolve(packages.submit(submission))
    await resolve(packages.manage(install))
    await resolve(packages.execute(preview))
    await resolve(packages.execute(confirmed))
    assert await resolve(packages.receipts("calendar")) == [{"id": 12}]
    domain = await resolve(workspace.domains.verify("domain-one"))
    assert not domain["verified"] and domain["tasks"]["verification"]["type"] == "TXT"
    await resolve(
        workspace.chat_schedules.list(origin_conversation_id="origin", conversation_only=True)
    )
    await resolve(workspace.chat_schedules.update("agenda", change))
    project = await resolve(workspace.projects.get("project-one"))
    await resolve(project.schedules.create(schedule))


async def main():
    transport = httpx.MockTransport(handle)
    options = {"api_key": "test-key", "base_url": "http://localhost:9140"}
    sync_client = httpx.Client
    async_client = httpx.AsyncClient
    with (
        patch(
            "httpx.Client",
            side_effect=lambda **kw: sync_client(transport=transport, **kw),
        ),
        PlaybooksSDK(**options) as client,
    ):
        await exercise(client)
    with patch(
        "httpx.AsyncClient",
        side_effect=lambda **kw: async_client(transport=transport, **kw),
    ):
        async with AsyncPlaybooksSDK(**options) as client:
            await exercise(client)


asyncio.run(main())
assert (
    requests
    == [
        ("GET", "/connectors?purpose=service_provider", None),
        ("GET", "/connectors?serviceTarget=operator.channels", None),
        (
            "DELETE",
            "/connectors/slack/12/conversation-bindings/17?bindingRevision=4",
            None,
        ),
        ("GET", "/connector-packages/sources?key=calendar", None),
        ("GET", "/connector-packages", None),
        ("POST", "/connector-packages/preview", proposal),
        (
            "POST",
            "/connector-packages/preview",
            {"proposal": proposal, "sample": sample},
        ),
        ("POST", "/connector-packages/submit", submission),
        ("POST", "/connector-packages/manage", install),
        ("POST", "/connector-packages/execute", preview),
        ("POST", "/connector-packages/execute", confirmed),
        ("GET", "/connector-packages/receipts?key=calendar", None),
        ("POST", "/domains/domain-one/verify", {}),
        (
            "GET",
            "/chats/schedules?originConversationId=origin&conversationOnly=true",
            None,
        ),
        ("PUT", "/chats/schedules/agenda", change),
        ("GET", "/projects/project-one", None),
        ("POST", "/projects/project-one/schedules", schedule),
    ]
    * 2
), requests
