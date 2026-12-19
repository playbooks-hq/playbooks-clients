from typing import Any

from playbooks_sdk.command_types import (
    CommandCreate,
    CommandDefinition,
    CommandDefinitionInput,
    CommandDefinitionValidation,
    CommandDuplicate,
    CommandUpdate,
)
from playbooks_sdk.resource import ApiResponse, Resource, identifier
from playbooks_sdk.sync.core import Endpoint


class Commands(Endpoint):
    def list(self, *, query: str | None = None, archived: bool | None = None) -> ApiResponse:
        return self._list(self._path, {"query": query, "archived": archived})

    def get(self, id: str) -> Resource:
        result: Resource = self._get(f"{self._path}/{identifier(id)}")
        return result

    def create(self, data: CommandCreate) -> Any:
        return self._action(self._path, "POST", dict(data))

    def validate(self, data: CommandDefinitionInput) -> CommandDefinitionValidation:
        result: CommandDefinitionValidation = self._action(
            f"{self._path}/validate", "POST", dict(data)
        )
        return result

    def import_definition(self, data: CommandDefinitionInput) -> Any:
        return self._action(f"{self._path}/import", "POST", dict(data))

    def export_definition(self, id: str) -> CommandDefinition:
        result: CommandDefinition = (
            self._transport.request(f"{self._path}/{identifier(id)}/export")
        )["data"]
        return result

    def update(self, id: str, data: CommandUpdate) -> Any:
        return self._action(f"{self._path}/{identifier(id)}", "PUT", dict(data))

    def duplicate(self, id: str, data: CommandDuplicate) -> Any:
        return self._action(f"{self._path}/{identifier(id)}/duplicate", "POST", dict(data))

    def archive(self, id: str, revision: str) -> Any:
        return self._action(
            f"{self._path}/{identifier(id)}/archive", "POST", {"revision": revision}
        )

    def restore(self, id: str, revision: str) -> Any:
        return self._action(
            f"{self._path}/{identifier(id)}/restore", "POST", {"revision": revision}
        )

    def delete(self, id: str, revision: str) -> None:
        self._transport.request(
            f"{self._path}/{identifier(id)}",
            "DELETE",
            params={"revision": revision},
            read_only=False,
        )
