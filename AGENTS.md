# Playbooks Clients

In the Playbooks workspace, follow the [workspace instructions](../AGENTS.md) and shared [development authority](../playbooks-harness/src/preferences/coding.md#development-authority). Use the [Clients guide](../playbooks-harness/src/repositories/clients.md), applicable contracts and coding, documentation and testing preferences. Verify public behavior against current implementation.

This repository owns `packages/sdk`, `packages/sdk-python`, `packages/cli`, and `packages/mcp`. MCP adapts CLI workflows; CLI owns terminal behavior and credential discovery; SDK owns explicit-input platform transport and resource-oriented operations. Python provides a separate SDK. Server owns permissions, billing, and execution. Follow nearby patterns and keep changes focused.

Use pnpm from the root. Run `pnpm lint` and `pnpm typecheck` for changes. Build the affected packages when the task or its integration checks need compiled output. `pnpm release:prepare` builds and verifies artifacts without publishing. Packages share one version.

Include focused SDK, CLI and MCP regressions with the affected client changes. Use the root `tests/` suite and dedicated Clients Workspace for integration checks. Platform journeys belong in Auto. Follow [test ownership](../playbooks-harness/src/preferences/testing.md#ownership-and-authoring).
