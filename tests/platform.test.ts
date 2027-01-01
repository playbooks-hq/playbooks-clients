import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { promisify } from "node:util";

import {
  createSiteRuntime,
  PlaybooksError,
  PlaybooksSDK,
} from "../packages/sdk/dist/index.js";

const dailyWindow = {
  start: "09:00",
  end: "17:00",
  timezone: "Europe/Paris",
  minutes: 60,
};
const schedule = {
  name: "Agenda",
  instructions: "Prepare an agenda",
  targetConversationUuid: "thread",
  emailCondition: "off",
} as const;
const chat = {
  ...schedule,
  dailyWindow,
  enabled: false,
  frequency: "interval",
  intervalMinutes: 60,
  idempotencyKey: "agenda-one",
} as const;
const change = {
  action: "update",
  expectedRevision: 3,
  changes: { targetConversationUuid: null },
} as const;
const projectPath = "/projects/project-one";
const testPath = projectPath + "/tests/test-one/execution";
const account = "/plugins/slack/12";
const bindings = account + "/conversation-bindings";
const domain = {
  uuid: "domain-one",
  verified: false,
  tasks: { verification: { type: "TXT" } },
};

// The local API deliberately refuses Workspace metadata reads.
async function fixture(t: TestContext) {
  const requests: unknown[] = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push([
      request.method,
      request.url,
      body ? JSON.parse(body) : null,
    ]);
    const path = request.url!.split("?")[0];
    response.setHeader("Content-Type", "application/json");
    if (
      request.headers.workspace !== "workspace-one" ||
      path === "/workspace"
    ) {
      response.writeHead(403).end("{}");
      return;
    }
    if (request.method === "DELETE") {
      response.writeHead(204).end();
      return;
    }
    const responses: Record<string, unknown> = {
      [account + "/destinations"]: {
        data: [],
        meta: { ready: false, installationRequired: true },
      },
      [bindings]: {
        data: [
          {
            id: 17,
            revision: 4,
            destination: { id: "C123", name: "Launch" },
            resource: { type: "chat", id: "chat-one", name: "Agenda" },
          },
        ],
      },
      [projectPath]: { data: { uuid: "project-one" } },
      [testPath]: {
        data: {
          uuid: "child",
          executionProfile: "test",
          childContext: { parentId: "project-one", testId: "test-one" },
        },
      },
      "/domains/domain-one/verify": { data: domain },
    };
    response.end(
      JSON.stringify(
        responses[path] ?? {
          data: request.method === "GET" ? [] : { uuid: "agenda" },
        },
      ),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const home = mkdtempSync(join(tmpdir(), "clients-platform-"));
  t.after(() => {
    server.close();
    rmSync(home, { recursive: true, force: true });
  });
  const address = server.address();
  assert(address && typeof address !== "string");
  const baseUrl = "http://127.0.0.1:" + address.port;
  const workspace = new PlaybooksSDK({
    baseUrl,
    apiKey: "test-key",
  }).workspaces.reference("workspace-one");
  const cli = async (...args: string[]) => {
    const command = [
      "packages/cli/dist/index.cjs",
      ...args,
      "--workspace",
      "workspace-one",
      "--config",
      join(home, "cli.json"),
    ];
    if (!args.includes("--json"))
      command.unshift(
        "--import",
        "data:text/javascript," +
          encodeURIComponent(
            "Object.defineProperty(process.stdout,'isTTY',{value:true})",
          ),
      );
    const { stdout } = await promisify(execFile)(process.execPath, command, {
      env: {
        HOME: home,
        PATH: process.env.PATH,
        PLAYBOOKS_API_URL: baseUrl,
        PLAYBOOKS_TOKEN: "test-key",
      },
    });
    return stdout;
  };
  return { requests, workspace, cli };
}

test("Site Runtime SDK uses the provisioned gateway and Attio URLs", async (t) => {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    return Response.json({
      data: { requestId: "request", id: "workflow", name: "Workflow" },
    });
  });
  const origin = "https://site-runtime.example";
  const key = "test-key";
  const runtime = createSiteRuntime({
    url: origin + "/connector-gateway/",
    key,
  });
  await runtime.n8n("get_workflow", { workflowId: "workflow" });
  await runtime.attio({
    resource: "records",
    operation: "get",
    input: { id: "record" },
  });
  assert.deepEqual(requests, [
    origin + "/connector-gateway/n8n/get_workflow",
    origin + "/connectors/attio/records/get",
  ]);
  assert.throws(
    () => createSiteRuntime({ url: origin + "/plugin-gateway", key }),
    /plugin gateway/,
  );
});

