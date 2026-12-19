import { lstatSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const caches = [
  ".turbo/cache",
  "packages/sdk-python/.mypy_cache",
  "packages/sdk-python/.ruff_cache",
];

for (const cache of caches) {
  let path = root;
  let safe = true;
  for (const component of cache.split("/")) {
    path = join(path, component);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat?.isDirectory() || stat.isSymbolicLink()) {
      safe = false;
      break;
    }
  }
  if (safe) rmSync(path, { recursive: true });
}
