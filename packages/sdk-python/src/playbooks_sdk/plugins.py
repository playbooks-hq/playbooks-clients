import re
from collections.abc import Mapping, Sequence
from typing import Literal, NotRequired, TypeAlias, TypedDict, cast

from playbooks_sdk.error import PlaybooksError
from playbooks_sdk.resource import Data

CollaborativeProvider = Literal["slack", "teams", "discord"]


def collaborative_account(provider: CollaborativeProvider, workspace_connection_id: int) -> str:
    if provider not in ("slack", "teams", "discord"):
        raise PlaybooksError(422, "Choose Slack, Microsoft Teams, or Discord.")
    if type(workspace_connection_id) is not int or workspace_connection_id < 1:
        raise PlaybooksError(422, "Choose a valid Workspace Connection.")
    return f"/plugins/{provider}/{workspace_connection_id}"


PluginCardView = Literal[
    "line", "area", "bar", "sparkline", "comparison", "donut", "progress", "table"
]
PluginCardAction = Literal["refresh", "expand", "download", "artifact", "source"]


class PluginCardUnitBinding(TypedDict):
    """Bind a unit to a result string, with at most one child lookup."""

    source: Literal["result"]
    field: str
    property: NotRequired[str]


class PluginCardVisualization(TypedDict):
    """Render a bounded table. The first view opens by default."""

    views: list[PluginCardView]
    labelColumn: int
    valueColumn: int
    summary: Literal["last", "sum"]
    showChange: NotRequired[Literal[False]]
    unit: NotRequired[str | PluginCardUnitBinding]
    goal: NotRequired[float]
    seriesColumn: NotRequired[int]
    ranges: NotRequired[list[int]]
    xAxis: NotRequired[Literal["time", "category"]]
    gapAfterMs: NotRequired[int]


class _PluginCardSourceField(TypedDict):
    field: str


class PluginCardSourceLink(TypedDict):
    """Declare a read's Source destination on its approved HTTPS host."""

    host: str
    path: list[str | _PluginCardSourceField]


class _CollectionSort(TypedDict):
    column: int
    direction: Literal["asc", "desc"]


class _CollectionWindow(TypedDict):
    position: Literal["head", "tail"]
    count: int


class _CollectionScale(TypedDict):
    column: int
    kind: Literal["scale"]
    factor: float


class _CollectionUnixTime(TypedDict):
    column: int
    kind: Literal["unixTime"]
    unit: Literal["seconds", "milliseconds"]


PluginCardCollectionCellTransform: TypeAlias = _CollectionScale | _CollectionUnixTime


class PluginCardCollectionTransform(TypedDict, total=False):
    """Transform up to 2,000 result rows before applying the card's display limit."""

    rows: Literal["parallel"]
    sort: _CollectionSort
    window: _CollectionWindow
    cells: list[PluginCardCollectionCellTransform]


class PluginReadCardOptions(TypedDict, total=False):
    """Optional presentation fields to include in a version-one read card."""

    visualization: PluginCardVisualization
    actions: list[PluginCardAction]
    attribution: str
    sourceLink: PluginCardSourceLink


class PluginHttpPagination(TypedDict):
    inputField: str
    resultPath: list[str]


class PluginHttpMapping(TypedDict, total=False):
    """Request field aliases and own-field result projections for a bounded HTTP route."""

    request: dict[str, str]
    response: dict[str, list[str]]
    pagination: PluginHttpPagination


class PluginHttpRoute(TypedDict):
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE"]
    path: str
    effect: Literal["read", "standard", "destructive", "external_irreversible"]
    fields: NotRequired[list[str]]
    presentation: NotRequired[Data]
    resourceChoice: NotRequired[Data]
    mapping: NotRequired[PluginHttpMapping]


class PluginHttpAdapter(TypedDict):
    host: str
    authentication: Literal["none", "oauth2", "apiKey"]
    routes: dict[str, PluginHttpRoute]
    setup: NotRequired[str]
    apiKeyHeader: NotRequired[str]
    oauth: NotRequired[Data]
    encodedGrid: NotRequired[Data]


PluginTrustedConsumer = Literal["chat", "project_operator", "application", "agent"]


class PluginTrustedConsumers(TypedDict):
    """Consumer ceiling for a signed Official native package, subject to live grants."""

    consumers: dict[str, list[PluginTrustedConsumer]]


