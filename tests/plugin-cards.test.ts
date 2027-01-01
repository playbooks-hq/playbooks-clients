import { deepStrictEqual, equal, rejects, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  PlaybooksSDK,
  type PluginCard,
  type PluginCardCollection,
  type PluginCardCollectionTransform,
  pluginCards,
  type PluginCardVisualization,
  pluginComposerFeedback,
  type PluginPackagePreview,
  type PluginPackageSample,
  type PluginProposal,
  type PluginProposalValidation,
  type PluginReadCardOptions,
  pluginResourceChoice,
  type PluginReview,
  type PluginRoute,
  type PluginSampleInput,
  type PluginSourcePresentation,
  pluginSourceProposal,
  type PluginToolDescriptor,
} from "@playbooks/sdk";

test("collection declarations can author read cards without changing the resolved card shape", () => {
  const collection: PluginCardCollection = {
    kind: "collection",
    source: "result",
    field: "events",
    layout: "table",
    limit: 3,
    hasMoreField: "hasMoreEvents",
    columns: [
      { label: "Meeting", property: "summary", type: "text" },
      {
        label: "Starts",
        property: "start",
        child: "dateTime",
        fallbackChild: "date",
        type: "timestamp",
      },
    ],
  };
  const route: PluginRoute = {
    method: "GET",
    effect: "read",
    path: "/events",
    presentation: {
      running: "Checking calendar events",
      completed: "Checked calendar events",
      icon: "calendar",
      card: {
        version: 1,
        template: "agenda",
        title: "Calendar events",
        fallback: "Calendar events are unavailable.",
        blocks: [collection],
      },
    },
  };
  deepStrictEqual(JSON.parse(JSON.stringify(route)).presentation.card.blocks, [
    collection,
  ]);

  type ResolvedBlockKind = PluginCard<string>["blocks"][number]["kind"];
  const resolvedCollection: "collection" extends ResolvedBlockKind
    ? true
    : false = false;
  equal(resolvedCollection, false);
});

test("only HTTP writes can declare a resource from scoped prior read rows", () => {
  const choice = {
    field: "room",
    label: "Room",
    source: {
      operation: "list_rooms",
      arrayField: "rooms",
      valueField: "id",
      labelField: "name",
    },
    scope: [{ readField: "site", writeField: "site" }],
  };
  const route: PluginRoute = {
    method: "POST",
    path: "/briefings",
    effect: "external_irreversible",
    fields: ["site", "room"],
    resourceChoice: pluginResourceChoice(choice),
    presentation: {
      icon: "calendar",
      running: "Scheduling briefing",
      completed: "Scheduled briefing",
      card: pluginCards.record(
        { title: "Team briefing", fallback: "Check the meeting details." },
        [
          { label: "Site", value: { source: "input", field: "site" } },
          { label: "Room ID", value: { source: "input", field: "room" } },
        ],
      ),
    },
  };
  deepStrictEqual(route.resourceChoice, { ...choice, version: 1 });
  type Read = Extract<PluginRoute, { method: "GET" }>;
  type WriteChoice = ReturnType<typeof pluginResourceChoice>;
  type ReadAcceptsChoice = WriteChoice extends Read["resourceChoice"]
    ? true
    : false;
  type NativeAcceptsChoice =
    "resourceChoice" extends keyof PluginSourcePresentation ? true : false;
  type AllowsNoCard =
    Omit<typeof route, "presentation"> extends PluginRoute ? true : false;
  const allowed: [ReadAcceptsChoice, NativeAcceptsChoice, AllowsNoCard] = [
    false,
    false,
    false,
  ];
  deepStrictEqual(allowed, [false, false, false]);
});

test("the existing static list preset still builds version-one cards", () => {
  const card = pluginCards.list(
    { title: "Attendees", fallback: "Attendees are unavailable." },
    [{ label: "Avery", value: "Accepted" }],
  );
  deepStrictEqual(card, {
    version: 1,
    template: "list",
    title: "Attendees",
    fallback: "Attendees are unavailable.",
    blocks: [{ kind: "list", items: [{ label: "Avery", value: "Accepted" }] }],
  });
});

