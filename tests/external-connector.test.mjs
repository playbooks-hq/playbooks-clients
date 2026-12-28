// From Clients: pnpm --filter @playbooks/cli... build
// Then: node --test tests/external-connector.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = fileURLToPath(
  new URL("./fixtures/external-connector/", import.meta.url),
);
const readManifest = (directory) =>
  JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));

// Copy third-party dependencies from the existing locked install. The packed
// Playbooks packages must come from tarballs, even when a workspace link exists.
function copyDependencies(source, target) {
  const { dependencies = {} } = readManifest(source);
  const resolve = createRequire(join(source, "package.json")).resolve;
  for (const name of Object.keys(dependencies)) {
    if (name === "@playbooks/sdk") continue;
    assert(
      !name.startsWith("@playbooks/"),
      `Unpacked Playbooks dependency: ${name}`,
    );
    const installed = resolve
      .paths(name)
      .map((directory) => join(directory, name))
      .find((directory) => existsSync(join(directory, "package.json")));
    assert(
      installed,
      `Install the Clients lockfile dependencies first: ${name}`,
    );
    const directory = realpathSync(installed);
    const copy = join(target, "node_modules", name);
    cpSync(directory, copy, {
      recursive: true,
      filter: (entry) => entry !== join(directory, "node_modules"),
    });
    copyDependencies(directory, copy);
  }
}

test("packed public Clients APIs author and submit two independently signed revisions", (t) => {
  const project = mkdtempSync(join(tmpdir(), "playbooks-external-connector-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  cpSync(fixture, project, { recursive: true });
  writeFileSync(
    join(project, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  for (const name of ["sdk", "cli"]) {
    const source = join(root, "packages", name);
    assert(
      existsSync(join(source, "dist", "index.cjs")),
      `Build @playbooks/${name} first.`,
    );
    const version = readManifest(source).version;
    execFileSync("pnpm", ["pack", "--pack-destination", project], {
      cwd: source,
    });
    const target = join(project, "node_modules", "@playbooks", name);
    mkdirSync(target, { recursive: true });
    execFileSync("tar", [
      "-xzf",
      join(project, `playbooks-${name}-${version}.tgz`),
      "--strip-components",
      "1",
      "-C",
      target,
    ]);
    assert.equal(
      realpathSync(target),
      join(realpathSync(project), "node_modules", "@playbooks", name),
    );
    copyDependencies(source, target);
  }

  const bin = join(project, "node_modules", "@playbooks", "cli");
  const cli = join(bin, readManifest(bin).bin.playbooks);
  const compiler = join(root, "node_modules", "typescript", "bin", "tsc");
  execFileSync(
    process.execPath,
    [
      compiler,
      "--noEmit",
      "--strict",
      "--target",
      "ES2022",
      "--module",
      "NodeNext",
      "--typeRoots",
      join(
        project,
        "node_modules",
        "@playbooks",
        "sdk",
        "node_modules",
        "@types",
      ),
      "revisions.mts",
    ],
    { cwd: project, stdio: "inherit" },
  );
  execFileSync(
    process.execPath,
    ["--experimental-strip-types", "exercise.mjs", cli],
    {
      cwd: project,
      env: { HOME: project, PATH: process.env.PATH },
      stdio: "inherit",
      timeout: 20_000,
    },
  );
});
