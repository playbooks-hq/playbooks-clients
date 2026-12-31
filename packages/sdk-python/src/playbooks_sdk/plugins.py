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


class PackageProposal(TypedDict):
    kind: Literal["package"]
    manifest: Data


class ClaimProposal(TypedDict):
    kind: Literal["claim"]
    claim: Data


PluginProposal: TypeAlias = PackageProposal | ClaimProposal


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


class PluginProposalValidation(TypedDict):
    """Status covers static checks only. Inspect each sample separately."""

    kind: Literal["validation"]
    status: Literal["passed", "failed"]
    evidence: Literal["static"]
    sourceRevision: str | None
    digest: str | None
    diagnostics: list[PluginProposalDiagnostic]
    samples: list[PluginSampleValidation]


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
