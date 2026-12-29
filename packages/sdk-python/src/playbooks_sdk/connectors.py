from typing import Literal, NotRequired, TypeAlias, TypedDict, cast

from playbooks_sdk.error import PlaybooksError
from playbooks_sdk.resource import Data

CollaborativeProvider = Literal["slack", "teams", "discord"]


def collaborative_account(provider: CollaborativeProvider, workspace_connector_id: int) -> str:
    if provider not in ("slack", "teams", "discord"):
        raise PlaybooksError(422, "Choose Slack, Microsoft Teams, or Discord.")
    if type(workspace_connector_id) is not int or workspace_connector_id < 1:
        raise PlaybooksError(422, "Choose a valid Workspace connector account.")
    return f"/connectors/{provider}/{workspace_connector_id}"


ConnectorCardView = Literal[
    "line", "area", "bar", "sparkline", "comparison", "donut", "progress", "table"
]
ConnectorCardAction = Literal["refresh", "expand", "download", "artifact", "source"]


class ConnectorCardUnitBinding(TypedDict):
    """Bind a unit to a result string, with at most one child lookup."""

    source: Literal["result"]
    field: str
    property: NotRequired[str]


class ConnectorCardVisualization(TypedDict):
    """Render a bounded table. The first view opens by default."""

    views: list[ConnectorCardView]
    labelColumn: int
    valueColumn: int
    summary: Literal["last", "sum"]
    showChange: NotRequired[Literal[False]]
    unit: NotRequired[str | ConnectorCardUnitBinding]
    goal: NotRequired[float]
    seriesColumn: NotRequired[int]
    ranges: NotRequired[list[int]]
    xAxis: NotRequired[Literal["time", "category"]]
    gapAfterMs: NotRequired[int]


class _ConnectorCardSourceField(TypedDict):
    field: str


class ConnectorCardSourceLink(TypedDict):
    """Declare a read's Source destination on its approved HTTPS host."""

    host: str
    path: list[str | _ConnectorCardSourceField]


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


ConnectorCardCollectionCellTransform: TypeAlias = _CollectionScale | _CollectionUnixTime


class ConnectorCardCollectionTransform(TypedDict, total=False):
    """Transform up to 2,000 result rows before applying the card's display limit."""

    rows: Literal["parallel"]
    sort: _CollectionSort
    window: _CollectionWindow
    cells: list[ConnectorCardCollectionCellTransform]


class ConnectorReadCardOptions(TypedDict, total=False):
    """Optional presentation fields to include in a version-one read card."""

    visualization: ConnectorCardVisualization
    actions: list[ConnectorCardAction]
    attribution: str
    sourceLink: ConnectorCardSourceLink


class PackageProposal(TypedDict):
    kind: Literal["package"]
    manifest: Data


class ClaimProposal(TypedDict):
    kind: Literal["claim"]
    claim: Data


ConnectorProposal: TypeAlias = PackageProposal | ClaimProposal


class ConnectorProposalDiagnostic(TypedDict):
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


class ConnectorSampleValidation(TypedDict):
    index: int
    operation: NotRequired[str]
    evidence: Literal["inert_sample"]
    status: Literal["rendered", "failed", "unavailable"]
    code: NotRequired[Literal["sample_invalid", "sample_unavailable", "sample_incomplete"]]


class ConnectorProposalValidation(TypedDict):
    """Status covers static checks only. Inspect each sample separately."""

    kind: Literal["validation"]
    status: Literal["passed", "failed"]
    evidence: Literal["static"]
    sourceRevision: str | None
    digest: str | None
    diagnostics: list[ConnectorProposalDiagnostic]
    samples: list[ConnectorSampleValidation]


def validation_request(proposal: ConnectorProposal, samples: list[Data] | None) -> Data:
    body: Data = {"validate": True, "proposal": proposal}
    if samples is not None:
        if not isinstance(samples, list) or len(samples) > 6:
            raise PlaybooksError(422, "Provide an array of up to six connector samples.")
        body["samples"] = samples
    return body


def validation_report(data: object, count: int) -> ConnectorProposalValidation:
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
        raise PlaybooksError(502, "The server returned an invalid connector validation report.")
    return cast(ConnectorProposalValidation, data)


class ConnectorSubmission(TypedDict):
    proposal: ConnectorProposal
    digest: str
    signature: NotRequired[str]


class ConnectorPackageTarget(TypedDict):
    uuid: str
    digest: str


class ConnectorPackageInvocation(ConnectorPackageTarget):
    requestId: str
    operation: str
    input: dict[str, str | int | float | bool]
    confirmation: NotRequired[str]


class InstallPackage(ConnectorPackageTarget):
    action: Literal["install"]
    previous: str | None


class ManagePackage(ConnectorPackageTarget):
    action: Literal["share", "remove", "withdraw"]


ConnectorPackageAction: TypeAlias = InstallPackage | ManagePackage
