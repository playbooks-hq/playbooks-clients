# Playbooks MCP

Use `@playbooks/mcp` as a local stdio server in your agent client. It is an executable integration package, not an application API library; use [`@playbooks/sdk`](../sdk/README.md) in backend code and [`@playbooks/cli`](../cli/README.md) in a terminal.


Use Playbooks Workspaces, Projects, Templates, and Operators from an MCP client. This local stdio server delegates operations to the Playbooks CLI; the CLI and Server own authentication, permissions, validation, and execution.

## Requirements

- Node.js 22.12 or newer.
- A compatible `@playbooks/cli` from the same coordinated Clients release. Startup verifies the required CLI capabilities.
- A Playbooks browser session saved by the CLI, or a scoped developer API key supplied through the CLI or as `PLAYBOOKS_TOKEN`. Application API keys are not supported.

Authenticate outside the agent conversation:

```sh
playbooks login
playbooks status
playbooks mcp install codex
```

Complete sign-in in your browser before starting MCP. The installer also accepts `claude`, `cursor`, and `vscode`. Never put credentials in tool arguments or project references.

## Configuration

Prefer the CLI installer. For manual configuration replace `VERSION` with the matching published CLI version from `playbooks --version`. After reconnecting, check the running version and available tools with `playbooks_help`. Earlier releases may expose a different catalog.

```sh
npx -y @playbooks/mcp@VERSION
npx -y @playbooks/mcp@VERSION --toolsets core,operator,discovery,project
npx -y @playbooks/mcp@VERSION --toolsets all --read-only
npx -y @playbooks/mcp@VERSION --config /absolute/path/config.json
```

The default config is `~/.config/playbooks/config.json`. Use the same `--config` path when authenticating with the CLI. The config is fixed for an MCP connection; tools cannot change credentials or saved Workspace selection.

Private tools require an explicit `workspace`. Tools targeting an existing Project also require `project`. Saved CLI context is visible through `playbooks_status` but never supplies an implicit mutation target.

| Toolset | Contents | Default |
| --- | --- | --- |
| `core` | Identity, grants, Chat discovery and creation, working files, Projects, Artifact inspection and edits, Site inspection and preflight | Yes |
| `operator` | Chat and Project conversations, messages and run inspection | Yes |
| `discovery` | Public Templates, categories, collections, creators | Yes |
| `sites` | Site administration, deployment, recovery, logs and analytics | No |
| `templates` | Workspace-owned listings and lifecycle | No |
| `workspace` | Workspace administration, resource visibility and sharing, configuration, financial observations, Chat conversations and Workers | No |
| `project` | Project configuration, source, checkpoints, administration, scheduled messages | No |
| `local` | Browser opening, file transfers, source import, export | No |

`--toolsets` replaces the default selection; `all` enables every group. `--read-only` removes tools marked as mutating regardless of group selection, including local file writes. It narrows the MCP tool surface; Server permissions remain authoritative. Restart the MCP connection after changing options.

`playbooks_help` lists the enabled tools and can show an individual tool's input schema. Lookup accepts host-normalized underscores for hyphens and distinguishes disabled groups from unknown tools and read-only restrictions. Command names map directly to tools: `project message create` becomes `playbooks_project_message_create`.

The `templates` toolset provides listing discovery, owned listing metadata, and lifecycle actions. Open Playbooks to review and publish a source version or remix a listing in Explore. A Workspace template bundles eligible Artifacts, Site editing copies, and Workspace settings into a new private Workspace. A previously adopted Chat's `playbooks_workspace_chat_template_setup` lists safe import options. Use `playbooks_workspace_chat_template_item` to inspect immutable content before `playbooks_workspace_chat_template_import`, which requires package keys, an idempotency key, acknowledgment, and `confirm: true`. Connector and MCP setup remains separate.

Owned Template lifecycle tools `playbooks_workspace_template_unpublish`, `playbooks_workspace_template_archive`, `playbooks_workspace_template_restore`, and `playbooks_workspace_template_delete` require `confirm: true` and take an optional empty `data` object. Public discovery accepts `kind: "all"` to include Artifact, Site, and Workspace templates.

## Content and conversation state

The `workspace` toolset covers Chat Sources and Artifacts and the `project` toolset covers Project Sources and Artifacts. Source tools list, get, preview, download, review copy targets, and copy exact versions into the File system. Copying requires a reviewed destination revision and path. Project copies also require `expectedBranchId` from the target. Use `playbooks_project_source_get` for a supplied Source and `playbooks_project_source` for Git source control.

