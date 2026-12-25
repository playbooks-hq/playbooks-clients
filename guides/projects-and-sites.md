# From Project to live Site

Find the connected Site, review the source and release an exact revision. Use [Project Tests](#work-in-a-project-test) for isolated execution and [Sandbox settings](#configure-a-sandbox) for development resources.

## Choose the destination

Projects hold development source. A Site owns its connection, production settings and releases. Saving [Chat files or an Artifact](content.md) leaves the serving release unchanged.

| Task | TypeScript | Python |
| --- | --- | --- |
| Inspect a Project's publication | `project.publication.get()` | `project.publication.get()` |
| Find connected Sites | `project.sites.list()` | `project.sites.list()` |
| Check release options | `site.releaseOptions()` | `site.release_options()` |
| Validate a selection | `site.preflight(selection)` | `site.preflight(selection)` |
| Submit a release | `site.releases.create(input)` | `site.releases.create(data)` |

For a Chat, use `await workspace.chats.sites(chatId)` in TypeScript or `workspace.chats.sites(chat_id).list()` in Python. Confirm the Site has a connected source. Changing the connection requires the current source as `expectedSource` (`expected_source` in Python). Use null only when there is no current connection.

## Review and release a revision

Start with the Workspace from the [TypeScript](../packages/sdk/README.md) or [Python](../packages/sdk-python/README.md) quick start. Replace the Site UUID, revision and component key with values you reviewed. Keep the Python client open throughout.

**Deployment can incur charges.** Check the exact Site, source, component, current release and configuration before submitting. If anything changes, repeat preflight.

### TypeScript

```ts
const site = await workspace.sites.get('SITE_UUID');
const options = await site.releaseOptions();
const expectedSource = await site.sourceConnection.get();
if (!expectedSource) throw new Error('Connect a Site source before releasing.');
// Select the component and saved revision from options.components and options.revisions.
const selection = {
  expectedSource,
  sourceRevision: 'SAVED_REVISION',
  componentKey: 'website',
  expectedCurrentReleaseId: options.expectedCurrentReleaseId as string | null,
  expectedConfigRevision: options.configRevision as string,
};
const preflight = await site.preflight(selection);
if (preflight.status !== 'ready') throw new Error('Resolve the preflight blockers before releasing.');
console.log(preflight.source, preflight.component, preflight.configRevision);
```

Once approved, release the reviewed selection and observe the returned UUID.

```ts
const release = await site.releases.create({
  ...selection,
  sourceRevision: preflight.source.revision,
  componentKey: preflight.component.key,
  expectedCurrentReleaseId: preflight.expectedCurrentReleaseId,
  expectedConfigRevision: preflight.configRevision,
});
if (!release.uuid) throw new Error('Inspect the release receipt for the release identifier.');
const completed = await site.releases.wait(release.uuid, { timeoutMs: 300_000 });
```

### Python

```python
site = workspace.sites.get("SITE_UUID")
options = site.release_options()
source = site.source_connection.get()
if source is None:
    raise RuntimeError("Connect a Site source before releasing.")
# Select the component and saved revision from options.components and options.revisions.
selection = {
    "expectedSource": source.to_dict(),
    "sourceRevision": "SAVED_REVISION",
    "componentKey": "website",
    "expectedCurrentReleaseId": options.expectedCurrentReleaseId,
    "expectedConfigRevision": options.configRevision,
}
preflight = site.preflight(selection)
if preflight["status"] != "ready":
    raise RuntimeError("Resolve the preflight blockers before releasing.")
print(preflight["source"], preflight["component"], preflight["configRevision"])
```

After approval, submit the same selection. With the async client, await each network request.

```python
release = site.releases.create({
    **selection,
    "sourceRevision": preflight["source"]["revision"],
    "componentKey": preflight["component"]["key"],
    "expectedCurrentReleaseId": preflight["expectedCurrentReleaseId"],
    "expectedConfigRevision": preflight["configRevision"],
})
completed = site.releases.wait(release["uuid"], timeout_ms=300_000)
```

### CLI and MCP

```sh
playbooks project sites --workspace W --project P
playbooks site release-options --workspace W --site S --json
playbooks site preflight --workspace W --site S --data - --json < selection.json
```

Replace `W`, `P` and `S` with the owning Workspace, Project and Site UUIDs. Prepare `selection.json` with the same fields as the SDK selection above. Copy the reviewed release fields from the preflight result into `release.json`. After approval, run `playbooks site deploy --workspace W --site S --data - --yes --wait < release.json`.

In MCP, inspect `playbooks_site_release-options` and `playbooks_site_preflight`. Enable `sites` for `playbooks_site_deploy`. Send the reviewed release data with `confirm: true` only after authorization.

### Verify the live release

Check the final status and compare the Site's serving release with the accepted UUID. A timeout ends observation. Resume with `playbooks site release --workspace W --site S --release RELEASE_UUID` or `playbooks_site_release`. Use `site releases` in the CLI to recover a missing ID. Inspect the outcome before attempting another deployment.

Redeploy uses retained content with current Site configuration. Disconnecting a source preserves live content, data and release history. DNS edits apply to Playbooks-managed zones. Adding an external domain leaves its DNS in place.

### Verify an external domain

Add the domain with `playbooks workspace domain add --workspace W --data '{"name":"example.com"}'`. Use the returned UUID and publish the TXT record from `tasks.verification` at your DNS provider. Then run the ownership check with `domains.manage` access.

```sh
playbooks workspace domain verify --workspace W --domain DOMAIN_UUID --json
```

Both SDKs expose `workspace.domains.verify(domainUuid)`. Check `verified` before binding the hostname to a Site. If it is false, compare the TXT record with the returned task and retry after DNS propagation. After binding, use `site domain recheck` to check DNS and TLS readiness.

## Work in a Project Test

Manage Test environments from the parent Project. Select the child explicitly to inspect its settings, runs and usage. Unsupported operations fail in the selected environment. Workspace and parent policy and budget limits still apply.

```ts
const parent = await workspace.projects.get('PARENT_UUID');
const inventory = await parent.tests.list();
const environment = await parent.tests.get('TEST_ENVIRONMENT_UUID');
const operation = await parent.tests.operation('TEST_ENVIRONMENT_UUID', 'OPERATION_UUID');
```

```ts
const test = await workspace.projects.get('PARENT_UUID', { testId: 'TEST_ENVIRONMENT_UUID' });
const preferences = await test.settings.get();
const testRuns = await test.runs.list();
// Use test.runs.control(runId) for a selected attempt.
const usage = await test.usage.get();
```

```python
parent = workspace.projects.get("PARENT_UUID")
inventory = parent.tests.list()
child = workspace.projects.get("PARENT_UUID", test_id="TEST_ENVIRONMENT_UUID")
preferences = child.settings.get()
runs = child.runs.list()
usage = child.usage.get()
```

For managed Agents, use [Agent conversations](operators.md#managed-agents). For Tests, the CLI uses `--target-test` for execution and `--test` for management.

```sh
playbooks project settings --workspace WORKSPACE_UUID --project PARENT_UUID --target-test TEST_UUID --json
playbooks project usage --workspace WORKSPACE_UUID --project PARENT_UUID --target-test TEST_UUID --json
playbooks project tests --workspace WORKSPACE_UUID --project PARENT_UUID --json
playbooks project test operation --workspace WORKSPACE_UUID --project PARENT_UUID --test TEST_UUID --operation OPERATION_UUID --json
```

In MCP, pass `targetTest` for supported execution tools. Test management in the `project` group takes `workspace`, parent `project` and `test`. Inventory includes environments and operation history.

- Check capabilities and unavailable reasons first. Creation with `tests.create` can incur usage. Preserve `requestKey` when retrying an identical operation.
- Use `tests.action` for data requests, sleep, refresh, reset, deletion, stop and preview controls. Stop and preview restart require an explicit operation UUID. Destructive resets and deletion require the current revision and confirmation.
- For a profile edit, pass the child's `resourceRevision` as `revision`. For preferences, use the revision from `settings.get()`. Check operation history for completion.

## Configure a Sandbox

`project sandbox` shows the current configuration. Submit numeric `resources` with `project sandbox configure --data`. The fields are `cpu`, `memoryGiB`, and `storageGiB`. The Server validates each field and reports its limits when a value is unsupported. Include the current `expectedVersionId` and a stable `idempotencyKey` in the data for resource changes, then reuse the key after an uncertain resize response. Save resources separately from services and network. The platform manages Sandbox lifecycle automatically. Service changes require `expectedVersionId`. Provide service environment values through stdin.

For application Projects, the TypeScript SDK accepts `project.sandbox.configure({ expectedVersionId, resources }, { idempotencyKey })`. Python uses `project.sandbox.configure(data, idempotency_key=key)`. In a Test, `sandbox.get()` reports health. Use private connection settings for credentials.
