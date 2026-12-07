# Playbooks CLI

Use `@playbooks/cli` through the `playbooks` executable for terminal and shell automation. For application code, use [`@playbooks/sdk`](../sdk/README.md). CLI delegates every platform operation to a named SDK resource method; it owns local credentials, confirmations, filesystem access, output, and exit codes. Server owns permissions, billing, and execution.


Manage Playbooks resources from your terminal. Use a saved workspace or pass `--workspace` per command. Identify existing projects explicitly with `--project`.

## Install

Requires Node.js 22.12 or newer.

```sh
npm install --global @playbooks/cli
```

## Connect

Run `playbooks login` from an interactive terminal and sign in to Playbooks in a browser on the same computer.

```sh
playbooks login
playbooks workspace use
playbooks projects
```

Browser sign-in saves an automatically renewed CLI session in a credentials file beside the CLI config with owner-only permissions on Unix. `playbooks logout` revokes that session and clears the saved Workspace. `playbooks status` shows whether the CLI is using your browser session, a stored developer key, or an environment key.

For automation, provide `PLAYBOOKS_TOKEN` through your secret manager. Alternatively, pipe a key to `login --token-stdin` to store it locally. Use a scoped developer API key from Playbooks Account settings. Application API keys cannot authenticate the CLI. Never put keys in command arguments or project references.

`workspace current` shows the saved workspace. `workspace clear` clears local selection without leaving membership or signing out. Commands never silently switch tenants.

## Work with Projects

```sh
playbooks project create --data '{"name":"Customer portal"}'
playbooks project settings --project abc
playbooks project open --project abc
```

Commands targeting an existing project require `--project`; listing and creation do not. Projects are not saved in local context. The project must belong to the authorized workspace used for that invocation.

Workspace selection is optional. Interactive work can use a saved default; automation can provide both identifiers:

```sh
playbooks workspace use --workspace acme
playbooks project logs --project abc
playbooks project logs --workspace acme --project abc
```

An explicit `--workspace` overrides the saved workspace for one invocation without changing it. If neither is available, the command fails. Invalid or unauthorized targets never fall back to another workspace.

Sites own production independently of Projects. Use `project sites --project abc` or `sites --workspace WORKSPACE_UUID` to discover destinations. Inspect `site release-options --site SITE_UUID`, select the saved source revision and component, then run `site preflight --site SITE_UUID --data '{"sourceRevision":"SAVED_REVISION","componentKey":"website"}'`. Resolve blockers and pass its exact source, component, current release and configuration revisions to `site deploy --site SITE_UUID --data <reviewed-json> --yes`. Add `--wait` to observe completion for up to five minutes. `site redeploy` deploys retained content with updated Site configuration. These operations can incur charges; interruption does not cancel accepted remote work. Use `site release --site SITE_UUID --release RELEASE_UUID` to resume observing the accepted release, or `site releases --site SITE_UUID` to recover its ID.

## Operator messages and runs

Submit a message, inspect its runs, then follow a specific attempt:

```sh
playbooks project message create --project portal --conversation CONVERSATION_UUID --data '{"text":"Review authentication","mode":"plan"}' --yes
playbooks project runs --project portal --message 123
playbooks project run stream --project portal --run 456
```

Workspace operators use `workspace messages`, `workspace message`, `workspace message create`, `workspace message update`, `workspace runs`, and `workspace run stream`. Creation may execute or steer work and incur usage; server preferences apply when mode and delivery mode are omitted. It may instead queue a message, request clarification, or return a comment without a run. Acceptance is not completion.

Message commands require `--conversation <uuid>`. Use `workspace conversation`, `project conversation`, or `project conversations` to inspect conversation identifiers. Create a new Project conversation explicitly with `project conversation create` when needed. Project messages use the conversation's latest branch unless `--branch <numeric-id>` is supplied. If no branch is recorded, choose one from `project branches`.

Messages support `text`, `mode` (plan/execute), `modelId`, `deliveryMode` (queue/steer), and `replyToMessageId` in `--data`. Both message submission commands support `idempotencyKey`; Project submission additionally supports `maxCredits`. Workspace submission generates a key when omitted and reports it if the response is uncertain. Retry identical data with that same key to avoid duplicate work. Prefer `--data -` for sensitive text. Project messages are sandbox-only. Only pending queued messages can be updated, using `text`, `queuedMode`, or `queuedModelId`. Message deletion cancels queued work, retaining history.

Message lists accept `--cursor <cursor>` and `--page-size 1-100`. Use the Server-provided `meta.nextCursor` as `--cursor` while `meta.hasMore` is true; output-message IDs and rendered message counts are not pagination cursors. Run lists accept `--message` and zero-based pagination. `project run --project portal --run 456` returns the run and available input/output; attempts are never selected automatically.