test("visualization and action declarations travel with a read card through package preview", async ({
  mock,
}) => {
  const visualization = {
    views: ["line", "bar", "progress", "table"],
    labelColumn: 0,
    valueColumn: 1,
    seriesColumn: 2,
    summary: "last",
    showChange: false,
    unit: { source: "result", field: "report", property: "currency" },
    goal: 100,
    ranges: [2, 5],
    xAxis: "time",
    gapAfterMs: 86_400_000,
  } satisfies PluginCardVisualization;
  const options: PluginReadCardOptions = {
    visualization,
    actions: ["expand", "download", "artifact", "source"],
    attribution: "Daily totals from the print shop ledger.",
    sourceLink: {
      host: "print-shop.example",
      path: ["reports", { field: "reportId" }],
    },
  };
  const header = {
    title: "Print shop sales",
    fallback: "Sales totals are unavailable.",
  };
  const transform = {
    rows: "parallel",
    cells: [
      { column: 0, kind: "unixTime", unit: "seconds" },
      { column: 1, kind: "scale", factor: 0.01 },
    ],
    sort: { column: 0, direction: "asc" },
    window: { position: "tail", count: 5 },
  } satisfies PluginCardCollectionTransform;
  const packageProposal: PluginProposal = {
    kind: "package",
    manifest: {
      format: 1,
      key: "print-shop-sales",
      version: "1.0.0",
      audience: "private",
      name: "Print shop sales",
      description: "Review daily revenue for each product line.",
      operations: ["list_totals"],
      http: {
        host: "print-shop.example",
        authentication: "none",
        routes: {
          list_totals: {
            method: "GET",
            effect: "read",
            path: "/totals",
            presentation: {
              running: "Checking sales totals",
              completed: "Checked sales totals",
              icon: "box",
              card: pluginCards.custom({ ...header, ...options }, [
                {
                  kind: "collection",
                  source: "result",
                  field: "totals",
                  layout: "table",
                  limit: 5,
                  columns: [
                    { label: "Day", property: "day", type: "timestamp" },
                    { label: "Revenue", property: "revenue", type: "number" },
                    { label: "Product", property: "product", type: "text" },
                  ],
                  transform,
                },
              ]),
            },
          },
        },
      },
    },
  };
  const example = {
    operation: "list_totals",
    result: {
      totals: {
        day: [1_793_318_400],
        revenue: [2400],
        product: ["Paper goods"],
      },
      report: { currency: "USD" },
      reportId: "daily-2026-10-30",
    },
  } satisfies PluginSampleInput;
  const sample: PluginPackageSample = {
    ...example,
    card: {
      version: 1,
      template: "custom",
      ...header,
      visualization: { ...visualization, unit: "USD" },
      actions: options.actions,
      attribution: options.attribution,
      blocks: [
        {
          kind: "table",
          columns: ["Day", "Revenue", "Product"],
          columnTypes: ["timestamp", "number", "text"],
          rows: [["2026-10-30T00:00:00.000Z", "24", "Paper goods"]],
        },
      ],
    },
  };
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { sample } }),
  );
  deepStrictEqual(
    (await packages.preview(packageProposal, example)).sample,
    sample,
  );
  equal(fetch.mock.callCount(), 1);
  const request = JSON.parse(String(fetch.mock.calls[0].arguments[1]?.body));
  const authored =
    request.proposal.manifest.http.routes.list_totals.presentation.card;
  deepStrictEqual(authored.visualization, options.visualization);
  deepStrictEqual(authored.actions, options.actions);
  equal(authored.attribution, options.attribution);
  deepStrictEqual(authored.sourceLink, options.sourceLink);
  deepStrictEqual(authored.blocks[0].transform, transform);
  deepStrictEqual(request.sample, example);
});

