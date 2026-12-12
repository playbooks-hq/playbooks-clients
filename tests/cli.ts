import assert from "node:assert/strict";

import type { Json } from "./support/environment.js";
import { cli } from "./support/processes.js";

export async function cliChecks(state: Json, config: string) {
  const scope = [
    "--workspace",
    state.workspaceUuid,
    "--project",
    state.projectUuid,
  ];
  const help = await cli(config, ["--help"]);
  assert.equal(help.code, 0);
  assert.doesNotMatch(help.stdout, /^\s*workspace workflows?(?:\s|$)/mu);
  assert.match(help.stdout, /^\s*workspace chat-schedules(?:\s|$)/mu);
  assert.match(help.stdout, /^\s*worker cancel-task(?:\s|$)/mu);
  assert.doesNotMatch(help.stdout, /^\s*subagent(?:\s|$)/mu);
  const workerHelp = await cli(config, ["worker", "cancel-task", "--help"]);
  assert.equal(workerHelp.code, 0);
  for (const flag of ["--conversation", "--worker", "--task"]) {
    assert(workerHelp.stdout.includes(flag));
  }
  const retired = await cli(config, [
    "workspace",
    "workflow",
    "create",
    "--help",
  ]);
  assert.notEqual(retired.code, 0);
  assert.match(retired.stderr || retired.stdout, /Invalid command/u);
  assert.equal((await cli(config, ["--version"])).code, 0);
  const get = await cli(config, ["project", ...scope]);
  assert.equal(get.code, 0);
  assert.equal(JSON.parse(get.stdout).data.uuid, state.projectUuid);
  const tests = await cli(config, ["project", "tests", ...scope]);
  assert.equal(tests.code, 0);
  const testList = JSON.parse(tests.stdout).data;
  assert.deepEqual(testList.tests, []);
  assert.equal(testList.summary.tests, 0);
  assert(!("environments" in testList));
  const updated = await cli(
    config,
    ["project", "update", ...scope, "--data", "-"],
    { name: `Clients ${state.id} CLI` },
  );
  assert.equal(updated.code, 0);
  assert.equal(JSON.parse(updated.stdout).data.name, `Clients ${state.id} CLI`);
  const page = await cli(config, [
    "projects",
    "--workspace",
    state.workspaceUuid,
    "--page",
    "0",
    "--page-size",
    "20",
  ]);
  assert.equal(page.code, 0);
  assert.equal(JSON.parse(page.stdout).meta.page, 0);
  for (const kind of ["artifact", "site", "workspace"] as const) {
    const templates = await cli(config, [
      "templates",
      "--kind",
      kind,
      "--page-size",
      "1",
    ]);
    assert.equal(templates.code, 0);
    assert(
      JSON.parse(templates.stdout).data.every(
        (template: Json) => template.kind === kind,
      ),
    );
  }
  const unsupportedTemplateKind = await cli(config, [
    "templates",
    "--kind",
    "unsupported",
  ]);
  assert.notEqual(unsupportedTemplateKind.code, 0);
  const templateKindError = JSON.parse(
    unsupportedTemplateKind.stderr || unsupportedTemplateKind.stdout,
  ).error;
  assert.equal(templateKindError.status, 422);
  assert.match(templateKindError.description, /artifact, site, workspace/);
  const invalid = await cli(
    config,
    ["project", "update", ...scope, "--data", "-"],
    { name: "" },
  );
  assert.notEqual(invalid.code, 0);
  assert(JSON.parse(invalid.stderr || invalid.stdout).error.status >= 400);
  const unconfirmed = await cli(
    config,
    ["project", "delete", ...scope, "--data", "-"],
    { confirmation: `Clients ${state.id} CLI` },
  );
  assert.notEqual(unconfirmed.code, 0);
}