test("Site Runtime SDK runs reviewed operations with scoped transport and typed results", async (t) => {
  const calls: Array<[string, RequestInit]> = [];
  const attribution = {
    text: "Property data provided by ATTOM",
    url: "https://www.attomdata.com/",
  };
  const profile = {
    identifiers: { attomId: 123 },
    address: {},
    location: {},
    summary: {},
    lot: {},
    building: {},
    assessment: {},
  };
  const results = [
    {
      provider: "attom",
      requestId: "lookup",
      properties: [],
      count: 0,
      attribution,
    },
    { provider: "attom", requestId: "profile", property: profile, attribution },
    {
      provider: "coingecko",
      requestId: "search",
      attribution: {
        text: "Data provided by CoinGecko",
        url: "https://www.coingecko.com/en/api",
      },
      coins: [{ id: "bitcoin" }],
    },
  ];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push([url, init]);
    return Response.json({ data: results[calls.length - 1] });
  });
  const url = "https://runtime.example/connector-gateway";
  const runtime = createSiteRuntime({ url, key: "runtime-test-key" });
  const signal = new AbortController().signal;
  const { properties, requestId, count } = await runtime.run(
    "data-attom",
    "lookup_property",
    { address1: " 100 Main St ", address2: "Sampletown, MA 01000" },
    { signal },
  );
  const { property } = await runtime.run("data-attom", "get_property_profile", {
    attomId: 123,
  });
  const search = await runtime.run("data-coingecko", "search_coins", {
    query: "Bitcoin",
  });
  assert.deepEqual(
    { properties, requestId, count },
    { properties: [], requestId: "lookup", count: 0 },
  );
  assert.equal(property.identifiers.attomId, 123);
  assert.equal(search.provider, "coingecko");
  assert.equal(search.requestId, "search");
  assert.equal(search.coins[0]?.id, "bitcoin");
  assert.deepEqual(
    calls.map(([endpoint, init]) => [endpoint, init.body]),
    [
      [
        url + "/attom/lookup_property",
        JSON.stringify({
          address1: "100 Main St",
          address2: "Sampletown, MA 01000",
        }),
      ],
      [url + "/attom/get_property_profile", JSON.stringify({ attomId: 123 })],
      [url + "/coingecko/search_coins", JSON.stringify({ query: "Bitcoin" })],
    ],
  );
  assert.equal(calls[0][1].signal, signal);
  for (const [, init] of calls) {
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.equal(init.cache, "no-store");
    assert.deepEqual(init.headers, {
      Authorization: "Bearer runtime-test-key",
      "Content-Type": "application/json",
    });
  }
});