Project and Workspace streams only observe; opening or reconnecting a stream never starts execution and requires no confirmation. Terminal streams show text; `--json` or piped output emits newline-delimited `{ event, data }` records, followed by a `run-status` event when the Server sends an authoritative finish. Closing the connection alone does not establish completion. Streams do not support `--select`.

Streams stop after 1,800 seconds by default; use `--timeout <seconds>` to change this. Connection and inactivity timeouts also apply. Waiting for input or approval is reported separately from completion. Failures and incomplete streams return a nonzero exit code. Streams never reconnect automatically, and Ctrl-C stops observation without canceling remote work. Interactive chat, approval submission, and run retry/cancel commands remain deferred.

## Conversation read state

Use `workspace messages --chat CHAT_UUID --conversation CONVERSATION_UUID --json` to load a Chat history window. Pass that window's `meta.readObservedAt` and the last reviewed message ID to `workspace chat conversation read --chat CHAT_UUID --conversation CONVERSATION_UUID --observed-at TIMESTAMP --through-message-id MESSAGE_ID`. Use zero for empty history. When a scoped developer key omits Workspace ownership from a conversation response, supply the owning `--chat` to Chat conversation, message, and Plan commands.

## Sources and Artifacts

Use the `workspace chat` or `project` prefix with the owning resource UUID. List supplied inputs with `sources`. Use `workspace chat source` or `project source get` to inspect one. Source inspection, preview, download, and copying require `--source`, `--version`, and `--conversation` from the Source list. Run `source copy-target` before `source copy-to-file-system` and submit the returned revision and a new destination path in `--data`. Project copies also require the returned `branchId` as `expectedBranchId`.

Use `artifacts` and `artifact versions` to find the Artifact and version IDs. Use `--version` on get, export, and supported viewing or download operations for an exact saved version. Chat and Project support opening, preview, download, registration, preparation, and metadata updates. Source preview/download and Artifact export/download return `data.contentBase64`. Artifact preview returns HTML data, and open returns viewing information for the isolated preview host.

## Resource sharing

`playbooks shared resources --type all` lists accepted external Chat and Project grants. Use `--type chats|projects`, `--limit`, and the returned `nextCursor` with `--cursor` to page. External access does not make the owning Workspace a switcher destination.

`playbooks resource members|invitations|visibility|grant|update-grant|revoke|invite|resend|revoke-invitation` addresses a selected `--kind chats|projects`, `--resource` UUID, and owning `--workspace` UUID. Mutations require `--yes`; visibility takes `--data '{"visibility":"private","revision":1}'`. Grant/update takes `--member` and `--data '{"role":"editor"}'`. Project grant creation uses a numeric User ID, while update/revoke use the returned numeric collaborator ID. Chat members use User UUIDs; `--member self` removes your own direct grant. Invitations use an email and role, and resend/revoke use `--invitation`. Server authorization remains authoritative.

## Explore templates and publish to the Marketplace

```sh
playbooks projects --json --select uuid,name,status
playbooks templates --kind project --view discover --query portal --json
playbooks template --template TEMPLATE_UUID --json
playbooks templates --kind project --view following --workspace YOUR_WORKSPACE_UUID
playbooks project update --project abc --data '{"description":"Customer support app"}'
```

Browse work published to the Marketplace through `templates`, `categories`, `collections`, and `creators`. Pass a listing UUID from the results to `template` to inspect it. Use `templates --kind all` to include Chat, Project, and Workspace listings. `templates` accepts one category UUID from the returned facets. The Following view uses your developer key and the selected Workspace, or an explicit `--workspace`; other views use anonymous public discovery. Creators are public Workspace profiles. Owned Templates are separate: use `workspace templates`.

Publish a template to offer a reviewed, reusable version. To share the existing Chat or Project with another person, use `resource invite` under Resource sharing. Template drafts start with `workspace chat|project template create --chat|--project ID`; the matching `draft` commands read without creating. `workspace template update --template ID --data -` changes listing metadata, including optional `liveUrl`. Playbooks derives package content from the current authorized source. Review `workspace template source --template ID`, then run `workspace template publish --template ID --yes` (optional `--data '{"bump":"minor"}'`); the CLI obtains and binds current revisions automatically. Review conflicts before retrying. `workspace template unpublish|archive|restore|delete --template ID --yes` uses an empty request body and explicit confirmation.

Use `workspace template remix --template TEMPLATE_UUID --workspace DESTINATION_WORKSPACE_UUID --data ... --yes` with the published `versionId` and a stable `idempotencyKey`. An eligible Chat or Project template creates an independent resource in the selected Workspace. To install a Workspace template, use Explore in the app. It creates a new private Workspace.

