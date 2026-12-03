import assert from "node:assert/strict";
import test from "node:test";

import {
  managedAgentRuntime,
  PlaybooksSDK,
} from "../packages/sdk/dist/index.js";

test("SDK no longer exposes standalone Agent discovery or creation", () => {
  const sdk = new PlaybooksSDK({
    baseUrl: "http://localhost:9140",
    apiKey: "authorized-fixture",
  });
  assert.equal("agents" in sdk.workspaces.reference("workspace-one"), false);
  assert.throws(
    () => sdk.resourceSharing("workspace-one", "agents" as never, "agent-one"),
    /chats or projects/,
  );
  assert.throws(
    () => sdk.templates.list({ kind: "agent" as never }),
    /current Template kind/,
  );
});

test("Worker operations retain exact Workspace and conversation scope", async (t) => {
  const calls: Array<{
    path: string;
    method: string;
    query: string | null;
    body: unknown;
  }> = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    const target = new URL(url);
    assert.equal(
      new Headers(options.headers).get("workspace"),
      "workspace-one",
    );
    const method = options.method || "GET";
    calls.push({
      path: target.pathname,
      method,
      query: target.searchParams.get("conversationId"),
      body: options.body ? JSON.parse(String(options.body)) : null,
    });
    return Response.json({
      data: method === "GET" ? [] : { uuid: "worker-one" },
    });
  });
  const workspace = new PlaybooksSDK({
    baseUrl: "http://localhost:8000",
    apiKey: "controlled",
  }).workspaces.reference("workspace-one");
  const chat = workspace.chats.workers("chat-one");
  assert(!("subagents" in chat));
  await chat.list({ conversationId: 31 });
  await chat.create({
    conversationId: 31,
    idempotencyKey: "worker-key",
    name: "Research",
  });
  await chat.cancelTask("worker-one", "task-one", 32);
  assert.deepEqual(calls, [
    { path: "/chats/chat-one/workers", method: "GET", query: "31", body: null },
    {
      path: "/chats/chat-one/workers",
      method: "POST",
      query: null,
      body: {
        conversationId: 31,
        idempotencyKey: "worker-key",
        name: "Research",
      },
    },
    {
      path: "/chats/chat-one/workers/worker-one/tasks/task-one/cancel",
      method: "POST",
      query: null,
      body: { conversationId: 32 },
    },
  ]);
});

test("Managed runtime subject, result, retry, and attachment requests are scoped to one caller", async (t) => {
  const requests: {
    path: string;
    headers: Headers;
    method: string | undefined;
    data: unknown;
  }[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    requests.push({
      path: url.pathname,
      headers: new Headers(options.headers),
      method: options.method,
      data: options.body ? JSON.parse(String(options.body)) : null,
    });
    if (url.pathname.endsWith("/download"))
      return new Response("owner attachment");
    if (url.pathname.endsWith("/executions/55"))
      return Response.json({
        data: { id: 55, status: "completed", payer: { workspaceId: 717 } },
      });
    return Response.json({ data: { execution: { id: 55 } } });
  });
  const options = {
    baseUrl: "http://localhost:9140",
    apiKey: "pb_agt_test_fixture",
  };
  assert.throws(
    () => managedAgentRuntime({ ...options, subject: "" }, "managed-agent"),
    /subject/,
  );
  assert.throws(
    () =>
      managedAgentRuntime(
        { ...options, apiKey: "pb_app_test_fixture", subject: "customer:one" },
        "managed-agent",
      ),
    /credential/,
  );
  const a = managedAgentRuntime(
    { ...options, subject: "customer:one" },
    "managed-agent",
  );
  const b = managedAgentRuntime(
    { ...options, subject: "customer:two" },
    "managed-agent",
  );
  assert.equal("workers" in a, false);
  const operationGrant = {
    capability: "commerce-bigcommerce-orders",
    operation: "get_order",
    args: { orderId: "123", customerId: "456" },
  };
  const payload = {
    text: "Read my order.",
    operationGrant,
    idempotencyKey: "acceptance-key",
  };
  await a.send("own-conversation", payload);
  await b.send("other-conversation", payload);
  assert.equal((await a.execution(55)).toJSON().status, "completed");
  await a.retry("own-conversation", 55);
  await a.continueFunding("own-conversation", 56, 2);
  await a.uploadAttachment("own-conversation", {
    name: "order.txt",
    mimeType: "text/plain",
    bytes: Buffer.from("fixture"),
    idempotencyKey: "upload-key",
  });
  assert.equal(
    (await a.attachment("own-conversation", 2)).toString(),
    "owner attachment",
  );
  assert.deepEqual(
    requests.map((request) => request.path),
    [
      "/agents/managed-agent/conversations/own-conversation/messages",
      "/agents/managed-agent/conversations/other-conversation/messages",
      "/agents/managed-agent/executions/55",
      "/agents/managed-agent/conversations/own-conversation/executions/55/retry",
      "/agents/managed-agent/conversations/own-conversation/executions/56/continue",
      "/agents/managed-agent/conversations/own-conversation/attachments/uploads",
      "/agents/managed-agent/conversations/own-conversation/attachments/2/download",
    ],
  );
  assert.deepEqual(
    requests.map((request) => request.headers.get("Playbooks-Agent-Subject")),
    [
      "customer:one",
      "customer:two",
      "customer:one",
      "customer:one",
      "customer:one",
      "customer:one",
      "customer:one",
    ],
  );
  assert.equal(requests[0].headers.get("Idempotency-Key"), "acceptance-key");
  assert.deepEqual(requests[0].data, { text: payload.text, operationGrant });
  assert.deepEqual(requests[4].data, { dispatchGeneration: 2 });
  assert.equal(requests[5].headers.get("Idempotency-Key"), "upload-key");
  assert.deepEqual(requests[5].data, {
    name: "order.txt",
    mimeType: "text/plain",
    contentBase64: "Zml4dHVyZQ==",
  });
});