class PluginPublisher(TypedDict):
    organization: str
    domain: str
    support: str
    publicKey: str


class PluginReleaseEvidence(TypedDict):
    operations: dict[str, str]
    gallery: list[str]


class PluginManifest(TypedDict):
    format: Literal[1]
    key: str
    version: str
    audience: Literal["private", "workspace", "community", "official"]
    name: str
    description: str
    operations: list[str]
    sourceRevision: NotRequired[str]
    packageFilesDigest: NotRequired[str]
    presentations: NotRequired[dict[str, Data]]
    trusted: NotRequired[PluginTrustedConsumers]
    publisher: NotRequired[PluginPublisher]
    evidence: NotRequired[PluginReleaseEvidence]
    http: NotRequired[PluginHttpAdapter]


class PackageProposal(TypedDict):
    kind: Literal["package"]
    manifest: Data | PluginManifest


class ClaimProposal(TypedDict):
    kind: Literal["claim"]
    claim: Data


PluginProposal: TypeAlias = PackageProposal | ClaimProposal


def plugin_source_proposal(
    source: Mapping[str, object],
    *,
    version: str,
    description: str,
    publisher: PluginPublisher,
    operations: Sequence[str],
    name: str | None = None,
    package_files_digest: str | None = None,
    presentations: dict[str, Data] | None = None,
    trusted: PluginTrustedConsumers | None = None,
    evidence: PluginReleaseEvidence | None = None,
) -> PackageProposal:
    """Prepare an Official native draft from an exact source revision and operation subset."""
    key, revision, source_operations = (
        source.get("key"),
        source.get("sourceRevision"),
        source.get("operations"),
    )
    if (
        source.get("status") != "active"
        or not isinstance(key, str)
        or not key.strip()
        or not isinstance(revision, str)
        or not re.fullmatch(r"[a-f0-9]{64}", revision)
        or not isinstance(source_operations, list)
    ):
        raise PlaybooksError(422, "Supply an active plugin source with its exact source revision.")
    routed = {
        item["name"]
        for item in source_operations
        if isinstance(item, dict)
        and isinstance(item.get("name"), str)
        and isinstance(item.get("routes"), list)
        and item["routes"]
    }
    if (
        isinstance(operations, (str, bytes))
        or not isinstance(operations, Sequence)
        or not 1 <= len(operations) <= 120
        or any(not isinstance(item, str) or item not in routed for item in operations)
        or len(set(operations)) != len(operations)
    ):
        raise PlaybooksError(
            422, "Choose distinct operations with delivery routes in this source revision."
        )
    selected = set(operations)
    if (presentations is not None and not selected.issuperset(presentations)) or (
        evidence is not None and not selected.issuperset(evidence["operations"])
    ):
        raise PlaybooksError(422, "Use only selected operations in source proposal declarations.")
    if trusted is not None:
        entries = trusted["consumers"]
        allowed = ("chat", "project_operator", "application", "agent")
        if set(entries) != selected or any(
            not isinstance(values, list)
            or not values
            or any(value not in allowed for value in values)
            or len(set(values)) != len(values)
            for values in entries.values()
        ):
            raise PlaybooksError(
                422, "Declare distinct trusted consumers for every selected operation."
            )
    source_name = source.get("name") if name is None else name
    if not isinstance(source_name, str) or not source_name.strip():
        raise PlaybooksError(422, "Provide a name for the source proposal.")
    manifest: PluginManifest = {
        "format": 1,
        "key": key,
        "sourceRevision": revision,
        "version": version,
        "audience": "official",
        "name": source_name,
        "description": description,
        "operations": list(operations),
        "publisher": publisher,
    }
    if package_files_digest is not None:
        manifest["packageFilesDigest"] = package_files_digest
    if presentations is not None:
        manifest["presentations"] = presentations
    if trusted is not None:
        manifest["trusted"] = trusted
    if evidence is not None:
        manifest["evidence"] = evidence
    return {"kind": "package", "manifest": manifest}


class PluginProposalDiagnostic(TypedDict):
    code: Literal[
        "manifest_invalid",
        "source_revision_changed",
        "proposal_incompatible",
        "release_profile_unsupported",
        "release_host_mismatch",
        "route_path_invalid",
        "route_effect_invalid",
        "route_source_host_mismatch",
    ]
    reason: str
    area: Literal["manifest", "source", "release", "route"]
    field: NotRequired[str]
    operation: NotRequired[str]
    route: NotRequired[str]


