from typing import Literal, NotRequired, TypeAlias, TypedDict

from playbooks_sdk.error import PlaybooksError
from playbooks_sdk.resource import Data

CollaborativeProvider = Literal["slack", "teams", "discord"]


def collaborative_account(provider: CollaborativeProvider, workspace_connector_id: int) -> str:
    if provider not in ("slack", "teams", "discord"):
        raise PlaybooksError(422, "Choose Slack, Microsoft Teams, or Discord.")
    if type(workspace_connector_id) is not int or workspace_connector_id < 1:
        raise PlaybooksError(422, "Choose a valid Workspace connector account.")
    return f"/connectors/{provider}/{workspace_connector_id}"


class PackageProposal(TypedDict):
    kind: Literal["package"]
    manifest: Data


class ClaimProposal(TypedDict):
    kind: Literal["claim"]
    claim: Data


ConnectorProposal: TypeAlias = PackageProposal | ClaimProposal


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