After a Chat remix, `workspace chat template setup --chat ID` lists importable Files, Designs, and Skills plus connection setup requirements. Import installs selected resources in the destination Workspace without assigning them to the Chat. The remix already restores eligible working files and Artifact editing assets into the Chat. Read each selected item with `workspace chat template item --chat ID --category files --key PACKAGE_KEY` before `workspace chat template import --chat ID --data '{"category":"files","keys":["PACKAGE_KEY"],"acknowledgment":true,"idempotencyKey":"UUID"}' --yes`. Retry an uncertain import with the same key. Connector and MCP access requires separate setup.

Use category identifiers returned by `categories`; example identifiers are placeholders. Supported lists accept `--sort name:asc` or another field and direction shown in their help.

Plural resource names list records; singular names address one record, such as `site release --site abc --release def`. Mutations follow the resource name. `--file-id` identifies a File; binary transfers continue to use `--upload` and `--output`.

Structured input uses `--data` with a JSON object or `--data -` for stdin, up to 1 MB. Paths are not interpreted as input files:

```sh
cat settings.json | playbooks project settings update --project abc --data -
```

Prefer stdin for sensitive or large payloads: inline arguments can appear in shell history and process inspection. Help examples use placeholders such as `CURRENT_REVISION` and `BASE64_CONTENT`; replace these with current server values or actual encoded content.

Piped output is JSON automatically. Responses retain `{ data, meta? }`; errors go to stderr as `{ error }` with a nonzero exit code. Paginated lists use zero-based `--page` and `--page-size`; full-list endpoints do not expose pagination. Search remains available where supported. Command help lists only supported options.

Resource lists are always paginated: `--page` defaults to 0 and `--page-size` defaults to 20 (maximum 100). Use `meta.hasMore` to continue.

`--include` fetches allowed inline relations on templates and projects; `--select` selects fields from the returned data, including nested fields. For example: `playbooks project --project abc --include type --select uuid,name,type.name`. File lists and project design/skill libraries support `--available` to include available or inherited resources.

Project logs use cursor pagination: `playbooks project logs --project abc --query error --page-size 50`. Pass the returned `meta.nextCursor` as `--cursor` to fetch the next page; a null cursor means there is no next page. Logs accept `--cursor` and `--page-size`, with sizes from 1–100 (default 20).

Workspace context is stored in `~/.config/playbooks/config.json`, with separately protected credentials alongside it. Use `--config <path>` consistently for isolated automation contexts. Environment keys are never saved. Previously saved project identifiers are ignored; existing workspace selection and credentials remain usable.

## Find Commands

```sh
playbooks --help
playbooks project create --help
playbooks mcp install codex
```

Root help lists all commands by their full names; command help shows supported options and input fields. Private resources require an authorized workspace, supplied explicitly or through saved selection. Settings and resource output preserve owned/inherited distinctions supplied by the server. Revision-checked edits require the current revision. File downloads refuse to overwrite existing files.

`project sandbox` shows the current configuration. Submit numeric `resources` with `project sandbox configure --data`; the fields are `cpu`, `memoryGiB`, and `storageGiB`. The Server validates each field and reports its limits when a value is unsupported. Include the current `expectedVersionId` and a stable `idempotencyKey` in the data for resource changes, then reuse the key after an uncertain resize response. Save resources separately from services and network. The platform manages Sandbox lifecycle automatically. Service changes require `expectedVersionId`; provide service environment values through stdin.

`completion print bash` and `completion print zsh` print shell completion definitions, including operator message/run commands. Local MCP installation is separate from platform MCP configuration. Interactive Workspace Chat conversations are not supported.

DNS edits apply to Playbooks-managed zones; adding an external domain does not move its DNS. Domain purchases/renewals and direct Sandbox start/stop remain in the web application.

## Development

```sh
pnpm install --frozen-lockfile # from the repository root
pnpm lint
pnpm typecheck
pnpm build
```

