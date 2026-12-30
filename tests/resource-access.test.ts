import assert from "node:assert/strict";
import test from "node:test";

import {
  PlaybooksSDK,
  pluginMatrixPreview,
  pluginPresentation,
} from "../packages/sdk/dist/index.js";

test("Artifact clients preserve editor kind, public origin, and export selection", async (t) => {
  const requests: {
    path: string;
    query: Record<string, string>;
    body: unknown;
  }[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(
      new Headers(options.headers).get("workspace"),
      "workspace-one",
    );
    requests.push({
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: options.body ? JSON.parse(String(options.body)) : null,
    });
    if (url.pathname.endsWith("/export"))
      return new Response("Supply,Quantity\r\nPaper,7\r\n");
    return Response.json({ data: options.method === "POST" ? {} : [] });
  });
  const chat = new PlaybooksSDK({
    baseUrl: "http://localhost:9140",
    apiKey: "test-key",
  }).workspaces
    .reference("workspace-one")
    .chats.artifacts("chat-one");
  const input = {
    name: "Opening supplies",
    requestId: "artifact-request",
    origin: { chatId: "chat-one", conversationId: "conversation-one" },
    typedSource: {
      artifactKind: "data",
      schemaVersion: 1,
      source: { datasets: [], visualizations: [] },
    },
  } as const;
  await chat.list({ artifactKind: "data" });
  await chat.prepare(input);
  assert.equal(
    (
      await chat.export("artifact-one", "checkpoint-one", { format: "csv" })
    ).toString(),
    "Supply,Quantity\r\nPaper,7\r\n",
  );
  assert.deepEqual(requests, [
    {
      path: "/chats/chat-one/artifacts",
      query: { artifactKind: "data" },
      body: null,
    },
    { path: "/chats/chat-one/artifacts/prepare", query: {}, body: input },
    {
      path: "/chats/chat-one/artifacts/artifact-one/export",
      query: { format: "csv", version: "checkpoint-one" },
      body: null,
    },
  ]);
});

test("resource sharing scopes requests without Workspace metadata lookup", async (t) => {
  const requests: {
    url: string;
    method: string;
    workspace: string | null;
    body: unknown;
  }[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    requests.push({
      url: String(url),
      method: options.method || "GET",
      workspace: new Headers(options.headers).get("workspace"),
      body: options.body ? JSON.parse(String(options.body)) : null,
    });
    return Response.json({ data: { items: [], nextCursor: null } });
  });
  const sdk = new PlaybooksSDK({
    baseUrl: "http://localhost:9140",
    apiKey: "test-key",
  });
  await sdk.session.sharedResources({
    type: "projects",
    q: "client work",
    workspaceUuid: "external-workspace",
    limit: 10,
    cursor: "next",
  });
  const chat = sdk.resourceSharing("external-workspace", "chats", "chat-one");
  await chat.members();
  await chat.grant("user-uuid", "editor");
  await chat.setVisibility({ visibility: "private", revision: 4 });
  await chat.invitations.create({
    email: "person@example.com",
    role: "viewer",
  });
  const project = sdk.resourceSharing(
    "external-workspace",
    "projects",
    "project-one",
  );
  await project.grant("42", "admin");
  await project.updateGrant(12, "viewer");
  await project.revoke(12);
  assert.deepEqual(
    requests.map((r) => [r.method, new URL(r.url).pathname]),
    [
      ["GET", "/session/shared-resources"],
      ["GET", "/chats/chat-one/members"],
      ["PUT", "/chats/chat-one/members/user-uuid"],
      ["PATCH", "/chats/chat-one/visibility"],
      ["POST", "/chats/chat-one/access-invitations"],
      ["POST", "/projects/project-one/collaborators"],
      ["PUT", "/projects/project-one/collaborators/12"],
      ["DELETE", "/projects/project-one/collaborators/12"],
    ],
  );
  assert.deepEqual(Object.fromEntries(new URL(requests[0].url).searchParams), {
    type: "projects",
    q: "client work",
    workspaceUuid: "external-workspace",
    limit: "10",
    cursor: "next",
  });
  assert.equal(requests[0].workspace, null);
  assert(requests.slice(1).every((r) => r.workspace === "external-workspace"));
  assert.deepEqual(requests[3].body, { visibility: "private", revision: 4 });
  assert.deepEqual(requests[5].body, { userId: 42, role: "admin" });
  assert.throws(
    () => project.grant("not-a-number", "viewer"),
    /numeric User ID/,
  );
});

test("Command Composer v1 preserves the portable definition and explicit bindings", async (t) => {
  const requests: unknown[] = [];
  const definition = {
    schemaVersion: 1,
    kind: "command",
    name: "Review a launch brief",
    slug: "review-launch-brief",
    description: "Check a launch brief for missing decisions.",
    instructions: "Review the attached brief.",
    configuration: { files: [{ key: "brief", name: "Launch brief" }] },
  } as const;
  const payload = {
    definition: structuredClone(definition) as any,
    bindings: { brief: "file-one" },
  };
  t.mock.method(globalThis, "fetch", async (url: URL, options: RequestInit) => {
    assert.equal(
      new Headers(options.headers).get("workspace"),
      "workspace-one",
    );
    requests.push([
      options.method,
      url.pathname,
      options.body ? JSON.parse(String(options.body)) : null,
    ]);
    if (url.pathname.endsWith("/validate"))
      return Response.json({
        data: { valid: true, issues: [], requirements: [] },
      });
    if (url.pathname.endsWith("/import"))
      return Response.json({
        data: { uuid: "command-one", revision: "revision-one" },
      });
    return Response.json({ data: definition });
  });
  const commands = new PlaybooksSDK({
    baseUrl: "http://localhost:9140",
    apiKey: "test-key",
  }).workspaces.reference("workspace-one").commands;
  assert.equal((await commands.validate(payload)).valid, true);
  assert.equal((await commands.importDefinition(payload)).uuid, "command-one");
  assert.deepEqual(await commands.exportDefinition("command-one"), definition);
  assert.deepEqual(requests, [
    ["POST", "/commands/validate", payload],
    ["POST", "/commands/import", payload],
    ["GET", "/commands/command-one/export", null],
  ]);
});