test("source Chat read grouping travels with the card in the package preview", async ({
  mock,
}) => {
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const source = {
    card: pluginCards.record(
      { title: "Calendar event", fallback: "Event details are unavailable." },
      [
        {
          label: "Title",
          value: { source: "result", field: "event", property: "summary" },
        },
      ],
    ),
    grouping: "individual",
  } satisfies PluginSourcePresentation;

  type AllowsComposer = typeof source & {
    composer: { version: 1; fields: [] };
  } extends PluginSourcePresentation
    ? true
    : false;
  type AllowsHttpGrouping =
    typeof source & {
      running: string;
      completed: string;
      icon: "calendar";
    } extends NonNullable<PluginRoute["presentation"]>
      ? true
      : false;
  const disallowed: [AllowsComposer, AllowsHttpGrouping] = [false, false];
  deepStrictEqual(disallowed, [false, false]);

  const proposal: PluginProposal = {
    kind: "package",
    manifest: {
      format: 1,
      key: "calendar-google",
      version: "1.0.1",
      sourceRevision: "a".repeat(64),
      audience: "official",
      name: "Google Calendar",
      description: "Review calendar events separately.",
      operations: ["get_event"],
      presentations: { get_event: source },
      publisher: {
        organization: "Alder Studio",
        domain: "alder.example",
        support: "support@alder.example",
        publicKey: "A".repeat(43),
      },
      evidence: {
        operations: { get_event: "examples/event" },
        gallery: ["event.png"],
      },
    },
  };
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { signatureRequired: true } }),
  );
  const result = await packages.preview(proposal);
  equal(result.signatureRequired, true);
  equal(fetch.mock.callCount(), 1);
  const [url, request] = fetch.mock.calls[0].arguments;
  equal(String(url), "https://platform.example/plugin-packages/preview");
  deepStrictEqual(JSON.parse(String(request?.body)), proposal);
});

test("only native source cards can bind a root-array result", () => {
  const header = {
    title: "Paper samples",
    fallback: "Paper samples are unavailable.",
  };
  const collection = {
    kind: "collection",
    source: "result",
    layout: "table",
    limit: 3,
    columns: [{ label: "Paper", property: "name", type: "text" }],
  } satisfies PluginCardCollection;
  const root = pluginCards.custom(header, [collection]);
  const source: PluginSourcePresentation = { card: root };
  const named = pluginCards.custom(header, [
    { ...collection, field: "papers" },
  ]);
  const http: PluginRoute = {
    method: "GET",
    effect: "read",
    path: "/papers",
    presentation: {
      running: "Checking paper samples",
      completed: "Checked paper samples",
      icon: "box",
      card: named,
    },
  };
  deepStrictEqual(source.card.blocks, [collection]);
  deepStrictEqual(http.presentation?.card?.blocks, [
    { ...collection, field: "papers" },
  ]);
  const staticCard: PluginCard = pluginCards.custom(header, [
    { kind: "text", text: "Bright white" },
  ]);
  deepStrictEqual(staticCard.blocks, [{ kind: "text", text: "Bright white" }]);

  type AllowsRoot = typeof root extends PluginCard ? true : false;
  type AllowsRootContinuation = typeof collection & {
    hasMoreField: string;
  } extends PluginCardCollection
    ? true
    : false;
  type AllowsRootComposer = {
    card: typeof root;
    composer: { version: 1; fields: [] };
  } extends PluginSourcePresentation
    ? true
    : false;
  const disallowed: [AllowsRoot, AllowsRootContinuation, AllowsRootComposer] = [
    false,
    false,
    false,
  ];
  deepStrictEqual(disallowed, [false, false, false]);

  const sample: PluginSampleInput = {
    operation: "list_papers",
    result: { rows: [{ name: "Cotton cover" }] },
  };
  deepStrictEqual(sample.result, { rows: [{ name: "Cotton cover" }] });
});

test("structured plugin adjustments preserve calendar dates, offsets and the reviewed resource choice", () => {
  const calendarId = "06287179-ea13-4655-858d-96f24c443018";
  const fields: PluginReview["interaction"]["fields"] = [
    {
      key: "start",
      kind: "dateTime",
      label: "Start",
      value: {
        dateTime: "2026-11-01T01:30:00-04:00",
        timeZone: "America/New_York",
      },
    },
    {
      key: "end",
      kind: "dateTime",
      label: "End",
      value: {
        dateTime: "2026-11-01T01:30:00-05:00",
        timeZone: "America/New_York",
      },
    },
    {
      key: "allDay",
      kind: "dateTime",
      label: "All day",
      value: { date: "2026-11-01" },
    },
    {
      key: "calendarId",
      kind: "resource",
      label: "Calendar",
      value: calendarId,
      options: [{ id: calendarId, label: "Studio calendar" }],
    },
  ];
  const feedback = pluginComposerFeedback(
    Object.fromEntries(
      fields.flatMap(({ key, value }) =>
        value === undefined ? [] : [[key, value] as const],
      ),
    ),
  );
  deepStrictEqual(JSON.parse(feedback), {
    values: {
      start: {
        dateTime: "2026-11-01T01:30:00-04:00",
        timeZone: "America/New_York",
      },
      end: {
        dateTime: "2026-11-01T01:30:00-05:00",
        timeZone: "America/New_York",
      },
      allDay: { date: "2026-11-01" },
      calendarId,
    },
  });
});

