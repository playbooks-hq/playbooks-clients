"""Exercise both Python transports against the scoped Workspace contract."""

import asyncio
import inspect
import json
from unittest.mock import patch

import httpx

from playbooks_sdk import (
    AsyncPlaybooksSDK,
    ConnectorCardCollectionTransform,
    ConnectorProposal,
    ConnectorReadCardOptions,
    PlaybooksError,
    PlaybooksSDK,
)

card_options: ConnectorReadCardOptions = {
    "visualization": {
        "views": ["bar", "table"],
        "labelColumn": 0,
        "valueColumn": 1,
        "summary": "last",
        "showChange": False,
        "unit": {"source": "result", "field": "unit"},
        "ranges": [1, 2],
        "xAxis": "time",
        "gapAfterMs": 86_400_000,
    },
    "actions": ["expand", "download", "source"],
    "attribution": "Daily totals from the shipping desk.",
    "sourceLink": {"host": "packing.example", "path": ["reports", {"field": "reportId"}]},
}
packing_transform: ConnectorCardCollectionTransform = {
    "rows": "parallel",
    "cells": [{"column": 0, "kind": "unixTime", "unit": "seconds"}],
    "sort": {"column": 0, "direction": "asc"},
    "window": {"position": "tail", "count": 2},
}
packing_card = {
    "version": 1,
    "template": "table",
    "title": "Packing totals",
    "fallback": "Packing totals are unavailable.",
    "blocks": [
        {
            "kind": "collection",
            "source": "result",
            "field": "totals",
            "layout": "table",
            "limit": 2,
            "columns": [
                {"label": "Day", "property": "day", "type": "timestamp"},
                {"label": "Packed", "property": "packed", "type": "number"},
            ],
            "transform": packing_transform,
        }
    ],
    **card_options,
}
proposal: ConnectorProposal = {
    "kind": "package",
    "manifest": {
        "format": 1,
        "key": "packing-progress",
        "version": "1.0.0",
        "audience": "private",
        "name": "Packing progress",
        "description": "Review how many boxes each team has packed.",
        "operations": ["list"],
        "http": {
            "host": "packing.example",
            "authentication": "none",
            "routes": {
                "list": {
                    "method": "GET",
                    "effect": "read",
                    "path": "/totals",
                    "presentation": {
                        "running": "Checking packing totals",
                        "completed": "Checked packing totals",
                        "icon": "box",
                        "card": packing_card,
                    },
                },
            },
        },
    },
}
sample = {"operation": "list", "input": {}}
preview_sample = {
    **sample,
    "result": {
        "unit": "boxes",
        "reportId": "daily-2026-10-30",
        "totals": {"day": [1_793_318_400, 1_793_404_800], "packed": [24, 32]},
    },
}
resolved_card = {
    **{key: value for key, value in packing_card.items() if key != "sourceLink"},
    "visualization": {**card_options["visualization"], "unit": "boxes"},
    "blocks": [
        {
            "kind": "table",
            "columns": ["Day", "Packed"],
            "columnTypes": ["timestamp", "number"],
            "rows": [["2026-10-30T00:00:00.000Z", "24"], ["2026-10-31T00:00:00.000Z", "32"]],
        }
    ],
}
validation = {
    "kind": "validation",
    "evidence": "static",
    "status": "failed",
    "digest": None,
    "sourceRevision": None,
    "diagnostics": [
        {
            "code": "route_source_host_mismatch",
            "area": "route",
            "reason": "Use the reviewed HTTP adapter host for the card source link.",
            "field": "/manifest/http/routes/*/presentation/card/sourceLink/host",
            "operation": "list",
            "route": "list",
        }
    ],
    "samples": [],
}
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
    if request.url.path == "/connector-packages/preview" and body.get("validate"):
        data = validation
        if body.get("samples"):
            data = {
                **validation,
                "status": "passed",
                "digest": "a" * 64,
                "diagnostics": [],
                "samples": [
                    {
                        "index": 0,
                        "evidence": "inert_sample",
                        "status": "unavailable",
                        "code": "sample_unavailable",
                    }
                ],
            }
    elif request.url.path == "/connector-packages/preview" and body.get("sample"):
        data = {"sample": {**preview_sample, "card": resolved_card}}
    elif request.url.path.endswith("/verify"):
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
    response = await resolve(packages.preview(proposal, preview_sample))
    assert response["sample"]["card"] == resolved_card
    assert await resolve(packages.validate(proposal)) == validation
    report = await resolve(packages.validate(proposal, [sample]))
    assert report["status"] == "passed" and report["samples"][0]["status"] == "unavailable"
    for count, status in ((7, 422), (2, 502)):
        try:
            await resolve(packages.validate(proposal, [sample] * count))
        except PlaybooksError as error:
            assert error.status == status
        else:
            raise AssertionError("Expected rejection of excess or missing sample results")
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
            {"proposal": proposal, "sample": preview_sample},
        ),
        ("POST", "/connector-packages/preview", {"validate": True, "proposal": proposal}),
        *[
            (
                "POST",
                "/connector-packages/preview",
                {"validate": True, "proposal": proposal, "samples": [sample] * count},
            )
            for count in (1, 2)
        ],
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
