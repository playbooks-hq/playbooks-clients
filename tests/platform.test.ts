import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { promisify } from "node:util";

import { PlaybooksSDK } from "../packages/sdk/dist/index.js";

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
const account = "/connectors/slack/12";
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

test("SDK scopes Connector, domain and schedule operations and distinguishes Test models", async (t) => {
  const { workspace, requests } = await fixture(t);
  assert(!JSON.stringify(workspace).includes("test-key"));
  await workspace.connectors.list({ purpose: "service_provider" });
  await workspace.connectors.list({ serviceTarget: "operator.channels" });
  await workspace.connectors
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
    ["GET", "/connectors?purpose=service_provider", null],
    ["GET", "/connectors?serviceTarget=operator.channels", null],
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
    "connector-packages",
    "sources",
    "--key",
    "calendar",
    "--json",
  );
  await cli(
    "workspace",
    "connectors",
    "--purpose",
    "service_provider",
    "--json",
  );
  await cli(
    "workspace",
    "connectors",
    "--service-target",
    "operator.channels",
    "--json",
  );
  await assert.rejects(
    cli(
      "workspace",
      "connectors",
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
      "connector",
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
    ["GET", "/connector-packages/sources?key=calendar", null],
    ["GET", "/connectors?purpose=service_provider", null],
    ["GET", "/connectors?serviceTarget=operator.channels", null],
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