For existing Docs, Sheets and Custom Artifacts, `core` includes list, get, versions, preview, source and revise. Use `playbooks_workspace_chat_artifact_source` or `playbooks_project_artifact_source` with the owning Workspace, resource and Artifact. Review visibility, public access and grants. A new checkpoint may be visible immediately. Send the complete edited `typedSource`, a stable UUID as `requestId` and the reviewed `versionId`, `sourceRevisionId` and `audienceRevision` as `expectedVersionId`, `expectedSourceRevision` and `expectedAudienceRevision` inside `data` to `playbooks_workspace_chat_artifact_revise` or `playbooks_project_artifact_revise`. Set `confirm: true` outside `data` for the approved save. Verify by reading the source again. On conflict, reload and reconcile. Identical retries must reuse the request ID.

A Custom source can contain `collection`, `view` or both. Keep both parts and any local assets when revising a checkpoint. Only Custom Artifacts qualify for Marketplace publication.

Artifact workflows list and inspect retained versions, export selected versions, prepare from saved content, and update metadata. They also support opening, previewing, downloading, and registration. Byte operations return Base64. Use the SDK or direct CLI for larger files. MCP caps CLI output at 8 MiB, which allows roughly 6 MiB of raw bytes. Preview HTML and viewing information refer to the isolated Artifact host and are returned as data.

Use `playbooks_workspace_messages` with `chat` and `conversation` to load Chat history. Pass the same targets, `meta.readObservedAt`, and the last reviewed message ID to `playbooks_workspace_chat_conversation_read` as `observedAt` and `throughMessageId`. Use zero for empty history. History reads preserve read state. Workspace Inbox receipts use their own tools.

Site deploy, redeploy, and rollback return an accepted release receipt. Inspect its UUID with `playbooks_site_release` to observe progress.

## Resource sharing

`playbooks_shared_resources` lists accepted external Chat, Project, and Artifact grants with `type`, `limit`, and `cursor`. Resource access tools in the `workspace` toolset use an explicit owning `workspace`, `kind`, and `resource`. They list direct members and invitations, change Workspace/private visibility with an exact revision, manage direct Viewer/Editor/Admin grants, and invite, resend, or revoke external invitations. Chat members use User UUIDs; Project grant creation uses a numeric User ID, while updates and revocation use returned collaborator IDs. Mutating tools require `confirm: true`; Server permissions remain authoritative.

## Run Project work

