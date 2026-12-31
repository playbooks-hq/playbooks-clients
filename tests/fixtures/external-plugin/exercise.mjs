import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync, verify } from "node:crypto";

import { PlaybooksError, PlaybooksSDK } from "@playbooks/sdk";

import { pluginRevisions, signPluginDigest } from "./revisions.mts";

const origin = "https://platform.example";
const workspace = "external-fixture";
const token = "synthetic-workspace-token";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const [first, second] = pluginRevisions(publicKey.export({ format: "jwk" }).x);
const packages = new PlaybooksSDK({
  baseUrl: origin,
  apiKey: token,
}).workspaces.reference(workspace).pluginPackages;

// Stub at the transport boundary. The response bodies are scripted to test
// public client interoperability, not Server policy or provider execution.
function respond(expected, url, request) {
  if (
    url.href !== expected.url ||
    request.method !== expected.method ||
    request.headers.workspace !== expected.workspace ||
    request.headers.authorization !== expected.token ||
    JSON.stringify(JSON.parse(request.body ?? "null")) !==
      JSON.stringify(expected.body)
  )
    throw new Error(`Unexpected request: ${request.method} ${url.href}`);
  return Response.json(expected.response, { status: expected.status });
}
function exchange(path, body, data, status = 200) {
  return {
    url: origin + "/plugin-packages" + path,
    method: body === null ? "GET" : "POST",
    workspace,
    token,
    body,
    response: status === 200 ? { data } : { error: { description: data } },
    status,
  };
}
const sdk = async (expected, call) => {
  let requests = 0;
  globalThis.fetch = async (url, request) => {
    requests++;
    return respond(expected, url, request);
  };
  try {
    return await call();
  } finally {
    assert.equal(requests, 1);
  }
};
const cli = (operation, expected, args = [], input = expected.body) => {
  const preload = `const verify = ${respond}; let calls = 0;
  globalThis.fetch = async (url, request) => { calls++; return verify(${JSON.stringify(expected)}, url, request); };
  process.on("exit", () => { if (calls !== 1) process.exitCode = 99; });`;
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "data:text/javascript," + encodeURIComponent(preload),
      process.argv[2],
      "workspace",
      "plugin-packages",
      operation,
      "--workspace",
      workspace,
      "--config",
      "cli.json",
      "--json",
      ...(input !== null ? ["--data", "-"] : []),
      ...args,
    ],
    {
      input: input === null ? undefined : JSON.stringify(input),
      env: {
        HOME: process.cwd(),
        PLAYBOOKS_API_URL: origin,
        PLAYBOOKS_TOKEN: token,
      },
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual(JSON.parse(result.stdout), expected.response);
};

const inputs = { room: "Cedar", note: "Project planning" };
const sample = { operation: "reserve_room", input: inputs };
const inertCard = {
  version: 1,
  title: "Room reservation",
  fallback: "Review the room and note.",
  template: "record",
  blocks: [
    {
      kind: "fields",
      items: [
        { label: "Room", value: "Cedar" },
        { label: "Note", value: "Project planning" },
      ],
    },
  ],
};

const signed = [];
for (const [index, proposal] of [first, second].entries()) {
  const digest = String(index + 1).repeat(64);
  const samples = [
    {
      operation: index ? "find_rooms" : "list_rooms",
      result: { name: "Cedar" },
    },
    sample,
  ];
  const validation = {
    kind: "validation",
    status: "passed",
    evidence: "static",
    sourceRevision: null,
    digest,
    diagnostics: [],
    samples: samples.map(({ operation }, index) => ({
      index,
      operation,
      evidence: "inert_sample",
      status: "rendered",
    })),
  };
  assert.deepEqual(
    await sdk(
      exchange("/preview", { validate: true, proposal, samples }, validation),
      () => packages.validate(proposal, samples),
    ),
    validation,
  );
  cli(
    "validate",
    exchange("/preview", { validate: true, proposal, samples }, validation),
    [],
    { proposal, samples },
  );
  const permissions = Object.entries(proposal.manifest.http.routes).map(
    ([name, { method, path, effect, presentation }]) => ({
      name,
      method,
      path,
      effect,
      presentation,
    }),
  );
  const preview = {
    key: proposal.manifest.key,
    digest,
    revision: null,
    active: false,
    signatureRequired: true,
    added: index ? ["find_rooms"] : first.manifest.operations,
    changed: index ? ["reserve_room"] : [],
    removed: index ? ["list_rooms"] : [],
    permissions,
    sample: { ...sample, card: inertCard },
  };
  const result = await sdk(
    exchange("/preview", { proposal, sample }, preview),
    () => packages.preview(proposal, sample),
  );
  assert.deepEqual(result, preview);
  assert.equal(result.digest, validation.digest);
  const signature = signPluginDigest(privateKey, result.digest);
  assert(
    verify(
      null,
      Buffer.from(result.digest, "ascii"),
      publicKey,
      Buffer.from(signature, "base64url"),
    ),
  );
  const signedRevision = { proposal, digest: result.digest, signature };
  signed.push(signedRevision);
  cli(
    "submit",
    exchange("/submit", signedRevision, {
      uuid: `release-${index + 1}`,
      digest,
      state: "submitted",
    }),
    ["--yes"],
  );
}