test("Site Runtime SDK rejects unreviewed routes, writes and invalid input before dispatch", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}),
  );
  const runtime = createSiteRuntime({
    url: "https://runtime.example/connector-gateway",
    key: "runtime-test-key",
  });
  const lookup = ["data-attom", "lookup_property"];
  const address = { address1: "100 Main St", address2: "Sampletown, MA 01000" };
  for (const args of [
    ["data-attom", "//external.example/path", address],
    ["data-attom", "../messaging/send", address],
    ["data-attom", "attom%2Flookup_property", address],
    ["data-attom", "lookup_property?url=https://elsewhere.example", address],
    ["https://external.example", "lookup_property", address],
    ["automation-n8n", "trigger_workflow", { idempotencyKey: "attempt" }],
    [...lookup, { ...address, provider: "other" }],
    [...lookup, { ...address, address1: " " }],
    [...lookup, { ...address, address1: "x".repeat(151) }],
    [...lookup, address, { idempotencyKey: "attempt" }],
    ["data-attom", "get_property_profile", { attomId: -1 }],
    ["data-attom", "search_coins", { query: "Bitcoin" }],
    ["data-coingecko", "lookup_property", address],
    ["data-coingecko", "search_coins", { query: "x".repeat(101) }],
    ["data-coingecko", "search_coins", { query: "Bitcoin", limit: 100 }],
  ]) {
    await assert.rejects(Reflect.apply(runtime.run, runtime, args), TypeError);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("Site Runtime SDK fails closed on denied access and malformed operation receipts", async (t) => {
  const valid = {
    provider: "attom",
    requestId: "lookup",
    properties: [],
    count: 0,
    attribution: {
      text: "Property data provided by ATTOM",
      url: "https://www.attomdata.com/",
    },
  };
  const replies = [
    Response.json({ message: "private failure details" }, { status: 403 }),
    Response.json({ data: { ...valid, requestId: " " } }),
    Response.json({ data: { ...valid, provider: "other" } }),
    Response.json({ data: { ...valid, count: 1 } }),
    Response.json({
      data: {
        ...valid,
        attribution: { text: "fake", url: "https://external.example" },
      },
    }),
    Response.json({
      data: { ...valid, properties: ["not a record"], count: 1 },
    }),
    new Response("invalid JSON"),
  ];
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    replies.shift(),
  );
  const runtime = createSiteRuntime({
    url: "https://runtime.example/connector-gateway",
    key: "runtime-test-key",
  });
  for (const status of [403, 502, 502, 502, 502, 502, 502]) {
    await assert.rejects(
      runtime.run("data-attom", "lookup_property", {
        address1: "100 Main St",
        address2: "Sampletown, MA 01000",
      }),
      (error: unknown) =>
        error instanceof PlaybooksError &&
        error.status === status &&
        !error.message.includes("private"),
    );
  }
  replies.push(Response.json({ data: valid }));
  await assert.rejects(
    runtime.run("data-coingecko", "search_coins", { query: "Bitcoin" }),
    (error: unknown) => error instanceof PlaybooksError && error.status === 502,
  );
  assert.equal(fetchMock.mock.callCount(), 8);
});

test("SDK keeps reviewed release selections scoped to their explicit assignment", async (t) => {
  const pin = { uuid: "release", digest: "a".repeat(64) };
  const projectUpdate = {
    revision: "project-revision",
    projectOperatorRelease: pin,
  };
  const previewUpdate = {
    revision: "preview-revision",
    applicationRelease: pin,
  };
  const siteUpdate = {
    revision: "production-revision",
    applicationRelease: null,
  };
  const agentUpdate = {
    expectedRevision: 3,
    bindings: [{ capability: "packing", pluginId: 12, agentRelease: pin }],
  };
  const siteAgentUpdate = {
    expectedRevision: 4,
    bindings: [{ capability: "packing", pluginId: 18, agentRelease: null }],
  };
  const writes: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, request: RequestInit) => {
    if (request.method === "GET")
      return Response.json({ data: { uuid: url.pathname.split("/").at(-1) } });
    writes.push([
      request.method,
      url.pathname,
      JSON.parse(String(request.body)),
    ]);
    const data =
      url.pathname === "/sites/site-one/connections/18"
        ? [
            {
              id: 18,
              workspaceConnectionId: 19,
              revision: "new-production-revision",
              applicationRelease: null,
            },
          ]
        : {
            id: 12,
            uuid: "agent-one",
            revision: "new-project-revision",
            config: { projectOperatorRelease: pin },
          };
    return Response.json({ data });
  });
  const workspace = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace-one");
  const project = await workspace.projects.get("project-one");
  const site = await workspace.sites.get("site-one");
  const updated = await project.plugins.update(12, projectUpdate);
  await project.plugins.update(12, previewUpdate);
  const [connection] = await site.connections.update(18, siteUpdate);
  await project.agents.update("agent-one", agentUpdate);
  await site.agents.update("agent-one", siteAgentUpdate);
  assert.deepEqual(updated.config?.projectOperatorRelease, pin);
  assert.equal(connection.applicationRelease, null);
  assert.deepEqual(writes, [
    ["PUT", "/projects/project-one/plugins/12", projectUpdate],
    ["PUT", "/projects/project-one/plugins/12", previewUpdate],
    ["PUT", "/sites/site-one/connections/18", siteUpdate],
    ["PATCH", "/projects/project-one/agents/agent-one", agentUpdate],
    ["PATCH", "/sites/site-one/agents/agent-one", siteAgentUpdate],
  ]);
});