class PluginSampleValidation(TypedDict):
    index: int
    operation: NotRequired[str]
    evidence: Literal["inert_sample"]
    status: Literal["rendered", "failed", "unavailable"]
    code: NotRequired[Literal["sample_invalid", "sample_unavailable", "sample_incomplete"]]


class _PluginToolAccess(TypedDict):
    authentication: str
    scopeBasis: Literal["plugin_declaration"]
    scopes: list[str]
    connectionRequired: bool
    connectionScope: str | None
    assignmentScope: str | None


class _PluginToolApproval(TypedDict):
    mode: Literal["consumer_policy", "explicit_request"]
    consequential: bool | None


class _PluginWriteRegistration(TypedDict):
    executor: Literal["registered_operation", "workspace_adapter"]
    readbackPlan: bool
    interruptedObserver: bool


class _PluginImmediateWriteEvidence(TypedDict):
    response: Literal[
        "submitted",
        "provider_response",
        "conditional_submission",
        "registered_acknowledgement",
        "provider_response_checkpoint",
        "observed_after_submission",
        "checked_batch_response",
        "handler_response",
    ]
    verification: Literal[
        "none", "checked_response", "adapter_readback", "conditional_adapter_readback"
    ]


class _PluginNoInterruptedRecovery(TypedDict):
    mode: Literal["none"]


class _PluginInterruptedRecovery(TypedDict):
    mode: Literal["response_checkpoint", "registered_observer", "local_finalization_checkpoint"]
    method: str


class PluginWriteEvidence(TypedDict):
    """Declared evidence capability for a native write, independent of a request result."""

    registration: _PluginWriteRegistration
    immediate: _PluginImmediateWriteEvidence
    interruptedRecovery: _PluginNoInterruptedRecovery | _PluginInterruptedRecovery
    conditionalCallback: Literal["none", "signed_provider_event"]
    retryUncertain: Literal[False]


class _PluginToolVerification(TypedDict):
    method: str
    independentRecovery: bool | None
    acknowledgement: str | None
    liveAcceptance: Literal["not_established"]
    conditionalMethod: NotRequired[str]
    requiresSignedCallback: NotRequired[bool]
    responseEvidence: NotRequired[str]
    recoveryEvidence: NotRequired[str]
    writeEvidence: NotRequired[PluginWriteEvidence]


class PluginToolDescriptor(TypedDict):
    """Declared inventory for review. Live entitlement and acceptance are separate."""

    id: str
    operation: str
    name: str
    description: str
    consumers: list[str]
    effect: Literal["read", "standard", "destructive", "external_irreversible", "provider_managed"]
    access: _PluginToolAccess
    approval: _PluginToolApproval
    verification: _PluginToolVerification


class PluginConsumerChange(TypedDict):
    operation: str
    added: list[PluginTrustedConsumer]
    removed: list[PluginTrustedConsumer]


class PluginProposalPermission(TypedDict):
    name: str
    effect: str
    method: NotRequired[str]
    path: NotRequired[str]
    mapping: NotRequired[PluginHttpMapping]
    trustedConsumers: NotRequired[list[PluginTrustedConsumer]]
    routes: NotRequired[list[str]]
    executionOwners: NotRequired[dict[str, str]]
    readback: NotRequired[str | None]
    verification: NotRequired[Data | None]
    presentation: NotRequired[Data]


class PluginProposalPreview(TypedDict):
    key: str
    digest: str
    revision: str | None
    active: bool
    signatureRequired: bool
    previewOnly: NotRequired[bool]
    requiresPublisher: NotRequired[bool]
    requiresAdapter: NotRequired[bool]
    host: NotRequired[str]
    setup: NotRequired[str]
    authentication: NotRequired[str]
    apiKeyHeader: NotRequired[str]
    tokenPath: NotRequired[str]
    scopes: NotRequired[list[str]]
    sourcePackage: NotRequired[Data]
    sampleOperations: NotRequired[list[str]]
    sample: NotRequired[Data]
    permissions: NotRequired[list[PluginProposalPermission]]
    tools: NotRequired[list[PluginToolDescriptor]]
    added: NotRequired[list[str]]
    changed: NotRequired[list[str]]
    removed: NotRequired[list[str]]
    consumerChanges: NotRequired[list[PluginConsumerChange]]