To edit Chat files directly, use `playbooks_workspace_chats` and `playbooks_workspace_chat` to resolve the target. Pass explicit `workspace` and `chat` to `playbooks_content_list` and `playbooks_content_read`. Use the [CLI batch format](../cli/README.md#chat-working-files) in `data` for `playbooks_content_apply`. Validate with `data.dryRun: true`. To save, omit dryRun and pass `confirm: true` after review. Read back the new revision and use `playbooks_content_preview` for supported previews. A local ZIP download requires `local` and cannot run in read-only mode.

Use `playbooks_workspace_list` to find an authorized Workspace, then call `playbooks_projects` with `{ "workspace": "WORKSPACE_UUID" }`.

To submit Operator work, call `playbooks_project_message_create`:

```json
{
  "workspace": "WORKSPACE_UUID",
  "project": "PROJECT_UUID",
  "conversation": "CONVERSATION_UUID",
  "data": { "text": "Review authentication", "mode": "plan", "idempotencyKey": "UNIQUE_REQUEST_KEY" },
  "confirm": true
}
```

Acceptance may mean queued work, clarification, a comment, or a run. Inspect the returned message and use `playbooks_project_runs` and `playbooks_project_run` to observe an explicitly selected attempt. Waiting is not completion. Message deletion cancels queued work and retains history; it does not cancel an active run.

For a Site release inspect `playbooks_site_release-options` and `playbooks_site_preflight`. After authorization use `playbooks_site_deploy` from the `sites` group for that exact destination and revision. Follow the returned release with `playbooks_site_release` and verify the serving release. Deployment and Operator execution can incur usage charges.

Tools use structured `data` objects, delivered to the CLI through stdin. Fields such as revisions, idempotency keys, permissions, and budgets retain their CLI/Server meaning. A `confirm` field defaults to false and maps to the CLI's `--yes`; the calling client remains responsible for obtaining user authorization.

Results preserve `{ data, meta? }` and inline relations, with both JSON text and structured content. Errors use `{ error: { status, title, description, source?, debug? } }`. List tools expose only their supported pagination: zero-based `page`/`pageSize` (default 0/20, maximum size 100), message, log, and search `cursor`/`pageSize`. Preserve the returned cursor rather than deriving one from record counts.

Calls are bounded to 120 seconds and 8 MiB of output. Narrow queries or use `select` for large results. Canceling an MCP request stops the local CLI process, not accepted remote work. Inspect state before retrying uncertain mutations; reuse the same idempotency key and identical input where supported. Streaming, automatic polling, login/logout, and arbitrary CLI execution are not exposed.

## Manual Client Setup

For Claude (`~/.claude.json`) and Cursor (`~/.cursor/mcp.json`), merge this entry into `mcpServers`:

```json
{
  "mcpServers": {
    "playbooks": { "command": "npx", "args": ["-y", "@playbooks/mcp@VERSION"] }
  }
}
```

For Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.playbooks]
command = "npx"
args = ["-y", "@playbooks/mcp@VERSION"]
```

For VS Code project configuration (`.vscode/mcp.json`):

```json
{
  "servers": {
    "playbooks": { "type": "stdio", "command": "npx", "args": ["-y", "@playbooks/mcp@VERSION"] }
  }
}
```

Append server options to `args` as separate entries. On Windows, use the CLI installer, which configures `cmd /c npx`. Do not replace unrelated client settings.

## Development And Release

```sh
pnpm install --frozen-lockfile # from the repository root
pnpm lint
pnpm typecheck
```

Point a development MCP client at `node /absolute/path/playbooks-clients/packages/mcp/dist/index.cjs` after explicitly building the package. The adapter resolves the installed CLI package's declared executable; it does not fall back to a global CLI. No sibling checkout is read at runtime.

All three packages share one version. `workspace:*` dependencies become exact matching versions in packed artifacts. Run `pnpm release:prepare 2.0.0` from the workspace root to validate SDK → CLI → MCP, including initialization and tool discovery from an isolated installation. Runtime startup also verifies that the installed CLI supports every enabled tool. Publication is a separate operation; see the workspace release instructions.

Platform test authoring belongs to `playbooks-auto` under separate scope. Live mutations and external-provider checks require an authorized environment. Static checks do not establish live execution acceptance.

Development and shared release preparation are documented in the [workspace README](../../README.md).

## Execution model

Tool calls flow through **MCP → CLI → SDK → Server**. MCP declares tool schemas, explicit Workspace and resource targets, toolset filtering, confirmations, and cancellation behavior. The CLI uses resource-oriented SDK methods underneath. Use `playbooks_help` to inspect the current schema for any enabled tool.

Authenticate through the CLI or `PLAYBOOKS_TOKEN`, never through tool arguments. A mutation may start remote work before observation ends. Inspect its returned identifiers and status; a canceled tool call does not imply that accepted work was canceled. A read-only toolset limits exposed tools but does not replace Server authorization.

## Chat scheduled messages

The `workspace` toolset provides `playbooks_workspace_chat-schedules`, `playbooks_workspace_chat-schedule`, and its `preview`, `create`, and `update` operations. Create each schedule with one self-contained instruction, explicit references and attachments, and timing. `originConversationId` is optional provenance; each occurrence starts a fresh Chat conversation under current authority. Creation does not run work. Inspect the revision before changing it; reuse the same run idempotency key after an uncertain response. Read occurrence history for its exact conversation, completion, and resolved model.

## Workspace Inbox

The `workspace` toolset includes `playbooks_workspace_inbox`, `playbooks_workspace_inbox_count`, `playbooks_workspace_inbox_read`, and `playbooks_workspace_inbox_read-all`. All require an explicit Workspace. List/count are available in read-only mode; read mutations are excluded. Listing supports the web Inbox filters and retains counts and source metadata.

Marking a conversation read requires its UUID and `data.throughMessageId`, plus `data.branchId` for Project conversations. `read-all` requires `confirm: true` and applies across all accessible Workspace conversations, not the current filters. These tools acknowledge receipts without approving requests or executing work.

## Managed Agent conversations and Project Tests

Use `playbooks_project_agent_conversation_list` with the owning `project` or `playbooks_site_agent_conversation_list` with the owning `site`. Supply the exact managed `agent` and authorized `workspace` for either tool.

Project tools that support Test execution accept a `targetTest` UUID with the parent `project` and authorized `workspace`. They stay in the selected Test environment. Tools for unsupported capabilities return server errors.

The `operator` toolset includes run control/cancel/replace, conversation create/fork, and structured message responses. The `project` toolset includes Test inventory, operation inspection, create/action, and child usage/budget tools. Test management takes parent `project` plus `test`; it does not accept an execution target. Preserve request/idempotency keys on retries and provide current revisions and explicit confirmation where required. Read-only mode excludes all mutation tools. Tool results preserve server admission reasons, operation references and evidence; acceptance is not execution completion.
