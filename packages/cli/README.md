# Playbooks CLI

Manage Playbooks from a terminal. Use commands to inspect a Project or change a file directly. Open an interactive conversation when you want a Playbooks Operator to help.

| I want to… | Run |
| --- | --- |
| Start a conversation or pick one up | `playbooks` or `playbooks resume` |
| Find my work | `playbooks projects` or `playbooks workspace chats` |
| Change the dates in a Chat file | [Read, review and save](#update-an-event-guide) |
| Change a shared Doc | [Edit the existing Artifact](#edit-an-existing-artifact) |
| Send one request from a script | [Use ask](#ask-once-from-a-script) |
| Connect Codex | [Install MCP](#connect-codex) |

## Installation

Use Node.js 22.12 or newer. For an unpublished build, follow the [local setup instructions](https://github.com/playbooks-hq/playbooks-clients/blob/main/CONTRIBUTING.md#try-a-local-build). Once 2.0.0 is published, install it with npm.

```sh
npm install --global @playbooks/cli@2.0.0
```

## Sign in and choose a Workspace

Run these commands in an interactive terminal. Complete sign-in in a browser on the same computer.

```sh
playbooks login
playbooks workspace list
playbooks workspace use
playbooks projects
playbooks workspace chats
```

Check the selection with `playbooks workspace current`. Use `--workspace` to override it for one command or `playbooks workspace clear` to clear it. Always pass `--project` for an existing Project.

In the examples, replace `W` with a Workspace UUID, `C` with a Chat UUID, `P` with a Project UUID and `V` with a conversation UUID.

To create a Project for the workshop, run `playbooks project create --workspace W --data '{"name":"Workshop planner"}'` once. Use the returned UUID with `playbooks project open --workspace W --project P` to open it in your browser.

## Work interactively

Run `playbooks` to choose a Workspace and start or select a conversation. Use `resume` to select existing work only. If you know the destination, go straight there.

```sh
playbooks chat --workspace W --chat C
playbooks resume --workspace W --project P --conversation V
```

Opening the conversation loads recent history. Try asking **“Check the workshop guide for conflicting dates and suggest a correction.”** Review the destination, mode and model before sending. Messages can consume credits, including in Plan mode.

| Inside the conversation | Purpose |
| --- | --- |
| `/plan`, `/execute`, `/model ID` | Set the mode or model for future turns. Plan is the default. |
| `/multi`, then `/send` or `/cancel` | Compose several lines. |
| `/files` | List the Chat's remote working files. |
| `/history`, `/status`, `/follow ID` | Review messages and follow a run. |
| `/queue TEXT`, `/steer TEXT` | Queue a follow-up or guide active work where supported. |
| `/open`, `/open MESSAGE_ID` | Open the conversation or a message in Studio. |
| `/stop ID` | Request cancellation. Check the resulting status. |
| `/exit` or Ctrl-C | Disconnect. Accepted work can continue. |

The Operator runs in Playbooks. Opening a session gives it no access to your local files or shell.

## Update an event guide

Use command mode for a direct edit. Find `index.html` and copy the **file tree revision** into `R`. Chat metadata has its own revision.

```sh
playbooks content list --workspace W --chat C --json
playbooks content read --workspace W --chat C --path index.html --revision R --json
```

Save the complete `data.content` string as a local `index.html`, without the JSON wrapper. If `nextOffset` has a value, [finish reading the file](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/content.md) first. Change October 10–11 to October 16–17 and validate the replacement.

```sh
playbooks content write --workspace W --chat C --path index.html --file ./index.html --revision R --dry-run
```

Review the proposed change. Save the same file against the same revision, then substitute the returned revision for `SAVED_REVISION`.

```sh
playbooks content write --workspace W --chat C --path index.html --file ./index.html --revision R --yes --json
playbooks content read --workspace W --chat C --path index.html --revision SAVED_REVISION --json
playbooks content preview --workspace W --chat C --revision SAVED_REVISION --json
```

The write replaces one Chat file. It leaves Artifact checkpoints and the live Site unchanged. On conflict, read the latest file and reconcile edits.

## Edit an existing Artifact

For a saved Doc, Sheet or Custom Artifact, find its ID and review its source and audience. Replace `A` with the Artifact UUID.

```sh
playbooks workspace chat artifacts --workspace W --chat C --json
playbooks workspace chat artifact source --workspace W --chat C --artifact A --json
playbooks project artifact source --workspace W --project P --artifact A --json
```

Choose either the Chat or Project command according to where the Artifact lives. A saved checkpoint can reach existing viewers immediately. [Prepare the reviewed edit and verify the new checkpoint](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/content.md#edit-an-existing-artifact).

## Ask once from a script

Provide an explicit Workspace and Chat, or a Workspace, Project and conversation. Generate a fresh request ID for each task. Use `--yes` only after authorizing the work.

```sh
playbooks ask "Check the workshop schedule for date conflicts" --workspace W --chat C --mode plan --request-id REQUEST_UUID --yes --json
```

For a Project, pin the reviewed numeric branch and set an optional credit limit. Replace `12` with your branch and use the message and run IDs from the responses.

```sh
playbooks ask "Review the registration page" --workspace W --project P --conversation V --branch 12 --max-credits 5 --mode plan --request-id ANOTHER_UUID --yes --json
playbooks project runs --workspace W --project P --message MESSAGE_ID
playbooks project run stream --workspace W --project P --run RUN_ID
```

A receipt can mean the message queued or needs clarification. [Check the run](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/operators.md) before reporting success. If interrupted, inspect history first. Reuse the same request ID only for an identical retry.

## Save and reuse a Chat Command

A Workspace Command stores reusable instructions and optional configuration for one Chat submission. Inspect the saved definition to obtain its UUID and revision.

```sh
playbooks workspace commands --workspace W --json
playbooks workspace command --workspace W --command K --json
playbooks workspace message create --workspace W --chat C --conversation V --data '{"command":{"uuid":"K","revision":"R"},"text":"Review the workshop guide","idempotencyKey":"REQUEST_UUID"}' --yes --json
```

Replace `K` and `R` with the saved Command UUID and revision. A new submission requires a current active revision. Use a fresh idempotency key for each new request.

Create a Command with `workspace command create --data - --yes`. Update or duplicate it with `workspace command update` or `workspace command duplicate`, passing its UUID in `--command` and the expected revision in the JSON data. Archive, restore and delete an archived Command using their respective operations with `--command K --revision R --yes`.

Export a portable definition and prepare an import request for another Workspace. These examples use `jq` to wrap the definition.

```sh
playbooks workspace command export --workspace W --command K --output command.json
jq '{definition: .}' command.json | playbooks workspace command validate --workspace DESTINATION --data - --json
jq '{definition: .}' command.json | playbooks workspace command import --workspace DESTINATION --data - --yes --json
```

If the validation reports required bindings, add a `bindings` object to the request with each reference key mapped to the corresponding authorized destination resource ID. Validate and review the resulting request before importing it. Export creates a new file and fails if the path already exists.

## Automate commands

- Supply `PLAYBOOKS_TOKEN` from a secret manager or pipe a developer key to `playbooks login --token-stdin` to store it. Application keys cannot authenticate the CLI.
- Use `--data -` to read a JSON object from stdin (up to 1 MiB). Keep private data out of command arguments.
- Use `--json` for scripts. Piped output is JSON automatically. Read `data` and optional `meta` from stdout. Errors go to stderr. HTTP 400 and 422 exit with code 2. Other request errors exit with code 1.
- Start at `--page 0` and follow `meta.hasMore`. For cursor lists, pass `meta.nextCursor` unchanged as `--cursor`.

```sh
playbooks projects --workspace W --select uuid,name --json
playbooks project logs --workspace W --project P --query error --page-size 20 --json
```

## Connect Codex

After installing the published CLI and signing in, run `playbooks mcp install codex` and `playbooks doctor`. Reconnect Codex and ask it to call `playbooks_help`. See [MCP setup](https://github.com/playbooks-hq/playbooks-clients/blob/main/packages/mcp/README.md) for other editors and local builds.

## Troubleshooting and support

Run `playbooks completion print bash` or `playbooks completion print zsh` for shell completions. Check `playbooks status` for the active credentials and `playbooks --version` for installed support. Run `playbooks content --help` or append `--help` to a specific command. `playbooks logout` removes saved credentials and clears the selected Workspace. Unset `PLAYBOOKS_TOKEN` separately if you supplied it.

[Playbooks Docs](https://www.playbooks.ai/docs) · [CLI overview (Markdown)](https://www.playbooks.ai/docs/cli/overview.md) · [Workspace and sharing](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/workspace.md) · [Projects and Sites](https://github.com/playbooks-hq/playbooks-clients/blob/main/guides/projects-and-sites.md) · [Support](mailto:support@playbooks.ai)