class PluginProposalValidation(TypedDict):
    """Status covers static checks only. Inspect each sample separately."""

    kind: Literal["validation"]
    status: Literal["passed", "failed"]
    evidence: Literal["static"]
    sourceRevision: str | None
    digest: str | None
    diagnostics: list[PluginProposalDiagnostic]
    samples: list[PluginSampleValidation]
    tools: NotRequired[list[PluginToolDescriptor]]


def validation_request(proposal: PluginProposal, samples: list[Data] | None) -> Data:
    body: Data = {"validate": True, "proposal": proposal}
    if samples is not None:
        if not isinstance(samples, list) or len(samples) > 6:
            raise PlaybooksError(422, "Provide an array of up to six plugin samples.")
        body["samples"] = samples
    return body


def validation_report(data: object, count: int) -> PluginProposalValidation:
    if (
        not isinstance(data, dict)
        or data.get("kind") != "validation"
        or data.get("evidence") != "static"
        or data.get("status") not in ("passed", "failed")
        or not isinstance(data.get("diagnostics"), list)
        or not isinstance(data.get("samples"), list)
        or len(data["samples"]) != count
        or any(
            not isinstance(sample, dict)
            or sample.get("evidence") != "inert_sample"
            or sample.get("index") != index
            or sample.get("status") not in ("rendered", "failed", "unavailable")
            for index, sample in enumerate(data["samples"])
        )
    ):
        raise PlaybooksError(502, "The server returned an invalid plugin validation report.")
    return cast(PluginProposalValidation, data)


class PluginSubmission(TypedDict):
    proposal: PluginProposal
    digest: str
    signature: NotRequired[str]


class PluginPackageTarget(TypedDict):
    uuid: str
    digest: str


class _ProjectOperatorReleaseUpdate(TypedDict):
    revision: str
    projectOperatorRelease: PluginPackageTarget | None


class SiteConnectionReleaseUpdate(TypedDict):
    revision: str
    applicationRelease: PluginPackageTarget | None


ProjectPluginReleaseUpdate: TypeAlias = _ProjectOperatorReleaseUpdate | SiteConnectionReleaseUpdate


class AgentPluginBinding(TypedDict):
    capability: str
    pluginId: int
    agentRelease: NotRequired[PluginPackageTarget | None]


class _ProjectAgentDetails(TypedDict, total=False):
    description: str
    resources: Data
    bindingRequirements: list[str]
    bindings: list[AgentPluginBinding]
    enabled: bool


class ProjectAgentCreate(_ProjectAgentDetails):
    name: str
    idempotencyKey: str
    configuration: Data


class ProjectAgentUpdate(_ProjectAgentDetails):
    expectedRevision: int
    name: NotRequired[str]
    configuration: NotRequired[Data]


class PluginPackageConnection(TypedDict):
    connectionId: str
    revision: str
    name: str
    chat: bool


class PluginPackageEntry(PluginPackageTarget):
    key: str
    state: str
    sourceRevision: NotRequired[str | None]
    installed: bool
    connections: list[PluginPackageConnection]
    previous: str | None
    eligible: bool
    changed: list[str]
    added: list[str]
    removed: list[str]
    consumerChanges: NotRequired[list[PluginConsumerChange]]
    mine: bool
    proposal: NotRequired[PluginProposal]


class PluginPackageInvocation(PluginPackageTarget):
    """Supply both connectionId and revision for Official HTTP and authenticated operations."""

    requestId: str
    operation: str
    input: dict[str, str | int | float | bool]
    connectionId: NotRequired[str]
    revision: NotRequired[str]
    confirmation: NotRequired[str]


class PluginPackageReceiptHistoryEntry(PluginPackageTarget):
    """Connection attribution is optional. IDs and revisions are opaque strings."""

    requestId: str
    key: str
    version: str
    operation: str
    createdAt: str
    state: Literal["pending", "acknowledged", "consumed", "rejected", "submitted", "unconfirmed"]
    effect: str
    connectionId: NotRequired[str]
    connectionName: NotRequired[str]
    revision: NotRequired[str]
    presentation: NotRequired[dict[str, object]]


class InstallPackage(PluginPackageTarget):
    action: Literal["install"]
    previous: str | None


class ManagePackage(PluginPackageTarget):
    action: Literal["share", "remove", "withdraw"]


PluginPackageAction: TypeAlias = InstallPackage | ManagePackage
