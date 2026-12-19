import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import {
  type CommandDefinition,
  PlaybooksError,
} from "../packages/sdk/dist/index.js";
import {
  childEnvironment,
  identity,
  lease,
  save,
  store,
  validateTarget,
} from "./support/environment.js";
import { cli, MCP } from "./support/processes.js";
import { client } from "./support/run.js";

test(
  "Portable Command definitions through every client",
  { timeout: 180000 },
  async () => {
    await validateTarget();
    const user = identity();
    const sdk = client();
    assert.equal((await sdk.session.get()).toJSON().uuid, user.uuid);
    const workspace = await sdk.workspaces.get(user.workspaceUuid);
    assert.equal(workspace.id, user.workspaceId);
    const commands = workspace.commands;
    const id = randomUUID();
    const release = lease(id);
    const config = resolve(store, id, "cli.json");
    const manifest = resolve(store, id, "commands.json");
    const created: string[] = [];
    save(config, { version: 1 });
    const definition: CommandDefinition = {
      schemaVersion: 1,
      kind: "command",
      name: "Review a launch brief",
      slug: "review-launch-brief",
      description: "Identify decisions needed before launch.",
      instructions: "Review the launch brief and identify missing decisions.",
      configuration: {},
    };
    const pending = {
      definition: {
        ...definition,
        configuration: { files: [{ key: "brief", name: "Launch brief" }] },
      },
    };
    const scope = ["--workspace", user.workspaceUuid];
    const mcp = new MCP(config);
    const remember = (uuid: string) => {
      created.push(uuid);
      save(manifest, { created });
    };
    try {
      assert(
        !(await commands.list()).data.some(
          (command) => command.slug === definition.slug,
        ),
      );
      assert(
        !(await commands.list({ archived: true })).data.some(
          (command) => command.slug === definition.slug,
        ),
      );
      assert.equal((await commands.validate({ definition })).valid, true);
      const invalid = await commands.validate(pending);
      assert.equal(invalid.valid, false);
      assert(invalid.issues.some((issue) => issue.path === "bindings.brief"));
      await assert.rejects(
        commands.importDefinition(pending),
        (error: unknown) =>
          error instanceof PlaybooksError && error.status === 422,
      );
      assert.equal(
        (
          await commands.validate({
            ...pending,
            bindings: { brief: randomUUID() },
          })
        ).valid,
        false,
      );
      assert.equal(
        (
          await commands.validate({
            definition,
            bindings: { unused: randomUUID() },
          })
        ).valid,
        false,
      );
      save(manifest, { created, intent: definition.slug });
      const saved = await commands.importDefinition({ definition });
      remember(saved.uuid);
      const exported = await commands.exportDefinition(saved.uuid);
      assert.deepEqual(exported, definition);
      await assert.rejects(
        commands.importDefinition({
          definition: { ...definition, instructions: "Replace the brief." },
        }),
        (error: unknown) =>
          error instanceof PlaybooksError && error.status === 409,
      );
      assert.equal(
        (await commands.get(saved.uuid)).instructions,
        definition.instructions,
      );
      const listed = await cli(config, ["workspace", "commands", ...scope]);
      assert.equal(listed.code, 0);
      assert(
        JSON.parse(listed.stdout).data.some(
          (command: { uuid: string }) => command.uuid === saved.uuid,
        ),
      );
      const cliReview = await cli(
        config,
        ["workspace", "command", "validate", ...scope, "--data", "-"],
        pending,
      );
      assert.equal(cliReview.code, 0);
      const cliValidation = JSON.parse(cliReview.stdout).data;
      assert.equal(cliValidation.valid, false);
      assert(
        cliValidation.issues.some(
          (issue: { path: string }) => issue.path === "bindings.brief",
        ),
      );
      const cliExport = await cli(config, [
        "workspace",
        "command",
        "export",
        ...scope,
        "--command",
        saved.uuid,
      ]);
      assert.equal(cliExport.code, 0);
      assert.deepEqual(JSON.parse(cliExport.stdout).data, definition);
      const exportPath = resolve(store, id, "launch-command.json");
      const fileExportArgs = [
        "workspace",
        "command",
        "export",
        ...scope,
        "--command",
        saved.uuid,
        "--output",
        exportPath,
      ];
      assert.equal((await cli(config, fileExportArgs)).code, 0);
      const originalData = readFileSync(exportPath, "utf8");
      assert.deepEqual(JSON.parse(originalData), definition);
      assert.notEqual((await cli(config, fileExportArgs)).code, 0);
      assert.equal(readFileSync(exportPath, "utf8"), originalData);
      const duplicate = await cli(
        config,
        ["workspace", "command", "import", ...scope, "--data", "-", "--yes"],
        { definition },
      );
      assert.notEqual(duplicate.code, 0);
      assert.equal(
        JSON.parse(duplicate.stderr || duplicate.stdout).error.status,
        409,
      );
      const cliDefinition = {
        ...exported,
        slug: "review-release-brief",
        name: "Review a release brief",
      };
      assert.equal(
        (await commands.validate({ definition: cliDefinition })).valid,
        true,
      );
      save(manifest, { created, intent: cliDefinition.slug });
      const cliImport = await cli(
        config,
        ["workspace", "command", "import", ...scope, "--data", "-", "--yes"],
        { definition: cliDefinition },
      );
      assert.equal(cliImport.code, 0);
      const cliUuid = JSON.parse(cliImport.stdout).data.uuid;
      remember(cliUuid);
      assert.deepEqual(await commands.exportDefinition(cliUuid), cliDefinition);
      await mcp.initialize();
      const mcpScope = { workspace: user.workspaceUuid };
      const review = await mcp.call("playbooks_workspace_command_validate", {
        ...mcpScope,
        data: pending,
      });
      assert(!review.isError);
      assert.equal(review.structuredContent.data.valid, false);
      assert(
        review.structuredContent.data.issues.some(
          (issue: { path: string }) => issue.path === "bindings.brief",
        ),
      );
      const mcpExport = await mcp.call("playbooks_workspace_command_export", {
        ...mcpScope,
        command: saved.uuid,
      });
      assert(!mcpExport.isError);
      assert.deepEqual(mcpExport.structuredContent.data, definition);
      const conflict = await mcp.call("playbooks_workspace_command_import", {
        ...mcpScope,
        confirm: true,
        data: { definition },
      });
      assert(conflict.isError);
      assert.equal(conflict.structuredContent.error.status, 409);
      const mcpDefinition = {
        ...exported,
        slug: "review-campaign-brief",
        name: "Review a campaign brief",
      };
      assert.equal(
        (await commands.validate({ definition: mcpDefinition })).valid,
        true,
      );
      save(manifest, { created, intent: mcpDefinition.slug });
      const mcpImport = await mcp.call("playbooks_workspace_command_import", {
        ...mcpScope,
        confirm: true,
        data: { definition: mcpDefinition },
      });
      assert(!mcpImport.isError);
      const mcpUuid = mcpImport.structuredContent.data.uuid;
      remember(mcpUuid);
      assert.deepEqual(await commands.exportDefinition(mcpUuid), mcpDefinition);
      await new Promise<void>((resolveResult, reject) => {
        const process = spawn(
          "packages/sdk-python/.venv/bin/python",
          ["tests/commands.py"],
          {
            env: {
              ...childEnvironment(config),
              SSL_CERT_FILE: globalThis.process.env.NODE_EXTRA_CA_CERTS,
              COMMAND_UUID: saved.uuid,
              COMMAND_WORKSPACE: user.workspaceUuid,
            },
            stdio: "ignore",
          },
        );
        process.on("error", reject);
        process.on("close", (code) =>
          code === 0
            ? resolveResult()
            : reject(Error(`Python Command checks failed (${code})`)),
        );
      });
      assert.equal((await commands.get(saved.uuid)).revision, saved.revision);
    } finally {
      await mcp.close();
      for (const uuid of created) {
        const current = await commands.get(uuid);
        const archived = await commands.archive(uuid, current.revision);
        await commands.delete(uuid, archived.revision);
      }
      save(manifest, { created, cleanup: "complete" });
      release();
    }
  },
);