test("Command definition CLI and MCP schemas expose the reviewed operations", async () => {
  const { spawnSync } = await import("node:child_process");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { MCP } = await import("./support/processes.js");
  const directory = mkdtempSync(join(tmpdir(), "commands-contract-"));
  const config = join(directory, "cli.json");
  const environment = {
    PATH: process.env.PATH,
    HOME: directory,
    TMPDIR: directory,
  };
  const mcp = new MCP(config, ["--toolsets", "workspace,project"], environment);
  try {
    for (const [operation, flags] of Object.entries({
      validate: ["--workspace", "--data"],
      import: ["--workspace", "--data", "--yes"],
      export: ["--workspace", "--command", "--output"],
    })) {
      const help = spawnSync(
        process.execPath,
        [
          "packages/cli/dist/index.cjs",
          "workspace",
          "command",
          operation,
          "--help",
        ],
        { env: environment, encoding: "utf8" },
      );
      assert.equal(help.status, 0);
      for (const flag of flags) assert(help.stdout.includes(flag));
    }
    await mcp.initialize();
    const { tools } = await mcp.request("tools/list");
    const validate = tools.find(
      (tool: any) => tool.name === "playbooks_workspace_command_validate",
    );
    const imported = tools.find(
      (tool: any) => tool.name === "playbooks_workspace_command_import",
    );
    const exported = tools.find(
      (tool: any) => tool.name === "playbooks_workspace_command_export",
    );
    const connections = tools.find(
      (tool: any) => tool.name === "playbooks_workspace_connections",
    );
    const destinations = tools.find(
      (tool: any) =>
        tool.name === "playbooks_workspace_connection_destinations",
    );
    const projectPlugins = tools.find(
      (tool: any) => tool.name === "playbooks_project_plugins",
    );
    assert(destinations?.inputSchema.required.includes("account"));
    assert(projectPlugins);
    const verify = tools.find(
      (tool: any) => tool.name === "playbooks_workspace_domain_verify",
    );
    assert(connections.inputSchema.properties.serviceTarget);
    assert(connections.inputSchema.properties.purpose);
    assert(verify.inputSchema.required.includes("domain"));
    assert(verify.inputSchema.required.includes("workspace"));
    assert.equal(verify.annotations.readOnlyHint, false);
    assert(validate && imported && exported);
    assert.equal(validate.annotations.readOnlyHint, true);
    assert.equal(imported.annotations.readOnlyHint, false);
    assert.equal(exported.annotations.readOnlyHint, true);
    assert(validate.inputSchema.required.includes("workspace"));
    assert(validate.inputSchema.required.includes("data"));
    assert(validate.inputSchema.properties.data.properties.definition);
    assert(validate.inputSchema.properties.data.properties.bindings);
    assert(imported.inputSchema.properties.confirm);
    assert(exported.inputSchema.required.includes("command"));
  } finally {
    await mcp.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Python sync and async clients preserve Command definitions and bindings", async () => {
  const { spawnSync } = await import("node:child_process");
  const check = spawnSync(
    "packages/sdk-python/.venv/bin/python",
    ["tests/commands_transport.py"],
    {
      env: { PATH: process.env.PATH },
      encoding: "utf8",
    },
  );
  assert.equal(check.status, 0, check.error?.message || check.stderr);
});

test("Plugin presentations keep device layout and identity under host control", () => {
  const read = pluginPresentation({
    action: "read the current message",
    running: "Reading Vestaboard message",
    completed: "Read Vestaboard message",
    icon: "magnifying-glass",
    failure: {
      label: "Couldn’t read the message",
      recovery: "Check board access.",
    },
    card: pluginMatrixPreview({
      title: "Current message",
      fallback: "Layout unavailable.",
    }),
  });
  assert.deepEqual(read.card.blocks, [{ kind: "matrix", field: "lines" }]);
  assert.deepEqual(read.card.metadata, { source: "result", field: "label" });
  assert.throws(
    () => pluginPresentation({ ...read, cardRole: "result" }),
    /placement/,
  );
  assert.throws(
    () =>
      pluginPresentation({
        ...read,
        card: { ...read.card, cardRole: "evidence" },
      }),
    /placement/,
  );
  assert.throws(() =>
    pluginPresentation({ ...read, completed: "Used a tool" }),
  );
  assert.throws(() =>
    pluginPresentation({
      ...read,
      failure: { ...read.failure, recovery: " " },
    }),
  );
  assert.throws(() => pluginPresentation({ ...read, running: read.completed }));
});