assert(
  !verify(
    null,
    Buffer.from(signed[1].digest, "ascii"),
    publicKey,
    Buffer.from(signed[0].signature, "base64url"),
  ),
);
const stale = { ...signed[0], proposal: second };
await assert.rejects(
  sdk(
    exchange(
      "/submit",
      stale,
      "Review the current package digest before submitting.",
      409,
    ),
    () => packages.submit(stale),
  ),
  (error) =>
    error instanceof PlaybooksError &&
    error.status === 409 &&
    error.message === "Review the current package digest before submitting.",
);

const [original, upgrade] = signed;
const connection = {
  connectionId: "18c38157-2330-4db6-a404-ddc1114f7ae5",
  revision: "fa0fc982-4fea-428e-8998-2500d2008dd9",
  name: "Room booking",
  chat: false,
};
const installed = [
  {
    uuid: "release-2",
    digest: upgrade.digest,
    key: second.manifest.key,
    state: "published",
    installed: true,
    connections: [connection],
    previous: "release-2",
    eligible: true,
    changed: [],
    added: [],
    removed: [],
    mine: false,
  },
];
const listing = exchange("", null, installed);
assert.deepEqual(await sdk(listing, () => packages.list()), installed);
cli("list", listing);

const request = {
  uuid: "release-2",
  digest: upgrade.digest,
  connectionId: connection.connectionId,
  revision: connection.revision,
  operation: "reserve_room",
  requestId: "fixture-reservation",
  input: inputs,
};
const execution = {
  uuid: request.uuid,
  digest: request.digest,
  operation: request.operation,
  requestId: request.requestId,
  key: second.manifest.key,
  version: second.manifest.version,
};
const connectionEvidence = {
  connectionId: connection.connectionId,
  revision: connection.revision,
  connectionName: connection.name,
};
const draft = {
  version: 1,
  kind: "plugin",
  revision: "fixture-review-revision",
  title: "Room reservation",
  question: "Reserve this room?",
  action: "Create",
  fields: inertCard.blocks[0].items,
  body: "Reserve Cedar for Project planning.",
  card: inertCard,
  interaction: { version: 1, destructive: false, fields: [] },
};
const review = {
  ...execution,
  ...connectionEvidence,
  preview: {
    host: second.manifest.http.host,
    method: "POST",
    path: "/reservations",
    effect: "standard",
    fields: inputs,
    confirmation: "fixture-confirmation",
  },
  draft,
};
assert.deepEqual(
  await sdk(exchange("/execute", request, review), () =>
    packages.execute(request),
  ),
  review,
);
cli("execute", exchange("/execute", request, review), ["--yes"]);
const staleConfirmation = {
  ...request,
  confirmation: "old-fixture-confirmation",
};
const changedRequest = "Review the current request before execution.";
await assert.rejects(
  sdk(exchange("/execute", staleConfirmation, changedRequest, 409), () =>
    packages.execute(staleConfirmation),
  ),
  (error) =>
    error instanceof PlaybooksError &&
    error.status === 409 &&
    error.message === changedRequest,
);
const confirmed = { ...request, confirmation: review.preview.confirmation };
const receipt = {
  ...execution,
  ...connectionEvidence,
  state: "acknowledged",
  result: { booked: true },
  card: inertCard,
};
assert.deepEqual(
  await sdk(exchange("/execute", confirmed, receipt), () =>
    packages.execute(confirmed),
  ),
  receipt,
);
cli("execute", exchange("/execute", confirmed, receipt), ["--yes"]);

const history = [
  {
    ...execution,
    uuid: "release-1",
    digest: original.digest,
    version: first.manifest.version,
    requestId: "previous-fixture-reservation",
    createdAt: "2026-01-10T09:00:00Z",
    state: "acknowledged",
    effect: "standard",
  },
  {
    ...execution,
    ...connectionEvidence,
    createdAt: "2026-01-11T09:00:00Z",
    state: receipt.state,
    effect: "standard",
  },
  {
    ...execution,
    requestId: "authored-fixture-reservation",
    connectionId: "-42",
    connectionName: "Events inbox",
    revision: "opaque-authored-revision",
    createdAt: "2026-01-12T09:00:00Z",
    state: "acknowledged",
    effect: "standard",
  },
];
const receiptHistory = exchange("/receipts?key=meeting-rooms", null, history);
assert.deepEqual(
  await sdk(receiptHistory, () => packages.receipts(execution.key)),
  history,
);
cli("receipts", receiptHistory, ["--key", execution.key]);
