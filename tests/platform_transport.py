"""Exercise both Python transports against the scoped Workspace contract."""

import asyncio
import inspect
import json
from unittest.mock import patch

import httpx
from playbooks_sdk import (
    AsyncPlaybooksSDK,
    PlaybooksError,
    PlaybooksSDK,
    PluginCardCollectionTransform,
    PluginHttpMapping,
    PluginProposal,
    PluginReadCardOptions,
    PluginToolDescriptor,
    plugin_source_proposal,
)

card_options: PluginReadCardOptions = {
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
    "sourceLink": {
        "host": "packing.example",
        "path": ["reports", {"field": "reportId"}],
    },
}
packing_transform: PluginCardCollectionTransform = {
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
proposal: PluginProposal = {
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
write_tool: PluginToolDescriptor = {
    "id": "packing-progress/update_report",
    "operation": "update_report",
    "name": "Update packing report",
    "description": "Update an existing packing report.",
    "consumers": ["project_operator"],
    "effect": "standard",
    "access": {
        "authentication": "apiKey",
        "scopeBasis": "plugin_declaration",
        "scopes": [],
        "connectionRequired": True,
        "connectionScope": "workspace",
        "assignmentScope": "project",
    },
    "approval": {"mode": "consumer_policy", "consequential": False},
    "verification": {
        "method": "provider_acknowledgment",
        "independentRecovery": False,
        "acknowledgement": "observed_after_submission",
        "liveAcceptance": "not_established",
        "writeEvidence": {
            "registration": {
                "executor": "workspace_adapter",
                "readbackPlan": False,
                "interruptedObserver": False,
            },
            "immediate": {
                "response": "observed_after_submission",
                "verification": "adapter_readback",
            },
            "interruptedRecovery": {"mode": "none"},
            "conditionalCallback": "none",
            "retryUncertain": False,
        },
    },
}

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
            "rows": [
                ["2026-10-30T00:00:00.000Z", "24"],
                ["2026-10-31T00:00:00.000Z", "32"],
            ],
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
connection = {
    "connectionId": "18c38157-2330-4db6-a404-ddc1114f7ae5",
    "revision": "fa0fc982-4fea-428e-8998-2500d2008dd9",
    "name": "Packing reports",
    "chat": False,
}
installed = {
    **target,
    "key": "calendar",
    "state": "published",
    "installed": True,
    "connections": [connection],
    "previous": target["uuid"],
    "eligible": True,
    "changed": [],
    "added": [],
    "removed": [],
    "mine": False,
}
preview = {
    **target,
    **sample,
    "requestId": "request-one",
    "connectionId": connection["connectionId"],
    "revision": connection["revision"],
}
confirmed = {**preview, "confirmation": "exact-preview"}
legacy_receipt = {
    **target,
    "requestId": "legacy-request",
    "key": "calendar",
    "version": "1.0.0",
    "operation": "list",
    "createdAt": "2026-10-30T00:00:00.000Z",
    "state": "acknowledged",
    "effect": "read",
}
receipt_history = [
    {
        **legacy_receipt,
        "requestId": "attributed-request",
        "connectionId": "-42",
        "connectionName": "Packing reports at dispatch",
        "revision": "opaque-authored-revision",
    },
    legacy_receipt,
]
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
source = {
    "status": "active",
    "key": "calendar",
    "name": "Calendar",
    "sourceRevision": "b" * 64,
    "operations": [
        {"name": "list", "routes": ["chat", "application/application_gateway"]},
        {"name": "disabled", "routes": []},
    ],
}
publisher = {
    "organization": "Packing Desk",
    "domain": "packing.example",
    "support": "support@packing.example",
    "publicKey": "z" * 43,
}
official = plugin_source_proposal(
    source,
    version="2.0.0",
    description="Review packing calendars.",
    publisher=publisher,
    operations=["list"],
    trusted={"consumers": {"list": ["application"]}},
)
assert official == {
    "kind": "package",
    "manifest": {
        "format": 1,
        "key": source["key"],
        "name": source["name"],
        "sourceRevision": source["sourceRevision"],
        "version": "2.0.0",
        "audience": "official",
        "description": "Review packing calendars.",
        "operations": ["list"],
        "publisher": publisher,
        "trusted": {"consumers": {"list": ["application"]}},
    },
}
try:
    plugin_source_proposal(
        source,
        version="2.0.0",
        description="Review packing calendars.",
        publisher=publisher,
        operations=["disabled"],
    )
except PlaybooksError as error:
    assert error.status == 422
else:
    raise AssertionError("An unrouted source operation should be rejected")
mapping: PluginHttpMapping = {
    "request": {"cursor": "page_token"},
    "response": {"reports": ["data", "reports"]},
    "pagination": {"inputField": "cursor", "resultPath": ["paging", "next"]},
}
mapped: PluginProposal = {
    "kind": "package",
    "manifest": {
        "format": 1,
        "key": "inventory-catalog",
        "version": "1.0.0",
        "name": "Inventory Catalog",
        "description": "Review inventory.",
        "audience": "private",
        "operations": ["list"],
        "http": {
            "host": "inventory.example",
            "authentication": "none",
            "routes": {
                "list": {
                    "path": "/reports",
                    "method": "GET",
                    "effect": "read",
                    "fields": ["cursor"],
                    "mapping": mapping,
                },
            },
        },
    },
}
consumer_changes = [
    {"operation": "list", "added": ["application"], "removed": ["chat"]}
]
reviewed_pin = {"uuid": target["uuid"], "digest": target["digest"]}
project_selection = {
    "revision": "project-revision",
    "projectOperatorRelease": reviewed_pin,
}
site_selection = {"revision": "site-revision", "applicationRelease": None}
agent_bindings = [
    {"capability": "calendar", "pluginId": 12, "agentRelease": reviewed_pin}
]
requests = []


def handle(request):
    assert request.headers["workspace"] == "workspace-one"
    body = json.loads(request.content) if request.content else None
    requests.append((request.method, request.url.raw_path.decode(), body))
    if request.method == "DELETE":
        return httpx.Response(204)
    if request.url.path == "/plugin-packages" and request.method == "GET":
        data = [installed]
    elif request.url.path == "/plugin-packages/sources":
        data = [source]
    elif request.url.path == "/plugin-packages/receipts":
        data = receipt_history
    elif request.url.path == "/plugin-packages/preview" and body.get("validate"):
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
    elif request.url.path == "/plugin-packages/preview" and body.get("sample"):
        data = {"sample": {**preview_sample, "card": resolved_card}}
    elif request.url.path == "/plugin-packages/preview" and body == official:
        data = {
            "revision": source["sourceRevision"],
            "consumerChanges": consumer_changes,
            "tools": [write_tool],
        }
    elif request.url.path == "/plugin-packages/preview" and body == mapped:
        data = {"permissions": [{"mapping": mapping}]}
    elif request.url.path.endswith("/verify"):
        data = {"verified": False, "tasks": {"verification": {"type": "TXT"}}}
    elif request.url.path in {"/projects/project-one", "/sites/site-one"}:
        data = {"uuid": request.url.path.rsplit("/", 1)[-1]}
    elif request.method == "GET":
        data = [{"id": 12}]
    else:
        data = {"uuid": "agenda", "digest": "reviewed"}
    return httpx.Response(200, json={"data": data})


async def resolve(value):
    return await value if inspect.isawaitable(value) else value


async def exercise(client):
    workspace = client.workspaces.reference("workspace-one")
    await resolve(workspace.connections.list(purpose="service_provider"))
    await resolve(workspace.connections.list(service_target="operator.channels"))
    account = workspace.connections.shared("slack", 12)
    await resolve(account.remove_conversation_binding(17, 4))
    packages = workspace.plugin_packages
    assert await resolve(packages.sources("calendar")) == [source]
    assert await resolve(packages.list()) == [installed]
    assert (await resolve(packages.preview(proposal)))["digest"] == "reviewed"
    response = await resolve(packages.preview(proposal, preview_sample))
    assert response["sample"]["card"] == resolved_card
    reviewed = await resolve(packages.preview(official))
    assert reviewed["consumerChanges"] == consumer_changes
    assert reviewed["tools"] == [write_tool]
    assert (await resolve(packages.preview(mapped)))["permissions"][0][
        "mapping"
    ] == mapping
    assert await resolve(packages.validate(proposal)) == validation
    report = await resolve(packages.validate(proposal, [sample]))
    assert (
        report["status"] == "passed" and report["samples"][0]["status"] == "unavailable"
    )
    for count, status in ((7, 422), (2, 502)):
        try:
            await resolve(packages.validate(proposal, [sample] * count))
        except PlaybooksError as error:
            assert error.status == status
        else:
            raise AssertionError(
                "Expected rejection of excess or missing sample results"
            )
    await resolve(packages.submit(submission))
    await resolve(packages.manage(install))
    await resolve(packages.execute(preview))
    await resolve(packages.execute(confirmed))
    assert await resolve(packages.receipts("calendar")) == receipt_history
    domain = await resolve(workspace.domains.verify("domain-one"))
    assert not domain["verified"] and domain["tasks"]["verification"]["type"] == "TXT"
    await resolve(
        workspace.chat_schedules.list(
            origin_conversation_id="origin", conversation_only=True
        )
    )
    await resolve(workspace.chat_schedules.update("agenda", change))
    project = await resolve(workspace.projects.get("project-one"))
    await resolve(project.schedules.create(schedule))
    await resolve(project.plugins.update(12, project_selection))
    await resolve(
        project.agents.update(
            "agent-one", {"expectedRevision": 3, "bindings": agent_bindings}
        )
    )
    site = await resolve(workspace.sites.get("site-one"))
    await resolve(site.update_connection(18, site_selection))
    await resolve(
        site.agents.update("agent-one", expected_revision=4, bindings=agent_bindings)
    )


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
        ("GET", "/plugins?purpose=service_provider", None),
        ("GET", "/plugins?serviceTarget=operator.channels", None),
        (
            "DELETE",
            "/plugins/slack/12/conversation-bindings/17?bindingRevision=4",
            None,
        ),
        ("GET", "/plugin-packages/sources?key=calendar", None),
        ("GET", "/plugin-packages", None),
        ("POST", "/plugin-packages/preview", proposal),
        (
            "POST",
            "/plugin-packages/preview",
            {"proposal": proposal, "sample": preview_sample},
        ),
        ("POST", "/plugin-packages/preview", official),
        ("POST", "/plugin-packages/preview", mapped),
        ("POST", "/plugin-packages/preview", {"validate": True, "proposal": proposal}),
        *[
            (
                "POST",
                "/plugin-packages/preview",
                {"validate": True, "proposal": proposal, "samples": [sample] * count},
            )
            for count in (1, 2)
        ],
        ("POST", "/plugin-packages/submit", submission),
        ("POST", "/plugin-packages/manage", install),
        ("POST", "/plugin-packages/execute", preview),
        ("POST", "/plugin-packages/execute", confirmed),
        ("GET", "/plugin-packages/receipts?key=calendar", None),
        ("POST", "/domains/domain-one/verify", {}),
        (
            "GET",
            "/chats/schedules?originConversationId=origin&conversationOnly=true",
            None,
        ),
        ("PUT", "/chats/schedules/agenda", change),
        ("GET", "/projects/project-one", None),
        ("POST", "/projects/project-one/schedules", schedule),
        ("PUT", "/projects/project-one/plugins/12", project_selection),
        (
            "PATCH",
            "/projects/project-one/agents/agent-one",
            {"expectedRevision": 3, "bindings": agent_bindings},
        ),
        ("GET", "/sites/site-one", None),
        ("PUT", "/sites/site-one/connections/18", site_selection),
        (
            "PATCH",
            "/sites/site-one/agents/agent-one",
            {"expectedRevision": 4, "bindings": agent_bindings},
        ),
    ]
    * 2
), requests