const proposal: PluginProposal = {
  kind: "package",
  manifest: {
    format: 1,
    key: "calendar-example",
    version: "1.0.0",
    audience: "private",
    name: "Calendar example",
    description: "Preview meetings and event details.",
    operations: ["list_events"],
  },
};
const sample: PluginSampleInput = {
  operation: "list_events",
  input: {
    event: { attendees: [{ email: "avery@studio.example" }] },
    properties: {
      title: {
        title: [{ type: "text", text: { content: "Studio briefing" } }],
      },
      Reviewed: { checkbox: true },
    },
  },
  result: {
    events: [{ summary: "Studio briefing", start: { date: "2026-11-01" } }],
    get: {
      publicationId: "fictional-publication",
      subscription: {
        email: "proof-reader@example.test",
        subscription_premium_tier_names: [],
      },
    },
  },
};
test("package preview transports bounded nested sample rows", async ({
  mock,
}) => {
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { sample } }),
  );
  const response = await packages.preview(proposal, sample);
  deepStrictEqual(response.sample, sample);
  equal(fetch.mock.callCount(), 1);
  const [url, request] = fetch.mock.calls[0].arguments;
  equal(String(url), "https://platform.example/plugin-packages/preview");
  equal(request?.method, "POST");
  deepStrictEqual(JSON.parse(String(request?.body)), { proposal, sample });
});

test("package preview transports composite write fields and bounded reference lists", async ({
  mock,
}) => {
  const compositeProposal: PluginProposal = {
    kind: "package",
    manifest: {
      ...proposal.manifest,
      key: "crm-salesforce",
      name: "Salesforce",
      operations: ["execute"],
    },
  };
  const composite: PluginSampleInput = {
    operation: "execute",
    input: {
      resource: "composite",
      requests: [
        {
          operation: "create",
          resource: "Account",
          fields: { Name: "Northline Press" },
        },
        {
          operation: "create",
          resource: "Contact",
          fields: { LastName: "Wong", AccountId: "@{request1.id}" },
        },
      ],
    },
    result: {
      describe: [
        { resource: "Contact", fields: { AccountId: [3, ["Account"]] } },
      ],
    },
  };
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { sample: composite } }),
  );
  deepStrictEqual(
    (await packages.preview(compositeProposal, composite)).sample,
    composite,
  );
  deepStrictEqual(JSON.parse(String(fetch.mock.calls[0].arguments[1]?.body)), {
    proposal: compositeProposal,
    sample: composite,
  });
});

const validation: PluginProposalValidation = {
  kind: "validation",
  status: "passed",
  evidence: "static",
  digest: "a".repeat(64),
  sourceRevision: null,
  diagnostics: [],
  samples: [
    {
      index: 0,
      operation: sample.operation,
      evidence: "inert_sample",
      status: "rendered",
    },
  ],
};

test("package validation is scoped, bounded and rejects missing or mislabeled evidence", async ({
  mock,
}) => {
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({ data: validation }),
  );
  await rejects(packages.validate(proposal, Array(7).fill(sample)), {
    status: 422,
  });
  deepStrictEqual(await packages.validate(proposal, [sample]), validation);
  equal(fetch.mock.callCount(), 1);
  const [url, request] = fetch.mock.calls[0].arguments;
  equal(String(url), "https://platform.example/plugin-packages/preview");
  equal(request?.method, "POST");
  equal(new Headers(request?.headers).get("workspace"), "workspace");
  deepStrictEqual(JSON.parse(String(request?.body)), {
    validate: true,
    proposal,
    samples: [sample],
  });
  for (const data of [
    {},
    { ...validation, samples: [] },
    { ...validation, evidence: "provider" },
  ]) {
    fetch.mock.mockImplementationOnce(async () => Response.json({ data }));
    await rejects(packages.validate(proposal, [sample]), { status: 502 });
  }
});

