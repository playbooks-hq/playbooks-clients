# Contributing to Playbooks Clients

## Development

Use Node.js 22.12 or newer, pnpm 10.33.0, and Python 3.11 or newer. Run `pnpm python:setup` once to create the Python SDK virtual environment and install its development dependencies. Root lint and type checks include Python through a private pnpm task package. Python is distributed through its own `pyproject.toml`.

```sh
pnpm install --frozen-lockfile
pnpm python:setup
pnpm lint
pnpm typecheck
pnpm build
node packages/cli/dist/index.cjs --help
node packages/mcp/dist/index.cjs --help
```

Turbo builds dependencies first. Type checks build dependency declarations when necessary. The first install can warn about the CLI binary before its first build. Package-specific watch builds use `pnpm --filter @playbooks/cli start` or `pnpm --filter @playbooks/mcp start`. Rebuild the SDK after changing it.

Use `pnpm check` for type checks, lint and formatting without rebuilding. It requires current SDK and CLI declarations in `dist` (also used by the integration test sources). Run `pnpm build` explicitly when those declarations are missing or stale and `pnpm python:setup` if the Python development environment is missing.

See the [client guides](README.md#choose-a-client) for usage examples.

## Repository helpers

Use these from the repository root. `npm run <script>` also works, with pnpm owning workspace tasks.

| Command | Behavior |
| --- | --- |
| `npm run commit -- "Message"` | Commits staged changes locally on the current branch. The pre-commit hook checks staged source. |
| `npm run sync` | In the Playbooks workspace, push reviewed commits from `dev` to `origin/dev` and verify the remote revision. |
| `pnpm lint:fix` | Runs lint fixes across TypeScript and Python package sources. |
| `pnpm format` / `pnpm format:fix` | Checks or applies source formatting across all four packages. |
| `pnpm clean` | Removes local Turbo and Python analysis caches. |
| `pnpm release:prepare [version]` | Prepares npm and Python release artifacts without publishing. |

The commit helper stops on failure and stays on the current branch. Use the release procedure below for package publication.

## Local environment

Copy `.env.example` to `.env` and configure the API origin. Use browser sign-in or set `PLAYBOOKS_TOKEN` to a scoped developer API key for that origin. Load the environment explicitly from the repository root.

```sh
node --env-file=.env packages/cli/dist/index.cjs --help
node --env-file=.env packages/mcp/dist/index.cjs
```

CLI and MCP do not automatically load dotenv files. MCP passes its environment to the installed CLI. It needs no separate credential file. An empty token falls back to existing CLI credentials, which must match the API origin. Browser sign-in also requires the corresponding issuer. Set `PLAYBOOKS_AUTH_URL` for a custom issuer. The SDK reads no environment files. Pass `apiKey` and `baseUrl` explicitly in application code.

CLI build defaults live in `packages/cli/.env` and `packages/cli/.env.production`. Use `packages/cli/.env.example` as the template. Vite production builds prefer the production file. Only public endpoint settings belong in `VITE_*` variables. Runtime `PLAYBOOKS_API_URL` overrides the compiled API endpoint. The compiled web domain controls browser-opening commands. Unused legacy `VITE_PORT` and `VITE_CLI_DOMAIN` settings are not needed.

Local environment files are ignored by Git. Only `.env.example` templates are tracked. Prepare new release artifacts after changing build defaults.

## Try a local build

After [development setup](#development), use the checkout directly. Keep development credentials separate from your usual sign-in.

| Client | Use the local version |
| --- | --- |
| TypeScript | Run the SDK examples from the repository root where `@playbooks/sdk` resolves to the local package. |
| Python | Run scripts with `packages/sdk-python/.venv/bin/python` from the editable install. |
| CLI | Substitute `node packages/cli/dist/index.cjs` for `playbooks` in the command examples. |
| MCP | Set the editor command to `node` and the first argument to the absolute path to `packages/mcp/dist/index.cjs`. The CLI installer selects a registry version. |

For example, use this Codex entry with your own absolute checkout path. If you use a custom CLI config, append `"--config"` and its absolute path to `args`. Reconnect and inspect `playbooks_help`.

```toml
[mcp_servers.playbooks]
command = "node"
args = ["/absolute/path/to/playbooks-clients/packages/mcp/dist/index.cjs"]
```

## Local integration tests

The client suite connects to the existing local Server. It uses real SDK requests, CLI subprocesses, and MCP stdio calls against one disposable Project in a dedicated **Clients** Workspace. The suite covers representative client workflows. Platform journeys live in Auto.

Copy `.env.test.example` to ignored `.env.test`, configure the local setup administrator and trusted CA, and explicitly approve the development target. The default test origin is `https://api.playbooks.dev:8000`. Ordinary CLI `.env` settings are not used. `CLIENTS_TEST_SERVER_ROOT` points to the local Server checkout for development-target verification and the same narrowly scoped account-activation fixture used by Auto. No Auto checkout is required to run the suite.

```sh
pnpm test:setup
pnpm test:check
pnpm test
pnpm test:cleanup -- --run RUN_ID
```

Replace `RUN_ID` with the exact run ID from the manifest when resuming cleanup.

Setup retains its generated basic account, private Workspace, and Workspace-scoped developer key under ignored `.runs/identity.json` with owner-only access. Only that exact account is activated by the local fixture. Email delivery is not tested. Administrative readiness observations run in a separate helper. The suite checks existing funding before creating its Project and during the Operator run. Every 100-credit setup grant requires explicit approval. Administrative credentials and sessions never reach SDK, CLI, or MCP test processes. Do not commit `.env.test`, `.runs`, credentials, or raw session responses.

Each run checks resource updates and failed-update snapshots, serialization, the current zero-based SDK/CLI pagination contract, JSON output and errors, MCP discovery/filtering/confirmation, and file round trips with revision protection. One fixed Operator prompt reads the File. SDK and CLI observe its stream and MCP inspects its result. The prompt is capped at 5 credits and 10 minutes, with a 30-minute overall deadline and cleanup reserve. A successful submission alone is not a pass. No automatic prompt retries, publication, payments, or generated application journeys are included.

Runs are sequential and hold a Workspace lease. Manifests persist ownership and mutation intent before dispatch. Cleanup uses exact recorded Project IDs and requires a completed lifecycle receipt confirming shutdown and storage release. Failed cleanup keeps the lease and must be resumed with `test:cleanup`. Never remove a lease or guess ownership from names. Setup refuses to replay unresolved registration or key creation. Investigate and reconcile the exact recorded identity before retrying.

Deletion is submitted through the SDK with the scoped developer key. The suite records the direct-deletion operation ID and polls its requester-only receipt through the same test account's session. It verifies the receipt's Project ID, resource type, and completion after purge.

The run manifest records individual scenario outcomes, untested areas, elapsed time, observed credits, and cleanup status. Operator submission, run discovery, scoped filters, SDK streaming, CLI streaming, and final inspection each have separate outcomes. Both streams must identify the same completed run, and the assistant response must contain the File marker. Missing configuration or infrastructure is a blocker. API defects and unmet assertions are failures. Cleanup is reported independently. Live elapsed time excludes builds and package verification. The suite never starts/reconfigures services or repairs Server. Keep real-stack integration runs separate from the credential-free package verification in release preparation.

## Release preparation

Changing a README or package metadata changes what customers install. Prepare and verify the release again after those edits. Check links from the repository and the rendered package pages. The compatibility check compiles the TypeScript SDK README examples together, in order, without making API calls.

All packages share one version. Internal `workspace:*` dependencies become exact versions in tarballs.

```sh
pnpm release:prepare
```

Release preparation pins the CLI to `https://api.playbooks.ai` and `https://www.playbooks.ai` and checks both packed entry points. Local Vite builds still use your environment files. Runtime `PLAYBOOKS_API_URL` overrides still work.

This updates all manifest versions, refreshes the workspace lockfile, runs lint/type checks, builds SDK → CLI → MCP, and packs into ignored `artifacts/<version>/`. It validates packed manifests and installs all three tarballs in a temporary directory to verify ESM/CommonJS imports and declarations, CLI help/version, and MCP initialization and tool discovery. Installation may require registry access. The temporary installation is removed afterward. `release.json` records artifact SHA-512 integrity in publication order only after verification succeeds. Python preparation also synchronizes its version, builds a wheel and source distribution, and adds their SHA-512 integrity to `release.json`. The isolated compatibility verifier covers the npm artifacts. Python distribution construction does not establish runtime or live platform acceptance. No package is published and no Git tag is created.

Before a public release, verify the chosen version is unused for every package and verify publishing access to npm and PyPI, including availability of the `playbooks-sdk` Python distribution name. Prepare and review the artifacts from the intended release commit. Publish those exact tarballs in SDK → CLI → MCP order, confirming each registry artifact and exact dependency before continuing. Publish the exact prepared Python wheel and source distribution to PyPI and verify their hashes against the manifest. Only after all npm and Python artifacts match should the shared `v<version>` release tag be created and pushed. Do not run package-local version/deploy scripts.

If publication stops partway, keep the original artifacts and compare already-published `dist.integrity` values with `release.json`. Resume only missing packages when all existing artifacts match. Never overwrite or rebuild a published version. An integrity mismatch requires investigation and a new shared version. Publication is not atomic across packages or registries.
