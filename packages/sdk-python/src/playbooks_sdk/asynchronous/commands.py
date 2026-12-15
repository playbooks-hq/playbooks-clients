from typing import Any

from playbooks_sdk.asynchronous.core import Endpoint
from playbooks_sdk.command_types import CommandCreate, CommandDuplicate, CommandUpdate
from playbooks_sdk.resource import ApiResponse, Resource, identifier


class Commands(Endpoint):
    async def list(self, *, query: str | None = None, archived: bool | None = None) -> ApiResponse:
        return await self._list(self._path, {"query": query, "archived": archived})

    async def get(self, id: str) -> Resource:
        result: Resource = await self._get(f"{self._path}/{identifier(id)}")
        return result

    async def create(self, data: CommandCreate) -> Any:
        return await self._action(self._path, "POST", dict(data))

    async def update(self, id: str, data: CommandUpdate) -> Any:
        return await self._action(f"{self._path}/{identifier(id)}", "PUT", dict(data))

    async def duplicate(self, id: str, data: CommandDuplicate) -> Any:
        return await self._action(f"{self._path}/{identifier(id)}/duplicate", "POST", dict(data))

    async def archive(self, id: str, revision: str) -> Any:
        return await self._action(
            f"{self._path}/{identifier(id)}/archive", "POST", {"revision": revision}
        )

    async def restore(self, id: str, revision: str) -> Any:
        return await self._action(
            f"{self._path}/{identifier(id)}/restore", "POST", {"revision": revision}
        )

    async def delete(self, id: str, revision: str) -> None:
        await self._transport.request(
            f"{self._path}/{identifier(id)}",
            "DELETE",
            params={"revision": revision},
            read_only=False,
        )
