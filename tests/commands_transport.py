"""Exercise Python Command SDK transport without credentials or network access."""

import asyncio
import json
from unittest.mock import patch

import httpx
from playbooks_sdk import AsyncPlaybooksSDK, PlaybooksSDK

definition = {
    "schemaVersion": 1,
    "kind": "command",
    "name": "Review a launch brief",
    "slug": "review-launch-brief",
    "description": "Identify missing decisions.",
    "instructions": "Review the attached brief.",
    "configuration": {"files": [{"key": "brief", "name": "Launch brief"}]},
}
payload = {"definition": definition, "bindings": {"brief": "file-one"}}
requests = []


def handle(request):
    assert request.headers["workspace"] == "workspace-one"
    body = json.loads(request.content) if request.content else None
    requests.append((request.method, request.url.path, body))
    response = {
        "/commands/validate": {"valid": True, "issues": [], "requirements": []},
        "/commands/import": {"uuid": "command-one", "revision": "revision-one"},
        "/commands/command-one/export": definition,
    }[request.url.path]
    return httpx.Response(200, json={"data": response})


transport = httpx.MockTransport(handle)
options = {"api_key": "test-key", "base_url": "http://localhost:9140"}
sync_client = httpx.Client
async_client = httpx.AsyncClient
with (
    patch(
        "httpx.Client",
        side_effect=lambda **kwargs: sync_client(transport=transport, **kwargs),
    ),
    PlaybooksSDK(**options) as client,
):
    commands = client.workspaces.reference("workspace-one").commands
    assert commands.validate(payload)["valid"]
    assert commands.import_definition(payload)["uuid"] == "command-one"
    assert commands.export_definition("command-one") == definition


async def async_checks():
    with patch(
        "httpx.AsyncClient",
        side_effect=lambda **kwargs: async_client(transport=transport, **kwargs),
    ):
        async with AsyncPlaybooksSDK(**options) as client:
            commands = client.workspaces.reference("workspace-one").commands
            assert (await commands.validate(payload))["valid"]
            assert (await commands.import_definition(payload))["uuid"] == "command-one"
            assert await commands.export_definition("command-one") == definition


asyncio.run(async_checks())
assert (
    requests
    == [
        ("POST", "/commands/validate", payload),
        ("POST", "/commands/import", payload),
        ("GET", "/commands/command-one/export", None),
    ]
    * 2
)