test("official source proposals pin an explicit subset and carry reviewed consumer metadata", async ({
  mock,
}) => {
  const source = {
    status: "active",
    key: "packing-reports",
    name: "Packing Reports",
    sourceRevision: "a".repeat(64),
    operations: [
      {
        name: "list_reports",
        routes: ["chat", "application/application_gateway"],
      },
      { name: "get_report", routes: ["chat"] },
      { name: "unavailable", routes: [] },
    ],
  } as const;
  const draft = {
    version: "1.1.0",
    description: "Review packing reports.",
    operations: ["list_reports"],
    publisher: {
      organization: "Packing Desk",
      domain: "packing.example",
      support: "support@packing.example",
      publicKey: "z".repeat(43),
    },
  };
  const legacyShape = pluginSourceProposal(source, draft);
  equal(Object.hasOwn(legacyShape.manifest, "trusted"), false);
  equal(Object.hasOwn(legacyShape.manifest, "evidence"), false);
  equal(Object.hasOwn(legacyShape.manifest, "http"), false);
  const trusted = pluginSourceProposal(source, {
    ...draft,
    trusted: { consumers: { list_reports: ["application"] } },
  });
  deepStrictEqual(trusted.manifest, {
    format: 1,
    key: source.key,
    name: source.name,
    sourceRevision: source.sourceRevision,
    audience: "official",
    ...draft,
    trusted: { consumers: { list_reports: ["application"] } },
  });
  for (const operations of [
    [],
    ["unavailable"],
    ["list_reports", "list_reports"],
  ]) {
    throws(() => pluginSourceProposal(source, { ...draft, operations }), {
      status: 422,
    });
  }
  throws(
    () => pluginSourceProposal({ ...source, sourceRevision: "stale" }, draft),
    { status: 422 },
  );
  throws(
    () =>
      pluginSourceProposal(source, {
        ...draft,
        trusted: { consumers: { get_report: ["chat"] } },
      }),
    { status: 422 },
  );
  const tools: PluginToolDescriptor[] = [
    {
      id: "packing-reports/list_reports",
      operation: "list_reports",
      name: "List packing reports",
      description: "Review packing reports.",
      consumers: ["application/application_gateway"],
      effect: "read",
      access: {
        authentication: "apiKey",
        scopeBasis: "plugin_declaration",
        scopes: [],
        connectionRequired: true,
        connectionScope: "workspace",
        assignmentScope: "project",
      },
      approval: { mode: "consumer_policy", consequential: false },
      verification: {
        method: "not_applicable",
        independentRecovery: false,
        acknowledgement: null,
        liveAcceptance: "not_established",
      },
    },
  ];
  tools.push({
    ...tools[0]!,
    id: "packing-reports/update_report",
    operation: "update_report",
    name: "Update packing report",
    description: "Update an existing packing report.",
    effect: "standard",
    verification: {
      method: "provider_acknowledgment",
      independentRecovery: false,
      acknowledgement: "observed_after_submission",
      liveAcceptance: "not_established",
      writeEvidence: {
        registration: {
          executor: "workspace_adapter",
          readbackPlan: false,
          interruptedObserver: false,
        },
        immediate: {
          response: "observed_after_submission",
          verification: "adapter_readback",
        },
        interruptedRecovery: { mode: "none" },
        conditionalCallback: "none",
        retryUncertain: false,
      },
    },
  });
  const mapping: NonNullable<PluginRoute["mapping"]> = {
    request: { cursor: "page_token" },
    response: { entries: ["reports", "items"] },
    pagination: { inputField: "cursor", resultPath: ["paging", "next"] },
  };
  const mapped: PluginProposal = {
    kind: "package",
    manifest: {
      format: 1,
      key: "inventory-catalog",
      name: "Inventory Catalog",
      version: "1.0.0",
      description: "Review inventory.",
      audience: "private",
      operations: ["list_reports"],
      http: {
        host: "inventory.example",
        authentication: "none",
        routes: {
          list_reports: {
            method: "GET",
            effect: "read",
            path: "/reports",
            fields: ["cursor"],
            mapping,
          },
        },
      },
    },
  };
  const consumerChanges = [
    { operation: "list_reports", added: ["application"], removed: ["chat"] },
  ];
  const fetch = mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: {
        revision: source.sourceRevision,
        permissions: [{ mapping }],
        consumerChanges,
        tools,
      },
    }),
  );
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const checked = await packages.preview(trusted);
  deepStrictEqual(checked.consumerChanges, consumerChanges);
  equal(checked.tools?.[0]?.verification.liveAcceptance, "not_established");
  deepStrictEqual(checked.tools, tools);
  deepStrictEqual(
    (await packages.preview(mapped)).permissions?.[0]?.mapping,
    mapping,
  );
  deepStrictEqual(
    fetch.mock.calls.map((call) => JSON.parse(String(call.arguments[1]?.body))),
    [trusted, mapped],
  );
});

