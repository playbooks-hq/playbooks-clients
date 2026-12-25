from typing import Literal

from playbooks_sdk.error import PlaybooksError

CollaborativeProvider = Literal["slack", "teams", "discord"]


def collaborative_account(provider: CollaborativeProvider, workspace_connector_id: int) -> str:
    if provider not in ("slack", "teams", "discord"):
        raise PlaybooksError(422, "Choose Slack, Microsoft Teams, or Discord.")
    if type(workspace_connector_id) is not int or workspace_connector_id < 1:
        raise PlaybooksError(422, "Choose a valid Workspace connector account.")
    return f"/connectors/{provider}/{workspace_connector_id}"
