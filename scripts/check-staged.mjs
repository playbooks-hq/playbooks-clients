import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (args, input) =>
  execFileSync("git", args, { cwd: root, input, maxBuffer: 128 * 1024 * 1024 });
const records = (buffer) =>
  new TextDecoder("utf-8", { fatal: true })
    .decode(buffer)
    .split("\0")
    .filter(Boolean);
const code = /\.(?:js|mjs|cjs|ts|tsx)$/;
const packages = ["sdk", "cli", "mcp"];
const script = /^scripts\/[^/]+\.[cm]js$/;
const shell = /^scripts\/(commit|deploy)\.sh$/;
const source = (path) =>
  script.test(path) ||
  shell.test(path) ||
  (code.test(path) &&
    (packages.some((name) => path.startsWith("packages/" + name + "/src/")) ||
      path.startsWith("tests/"))) ||
  (path.startsWith("packages/sdk-python/src/") && path.endsWith(".py"));
const metadata =
  /^(?:package\.json|pyproject\.toml|tsconfig[^/]*\.json|eslint(?:\.tests)?\.config\.[cm]?js|prettier\.config\.[cm]?js|\.prettierignore|\.prettierrc(?:\..+)?|\.editorconfig|\.gitignore|\.eslintignore)$/;

const changed = new Set(
  records(
    git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z", "--"]),
  ).filter(source),
);
if (!changed.size) process.exit(0);
const entries = records(git(["ls-files", "--stage", "-z"])).flatMap(
  (record) => {
    const tab = record.indexOf("\t");
    const [mode, object, stage] = record.slice(0, tab).split(" ");
    const path = record.slice(tab + 1);
    return stage === "0" && /^100(?:644|755)$/.test(mode)
      ? [{ object, path }]
      : [];
  },
);
const staged = entries.filter(({ path }) => changed.has(path));

if (staged.length) {
  const snapshot = mkdtempSync(join(tmpdir(), "playbooks-clients-lint-"));
  try {
    // Read index blobs directly so checkout filters and partially staged working files cannot change the input.
    const selected = entries.filter(
      ({ path }) => changed.has(path) || metadata.test(basename(path)),
    );
    const blobs = git(
      ["cat-file", "--batch"],
      selected.map(({ object }) => object + "\n").join(""),
    );
    let offset = 0;
    for (const { object, path } of selected) {
      const headerEnd = blobs.indexOf(10, offset);
      const [actual, type, length] = blobs
        .toString("utf8", offset, headerEnd)
        .split(" ");
      const start = headerEnd + 1;
      const size = Number(length);
      const end = start + size;
      if (
        headerEnd < offset ||
        actual !== object ||
        type !== "blob" ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        blobs[end] !== 10
      )
        throw new Error("Invalid Git object response");
      const dest = resolve(snapshot, path);
      if (!dest.startsWith(snapshot + sep))
        throw new Error("Invalid path in Git index");
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, blobs.subarray(start, end));
      offset = end + 1;
    }
    if (offset !== blobs.length) throw new Error("Unexpected Git object data");
    symlinkSync(
      join(root, "node_modules"),
      join(snapshot, "node_modules"),
      "dir",
    );

    const run = (command, args, cwd) => {
      try {
        execFileSync(command, args, { cwd, stdio: "inherit" });
      } catch (error) {
        if (error.status === null || error.status === undefined) throw error;
        process.exitCode = 1;
      }
    };

    for (const { path } of staged) {
      if (script.test(path)) run(process.execPath, ["--check", path], snapshot);
      if (shell.test(path)) run("bash", ["-n", path], snapshot);
    }

    const lint = async (name, cwd, config, paths) => {
      const require = createRequire(
        join(root, "packages", name, "package.json"),
      );
      const { ESLint } = require("eslint");
      const eslint = new ESLint({
        cwd,
        overrideConfigFile: config,
        globInputPaths: false,
      });
      const results = await eslint.lintFiles(paths);
      const formatter = await eslint.loadFormatter("stylish");
      const output = await formatter.format(results);
      if (output) console.log(output.replaceAll(snapshot + sep, ""));
      if (results.some((result) => result.errorCount > 0)) process.exitCode = 1;
    };
    for (const name of packages) {
      const prefix = "packages/" + name + "/";
      const stagedPaths = staged
        .filter(({ path }) => path.startsWith(prefix))
        .map(({ path }) => path.slice(prefix.length));
      if (!stagedPaths.length && name !== "sdk") continue;
      const cwd = join(snapshot, prefix);
      mkdirSync(cwd, { recursive: true });
      symlinkSync(
        join(root, prefix, "node_modules"),
        join(cwd, "node_modules"),
        "dir",
      );
      if (stagedPaths.length)
        await lint(name, cwd, join(cwd, "eslint.config.mjs"), stagedPaths);
    }
    const tests = staged
      .filter(({ path }) => path.startsWith("tests/"))
      .map(({ path }) => path);
    if (tests.length)
      await lint(
        "sdk",
        snapshot,
        join(snapshot, "eslint.tests.config.mjs"),
        tests,
      );
    const pythonPrefix = "packages/sdk-python/";
    const pythonPaths = staged
      .filter(({ path }) => path.startsWith(pythonPrefix))
      .map(({ path }) => path.slice(pythonPrefix.length));
    if (pythonPaths.length) {
      const python = join(
        root,
        pythonPrefix,
        ".venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
      );
      if (!existsSync(python))
        throw new Error("Run pnpm python:setup with Python 3.11+ first.");
      const cwd = join(snapshot, pythonPrefix);
      run(
        python,
        ["-m", "ruff", "check", "--no-cache", "--", ...pythonPaths],
        cwd,
      );
      run(
        python,
        ["-m", "ruff", "format", "--check", "--no-cache", "--", ...pythonPaths],
        cwd,
      );
    }
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
}