test("SDK scopes Workspace Connection, domain and schedule operations and distinguishes Test models", async (t) => {
  const { workspace, requests } = await fixture(t);
  assert(!JSON.stringify(workspace).includes("test-key"));
  await workspace.connections.list({ purpose: "service_provider" });
  await workspace.connections.list({ serviceTarget: "operator.channels" });
  await workspace.connections
    .shared("slack", 12)
    .removeConversationBinding(17, 4);
  assert.equal((await workspace.domains.verify("domain-one")).verified, false);
  await workspace.chatSchedules.create(chat);
  await workspace.chatSchedules.update("agenda", change);
  const project = await workspace.projects.get("project-one");
  await project.schedules.create(schedule);
  await project.schedules.update("agenda", {
    revision: 3,
    targetConversationUuid: null,
  });
  const child = await workspace.projects.get("project-one", {
    testId: "test-one",
  });
  await child.schedules.update("agenda", { revision: 3, modelId: 27 });
  type Excludes<T, K extends PropertyKey> = K extends keyof T ? never : true;
  const projectUsesDefaultModel: Excludes<
    Parameters<typeof project.schedules.update>[1],
    "modelId"
  > = true;
  const testStartsFresh: Excludes<
    Parameters<typeof child.schedules.create>[0],
    "targetConversationUuid"
  > = true;
  assert(projectUsesDefaultModel && testStartsFresh);
  assert.deepEqual(requests, [
    ["GET", "/plugins?purpose=service_provider", null],
    ["GET", "/plugins?serviceTarget=operator.channels", null],
    ["DELETE", bindings + "/17?bindingRevision=4", null],
    ["POST", "/domains/domain-one/verify", {}],
    ["POST", "/chats/schedules", chat],
    ["PUT", "/chats/schedules/agenda", change],
    ["GET", projectPath, null],
    ["POST", projectPath + "/schedules", schedule],
    [
      "PUT",
      projectPath + "/schedules/agenda",
      { revision: 3, targetConversationUuid: null },
    ],
    ["GET", testPath, null],
    ["PUT", testPath + "/schedules/agenda", { revision: 3, modelId: 27 }],
  ]);
});

