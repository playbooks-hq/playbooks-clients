from playbooks_sdk.asynchronous.core import Endpoint, Listing
from playbooks_sdk.connectors import CollaborativeProvider, collaborative_account
from playbooks_sdk.resource import ApiResponse, Data, identifier


class SharedConnector(Endpoint):
    async def list_destinations(self) -> ApiResponse:
        return await self._list(f"{self._path}/destinations", {})

    async def list_conversation_bindings(self) -> ApiResponse:
        return await self._list(f"{self._path}/conversation-bindings", {})

    async def save_conversation_binding(self, data: Data) -> Data:
        result: Data = await self._action(f"{self._path}/conversation-bindings", "POST", data)
        return result

    async def remove_conversation_binding(self, binding_id: int, binding_revision: int) -> None:
        await self._transport.request(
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
