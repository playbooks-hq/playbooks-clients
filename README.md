# Playbooks Clients

Use Playbooks from your application, terminal or AI assistant. You can update an event guide, ask an Operator to review it and decide when to release the changes to a Site.

## Choose a client

| I want to… | Start here |
| --- | --- |
| Build a Node.js backend or integration | [TypeScript SDK](packages/sdk/README.md) |
| Automate a report or run an async job | [Python SDK](packages/sdk-python/README.md) |
| Manage files from a script or work with an Operator in my terminal | [CLI](packages/cli/README.md) |
| Use Playbooks from Codex, Claude Code, Cursor or VS Code | [MCP server](packages/mcp/README.md) |
| Give an assistant step-by-step Playbooks guidance | [Playbooks Skills](https://github.com/playbooks-hq/playbooks-skills) |

## Installation

These examples target **2.0.0**. Until the packages are published, [run the clients from this checkout](CONTRIBUTING.md#try-a-local-build). Once published, install the client you need.

| Client | Install | Requires |
| --- | --- | --- |
| TypeScript | `npm install @playbooks/sdk@2.0.0` | Node.js 22.12+ |
| Python | `python -m pip install playbooks-sdk==2.0.0` | Python 3.11+ |
| CLI | `npm install --global @playbooks/cli@2.0.0` | Node.js 22.12+ |
| MCP | Install the CLI, run `playbooks login`, then `playbooks mcp install codex` | Node.js 22.12+ and an MCP client |

For both SDKs, create a developer key in **Account settings → Developers**. Keep it on your backend. For the terminal or an assistant, sign in through the CLI.

## Try one task

Start by listing your Workspaces. Pick one you recognize and find the Chat or Project that owns your work.

- **Change the dates in a guide.** [Edit the Chat files](guides/content.md), preview the saved revision and leave the live Site alone.
- **Update a shared document.** [Review the audience](guides/content.md#edit-an-existing-artifact) and save a checkpoint on the same Artifact.
- **Get a second opinion.** [Ask an Operator](guides/operators.md) to review the schedule. Requests can consume credits.
- **Go live.** [Check the Site and source revision](guides/projects-and-sites.md) before releasing changes.

## Resources

[Playbooks Docs](https://www.playbooks.ai/docs) · [API reference](https://www.playbooks.ai/reference) · [Workspace access and sharing](guides/workspace.md) · [Managed Agents](guides/operators.md#managed-agents) · [Contributing and releases](CONTRIBUTING.md)

For help, email [Playbooks Support](mailto:support@playbooks.ai). Report reproducible client bugs in [GitHub Issues](https://github.com/playbooks-hq/playbooks-clients/issues). Include your client version and a short example with credentials and private data removed.