`PLAYBOOKS_API_URL` selects an API origin for local development; use an isolated config. HTTPS is required outside loopback. Browser credentials are bound to both the API origin and the sign-in issuer. Set `PLAYBOOKS_AUTH_URL` when using a custom issuer. Platform journeys live in `playbooks-auto`; the root Clients integration suite exercises SDK, CLI, and MCP together against a dedicated local Workspace. See the [local integration instructions](../../README.md#local-integration-tests).

Support: support@playbooks.ai

Development and shared release preparation are documented in the [workspace README](../../README.md).

## SDK and agent integration

CLI flags and JSON output remain the terminal contract. CLI and SDK pages start at 0 and preserve Server metadata. `--json` produces plain API data rather than SDK resource internals. File transfers with local paths refuse to overwrite existing downloads. Content commands that return Base64 write it to the response. Mutations retain their confirmation requirements.

Use `playbooks mcp install codex` to configure the [MCP package](../mcp/README.md) for an agent client. MCP calls this executable; neither package should be imported as an application API client. Use the SDK for that purpose.

For local development before publication, run `node packages/cli/dist/index.cjs --help` from the workspace root after building. Shared versioning, isolated tarball verification, and release preparation are described in the [workspace README](../../README.md).

## Workspace Inbox

```sh
playbooks workspace inbox --workspace WORKSPACE_UUID --view attention --page 0 --page-size 20
playbooks workspace inbox count --workspace WORKSPACE_UUID
playbooks workspace inbox read --workspace WORKSPACE_UUID --conversation CONVERSATION_UUID --data '{"throughMessageId":456,"branchId":123}'
playbooks workspace inbox read-all --workspace WORKSPACE_UUID --yes
```

List filters mirror the web Inbox: `--view attention|mentions|all`, `--scope all|workspace|project:<uuid>`, `--type all|approval|question|review|failure|mention|reply|report`, and `--search`. `--conversation` selects a conversation directly and bypasses other filters. JSON output preserves counts and source scopes in page metadata. Listing does not mark conversations read.

Use the actual loaded message ID when marking read; Project conversations also require the matching branch ID. Read receipts do not approve requests or execute work. `read-all` applies to every accessible conversation in the Workspace, regardless of list filters, and requires confirmation in noninteractive use.

## Managed Agent builder conversations and Project Tests

Use `project agent conversation` with `--project`, or `site agent conversation` with `--site`, and select the managed Agent with `--agent`. Builder conversations belong to the authenticated person in the selected environment. A Project defines its managed Agents. A Site exposes the Agent definitions included in its selected release.

`project agent-access` and `site agent-access` inspect application runtime access in that exact Project development or Site production environment. The matching `update` commands enable or disable runtime access for that environment. Builder conversations use the scoped commands above.

Read a released Agent with `site agent settings --site SITE_UUID --agent AGENT_UUID`. Use the returned `settingsRevision` as `expectedRevision` in `site agent settings update --yes --data ...`. Supply `enabled` to disable or restore the Agent and `bindings` to set the exact Site connection overrides. An empty array restores inherited connections. The released Agent’s definition revision is separate from these settings.

Use `site agent mcp-bindings --preparation draft --site SITE_UUID --agent AGENT_UUID` before the first release or when preparing an updated source revision. Save with `preparation: "draft"`, the returned `settingsRevision` and `sourceRevision` as `expectedRevision` and `expectedSourceRevision`, and the selected `mcpBindings`. For an active release, omit `preparation`.

Shared Project commands accept `--target-test <environment-uuid>` alongside the parent `--project` and `--workspace`. The selection leaves saved context intact.

```sh
playbooks project settings --workspace WORKSPACE_UUID --project PARENT_UUID --target-test TEST_UUID --json
playbooks project agent conversation list --workspace WORKSPACE_UUID --project PARENT_UUID --agent AGENT_UUID --json
playbooks project usage --workspace WORKSPACE_UUID --project PARENT_UUID --target-test TEST_UUID --json
playbooks project tests --workspace WORKSPACE_UUID --project PARENT_UUID --json
playbooks project test operation --workspace WORKSPACE_UUID --project PARENT_UUID --test TEST_UUID --operation OPERATION_UUID --json
```

`project run control`, `project run cancel`, `project run replace`, `project conversation create`, `project conversation fork`, and `project message respond` use shared child execution APIs. Replacement retains history and does not undo side effects; use a new durable `idempotencyKey` for the replacement and preserve it on retry. Fork data uses `submissionKey` and an optional `throughMessageId`. Structured responses use the current prompt's response `parts` and an idempotency key. Mutations that can approve or start work require `--yes` in noninteractive mode.

`project test create --data ... --yes` and `project test action --test ... --action ... --data ... --yes` manage parent-owned Tests. Actions support test/data, sleep, refresh, reset-workspace, reset, delete, stop and preview-start/stop/restart. Preserve `requestKey` on retry. Stop requires `operationId`; destructive reset/delete actions also require `revision` and `confirm: true` in the body. The server enforces admission and maintenance restrictions. Use shared `project update` and `project settings update` with child targets and current revisions for configuration.

`project budget` and `project budget update` also accept child targets; removing a child allowance does not remove ancestor limits. Run `--help` on a command for its supported options.