test("Site Agent settings override and restore only the selected environment", async (t) => {
  const draftPath = "/sites/site-one/agents/agent-one/mcp-bindings";
  const settingsPath = "/sites/site-one/agents/agent-one";
  const releasedRevision = 11;
  let settingsRevision = 0;
  let enabled = true;
  let bindings: { capability: string; connectorId: number }[] = [];
  const mutations: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    const target = new URL(url);
    assert.equal(
      new Headers(options.headers).get("workspace"),
      "workspace-one",
    );
    if (target.pathname === "/workspace")
      return Response.json({ data: { uuid: "workspace-one" } });
    if (target.pathname === "/sites/site-one")
      return Response.json({ data: { uuid: "site-one" } });
    if (target.pathname === draftPath) {
      assert.equal(target.searchParams.get("preparation"), "draft");
      return Response.json({
        data: {
          sourceRevision: 15,
          settingsRevision,
          requirements: [],
          options: [],
        },
      });
    }
    assert.equal(target.pathname, settingsPath);
    if (options.method === "PATCH") {
      const body = JSON.parse(String(options.body));
      if (body.expectedRevision !== settingsRevision)
        return Response.json(
          { error: { description: "Site Agent settings changed." } },
          { status: 409 },
        );
      mutations.push(body);
      if (body.preparation === "draft") {
        assert.equal(body.expectedSourceRevision, 15);
        settingsRevision++;
        return Response.json({
          data: { sourceRevision: 15, settingsRevision },
        });
      }
      if (body.enabled !== undefined) enabled = body.enabled;
      if (body.bindings) bindings = body.bindings;
      settingsRevision++;
    }
    return Response.json({
      data: {
        uuid: "agent-one",
        revision: releasedRevision,
        settingsRevision,
        enabled,
        bindings,
      },
    });
  });

  const sdk = new PlaybooksSDK({
    baseUrl: "http://localhost:9140",
    apiKey: "authorized-fixture",
  });
  const site = await (
    await sdk.workspaces.get("workspace-one")
  ).sites.get("site-one");
  const before = (await site.agents.get("agent-one")).toJSON();
  const override = {
    capability: "commerce-bigcommerce-orders",
    connectorId: 22,
  };
  await site.agents.update("agent-one", {
    expectedRevision: Number(before.settingsRevision),
    enabled: false,
    bindings: [override],
  });
  const changed = (await site.agents.get("agent-one")).toJSON();
  assert.equal(changed.revision, releasedRevision);
  assert.equal(changed.settingsRevision, 1);
  assert.equal(changed.enabled, false);
  assert.deepEqual(changed.bindings, [override]);
  await site.agents.update("agent-one", {
    expectedRevision: Number(changed.settingsRevision),
    enabled: true,
    bindings: [],
  });
  await assert.rejects(
    site.agents.update("agent-one", {
      expectedRevision: Number(changed.settingsRevision),
      bindings: [override],
    }),
    { status: 409 },
  );
  const restored = (await site.agents.get("agent-one")).toJSON();
  assert.equal(restored.revision, releasedRevision);
  assert.equal(restored.settingsRevision, 2);
  assert.equal(restored.enabled, true);
  assert.deepEqual(restored.bindings, []);
  const draft = (
    await site.agents.mcpBindings("agent-one", { preparation: "draft" })
  ).toJSON();
  assert.equal(draft.sourceRevision, 15);
  await site.agents.update("agent-one", {
    preparation: "draft",
    expectedRevision: Number(draft.settingsRevision),
    expectedSourceRevision: Number(draft.sourceRevision),
    mcpBindings: [
      {
        requirement: "Orders",
        source: "approved-profile",
        operations: ["get_order"],
      },
    ],
  });
  assert.deepEqual(mutations, [
    { expectedRevision: 0, enabled: false, bindings: [override] },
    { expectedRevision: 1, enabled: true, bindings: [] },
    {
      preparation: "draft",
      expectedRevision: 2,
      expectedSourceRevision: 15,
      mcpBindings: [
        {
          requirement: "Orders",
          source: "approved-profile",
          operations: ["get_order"],
        },
      ],
    },
  ]);
});
