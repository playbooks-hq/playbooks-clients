# Playbooks MCP server

Manage Playbooks from Codex, Claude Code, Cursor or VS Code. Ask your assistant to find a Chat, fix the dates in a guide or review a Project. The local MCP server uses the Playbooks CLI for authentication and requests.

[Connect Codex](#connect-codex) · [Try an edit](#update-an-event-guide) · [Permissions](#choose-tools) · [Manual setup](#manual-setup) · [Troubleshooting](#troubleshooting)

## Connect Codex

Use Node.js 22.12 or newer and matching CLI and MCP versions. For an unpublished build, use the [local setup instructions](https://github.com/playbooks-hq/playbooks-clients/blob/main/CONTRIBUTING.md#try-a-local-build). The installer uses the registry.

Once 2.0.0 is published, run these commands in a terminal. Complete browser sign-in before installing the connection.

```sh
npm install --global @playbooks/cli@2.0.0
playbooks login
playbooks status
playbooks mcp install codex
playbooks doctor
```

For another client, replace `codex` with `claude`, `cursor` or `vscode`. The doctor command checks authentication and local Codex registration. Reconnect your assistant, then try this prompt.

> Call `playbooks_help` and tell me which Playbooks tools are available. List my Workspaces and wait for me to choose one.

You should see the running MCP version, enabled tools and accessible Workspaces. For reusable workflows, add [Playbooks Skills](https://github.com/playbooks-hq/playbooks-skills) to your assistant.

**Keep sign-in outside the conversation.** For automation, supply a scoped developer key through `PLAYBOOKS_TOKEN` in the server environment. Keep credentials out of prompts, tool arguments and project files. Application keys cannot authenticate the CLI.

## Update an event guide

Start with a read. An assistant must pass the Workspace explicitly for private calls, plus the Project for existing Project work. The CLI's saved Workspace does not select a target for MCP.

> In the Events Workspace, find the Workshop guide Chat. Read index.html and show me where October 10–11 appears. Propose changing it to October 16–17. Validate the edit and show me the result before saving.

Check the Workspace, Chat, path and proposed change. If they match, authorize that edit.

> Save the reviewed change against the same revision. Read the file back, check the preview and report the new revision. Leave the Site alone.

For a shared Doc, try a different prompt.

> Find the Workshop schedule Doc in the Workshop planner Project. Show me who can see it and the proposed date change. Wait for approval before saving a checkpoint on that same Artifact.

A checkpoint can reach public viewers immediately. [Review the file and Artifact workflows](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/content.md) for the exact tools and revision checks.

## Choose tools

The default groups cover direct edits, Operator work and discovery. For an inspection-only session, append `--read-only` to the server arguments and reconnect. This removes tools marked as mutating, including local file writes. Server permissions still apply.

| Toolset | Contents | Default |
| --- | --- | --- |
| `core` | Identity, grants, Chat discovery and creation, working files, Projects, Artifact inspection and edits, Site inspection and preflight | Yes |
| `operator` | Chat and Project conversations, messages, Command discovery and run inspection | Yes |
| `discovery` | Public Templates, categories, collections, creators | Yes |
| `sites` | Site administration, deployment, recovery, logs and analytics | No |
| `templates` | Workspace-owned listings and lifecycle | No |
| `workspace` | Workspace administration, resource visibility and sharing, configuration, Command management, financial observations, Chat conversations and Workers | No |
| `project` | Project configuration, source, checkpoints, administration, scheduled messages | No |
| `local` | Browser opening, file transfers, source import, export | No |

`--toolsets` replaces the default selection. To add Project administration, use `--toolsets core,operator,discovery,project`. Use `playbooks_help` to inspect a tool's input schema. Confirm actions only after reviewing the target and impact. The client sends `confirm: true` alongside `data` for an approved action.

- [Operator requests](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/operators.md) can consume credits. Ask the assistant to check the selected run before reporting completion.
- [Site releases](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/projects-and-sites.md) require separate authorization. Verify the serving release.
- [Sharing and invitations](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/workspace.md) can change who sees your work.

## Reusable Chat Commands

Use `playbooks_workspace_commands` to discover Command UUIDs and revisions within a Workspace. Supply `data.command` as `{ "uuid": "<command UUID>", "revision": "<active revision UUID>" }` to `playbooks_workspace_message_create` for one ordinary Chat message. Review the objective and the selected revision before confirming submission. The Command applies only to that message.

Enable the `workspace` toolset to create, edit, duplicate, archive, restore, delete, validate, import and export Commands. Inspect the saved Command before changes. For updates and duplication pass the reviewed revision in `data.revision`, and for archive, restore and deletion pass `revision` alongside the Command UUID. Confirm approved library mutations with `confirm: true`.

Use `playbooks_workspace_command_export` to retrieve the portable version 1 definition. Pass the definition and explicit destination Workspace bindings to `playbooks_workspace_command_validate`, then review the result before calling `playbooks_workspace_command_import`. These tools exchange JSON directly; for local files, use the CLI.

## Manual setup

Merge the relevant entry into your existing client configuration. These examples require the 2.0.0 registry package.

### Claude Code and Cursor

Use `~/.claude.json` or `~/.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "playbooks": { "command": "npx", "args": ["-y", "@playbooks/mcp@2.0.0"] }
  }
}
```

### Codex

Use `~/.codex/config.toml`.

```toml
[mcp_servers.playbooks]
command = "npx"
args = ["-y", "@playbooks/mcp@2.0.0"]
```

### VS Code

The installer uses `~/.vscode/mcp.json`. For project configuration, merge this entry into `.vscode/mcp.json`.

```json
{
  "servers": {
    "playbooks": { "type": "stdio", "command": "npx", "args": ["-y", "@playbooks/mcp@2.0.0"] }
  }
}
```

Append server options to `args` as separate entries. On Windows, use the CLI installer, which configures `cmd /c npx`. Do not replace unrelated client settings.

The default CLI config is `~/.config/playbooks/config.json`. For a custom location, pass `--config` and the same absolute path used at login as separate arguments. Reconnect after changing options.

## Troubleshooting

| Symptom | Next step |
| --- | --- |
| No Playbooks tools | Run `playbooks status`, check versions and reconnect the editor. |
| One tool is missing | Check `playbooks_help` for disabled groups or read-only restrictions. |
| Access denied | Verify the owning Workspace, resource ID and developer key permissions. |
| Timeout or excessive output | Calls have a 120-second and 8 MiB limit. Narrow the query, select fields or use the CLI for large files. |
| Interrupted save or run | Read current state before retrying. Canceling a local request leaves accepted remote work running. |

MCP returns JSON text and structured results. Use the CLI for streaming, browser sign-in and interactive sessions.

[Playbooks Docs](https://www.playbooks.ai/docs) · [MCP overview (Markdown)](https://www.playbooks.ai/docs/mcp/overview.md) · [CLI guide](https://github.com/playbooks-hq/playbooks-clients/blob/main/packages/cli/README.md) · [Support](mailto:support@playbooks.ai)