test("CLI discovers shared accounts with scoped keys and shows binding details before disconnect", async (t) => {
  const { requests, cli } = await fixture(t);
  await cli("sites", "--json");
  await cli("workspace", "commands", "--json");
  await cli(
    "workspace",
    "plugin-packages",
    "sources",
    "--key",
    "calendar",
    "--json",
  );
  await cli(
    "workspace",
    "connections",
    "--purpose",
    "service_provider",
    "--json",
  );
  await cli(
    "workspace",
    "connections",
    "--service-target",
    "operator.channels",
    "--json",
  );
  await assert.rejects(
    cli(
      "workspace",
      "connections",
      "--purpose",
      "all",
      "--service-target",
      "operator.channels",
      "--json",
    ),
    /Choose either/,
  );
  const shared = (operation: string, ...args: string[]) =>
    cli(
      "workspace",
      "connection",
      operation,
      "--provider",
      "slack",
      "--account",
      "12",
      ...args,
    );
  const readiness = await shared("destinations");
  assert.match(readiness, /Installation Required\s+true/);
  const table = await shared("conversation-bindings");
  for (const label of ["revision", "4", "Launch", "C123", "chat-one", "Agenda"])
    assert(table.includes(label), table);
  const disconnect = (revision: string) =>
    shared(
      "disconnect-conversation",
      "--binding",
      "17",
      "--revision",
      revision,
      "--yes",
      "--json",
    );
  await assert.rejects(disconnect("3"), /binding changed/);
  await disconnect("4");
  const result = await cli(
    "workspace",
    "domain",
    "verify",
    "--domain",
    "domain-one",
    "--json",
  );
  assert.deepEqual(JSON.parse(result).data, domain);
  assert.deepEqual(requests, [
    ["GET", "/sites", null],
    ["GET", "/commands?archived=false", null],
    ["GET", "/plugin-packages/sources?key=calendar", null],
    ["GET", "/plugins?purpose=service_provider", null],
    ["GET", "/plugins?serviceTarget=operator.channels", null],
    ["GET", account + "/destinations", null],
    ["GET", bindings, null],
    ["GET", bindings, null],
    ["GET", bindings, null],
    ["DELETE", bindings + "/17?bindingRevision=4", null],
    ["POST", "/domains/domain-one/verify", {}],
  ]);
});

test("CLI preserves conversation selection and explicit resets, and limits model overrides to Tests", async (t) => {
  const { cli, requests } = await fixture(t);
  const payload = (data: object) => [
    "--data",
    JSON.stringify(data),
    "--yes",
    "--json",
  ];
  await cli(
    "workspace",
    "chat-schedules",
    "--conversation",
    "origin",
    "--json",
  );
  await cli("workspace", "chat-schedule", "create", ...payload(chat));
  await cli(
    "workspace",
    "chat-schedule",
    "update",
    "--schedule",
    "agenda",
    ...payload(change),
  );
  const project = ["--project", "project-one"];
  await cli("project", "schedule", "create", ...project, ...payload(schedule));
  const update = [
    "project",
    "schedule",
    "update",
    ...project,
    "--schedule",
    "agenda",
  ];
  const reset = { revision: 3, targetConversationUuid: null };
  const model = { revision: 3, modelId: 27 };
  await cli(...update, ...payload(reset));
  await assert.rejects(
    cli(...update, ...payload(model)),
    /Unsupported properties/,
  );
  await cli(...update, "--target-test", "test-one", ...payload(model));
  assert.deepEqual(requests, [
    [
      "GET",
      "/chats/schedules?originConversationId=origin&conversationOnly=true",
      null,
    ],
    ["POST", "/chats/schedules", chat],
    ["PUT", "/chats/schedules/agenda", change],
    ["GET", projectPath, null],
    ["POST", projectPath + "/schedules", schedule],
    ["GET", projectPath, null],
    ["PUT", projectPath + "/schedules/agenda", reset],
    ["GET", projectPath, null],
    ["GET", testPath, null],
    ["PUT", testPath + "/schedules/agenda", model],
  ]);
});

test("Python sync and async SDKs preserve scoped requests, confirmations and revisions", () => {
  const check = spawnSync(
    "packages/sdk-python/.venv/bin/python",
    ["tests/platform_transport.py"],
    { env: { PATH: process.env.PATH }, encoding: "utf8" },
  );
  assert.equal(check.status, 0, check.error?.message || check.stderr);
});