test("CLI emits validation JSON and exits 2 for a failed check without echoing the sample", (t) => {
  const home = mkdtempSync(join(tmpdir(), "clients-validation-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const run = (report: PluginProposalValidation, code: number) => {
    const input = report.samples.length
      ? { proposal, samples: [sample] }
      : proposal;
    const mock = `globalThis.fetch = async (url, request) => {
      if (url.pathname !== "/plugin-packages/preview" || request.method !== "POST" ||
          !JSON.parse(request.body).validate) throw Error("Unexpected request");
      return Response.json({ data: ${JSON.stringify(report)} });
    }`;
    const check = spawnSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent(mock),
        "packages/cli/dist/index.cjs",
        "workspace",
        "plugin-packages",
        "validate",
        "--workspace",
        "one",
        "--config",
        join(home, "cli.json"),
        "--json",
        "--data",
        "-",
      ],
      {
        input: JSON.stringify(input),
        encoding: "utf8",
        env: {
          HOME: home,
          PLAYBOOKS_API_URL: "https://platform.example",
          PLAYBOOKS_TOKEN: "fixture",
        },
      },
    );
    equal(check.status, code, check.stderr);
    equal(check.stderr, "");
    deepStrictEqual(JSON.parse(check.stdout), { data: report });
  };
  run(validation, 0);
  for (const outcome of [
    { status: "failed", code: "sample_invalid" },
    { status: "unavailable", code: "sample_unavailable" },
  ] as const) {
    run(
      {
        ...validation,
        samples: [{ index: 0, evidence: "inert_sample", ...outcome }],
      },
      2,
    );
  }
  run(
    {
      ...validation,
      status: "failed",
      samples: [],
      digest: null,
      diagnostics: [
        {
          area: "manifest",
          field: "/manifest/version",
          code: "manifest_invalid",
          reason: "Check the version.",
        },
      ],
    },
    2,
  );
});

test("an encoded-grid publication preview identifies the prerequisite preview operation", async ({
  mock,
}) => {
  const packages = new PlaybooksSDK({
    baseUrl: "https://platform.example",
  }).workspaces.reference("workspace").pluginPackages;
  const response: PluginPackagePreview = {
    uuid: "f7e9ebc0-9aa9-4cfa-83d8-537dc9bdfb30",
    digest: "a".repeat(64),
    requestId: "eee40145-3bb4-4b72-8c6e-1f9dde2e7096",
    key: "display-example",
    version: "1.0.0",
    operation: "publish",
    preview: {
      host: "display.example",
      method: "POST",
      path: "/board",
      effect: "external_irreversible",
      fields: { message: "Studio briefing" },
      previewOperation: "preview",
      confirmation: "example-confirmation",
    },
  };
  mock.method(globalThis, "fetch", async () =>
    Response.json({ data: response }),
  );
  const { preview } = await packages.execute({
    uuid: response.uuid,
    digest: response.digest,
    requestId: response.requestId,
    operation: response.operation,
    input: {
      message: "Studio briefing",
      previewReference: "example-reference",
    },
  });
  equal(preview.previewOperation, "preview");
});
