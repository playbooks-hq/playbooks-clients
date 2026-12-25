from playbooks_sdk.connectors import CollaborativeProvider, collaborative_account
from playbooks_sdk.resource import ApiResponse, Data, identifier
from playbooks_sdk.sync.core import Endpoint, Listing


class SharedConnector(Endpoint):
    def list_destinations(self) -> ApiResponse:
        return self._list(f"{self._path}/destinations", {})

    def list_conversation_bindings(self) -> ApiResponse:
        return self._list(f"{self._path}/conversation-bindings", {})

    def save_conversation_binding(self, data: Data) -> Data:
        result: Data = self._action(f"{self._path}/conversation-bindings", "POST", data)
        return result

    def remove_conversation_binding(self, binding_id: int, binding_revision: int) -> None:
        self._transport.request(
            f"{self._path}/conversation-bindings/{identifier(binding_id)}",
            "DELETE",
            params={"bindingRevision": binding_revision},
            read_only=False,
        )


class Connectors(Listing):
    def shared(
        self, provider: CollaborativeProvider, workspace_connector_id: int
    ) -> SharedConnector:
        return SharedConnector(
            self._transport, collaborative_account(provider, workspace_connector_id)
        )
