from typing import Any, Literal, Self

from playbooks_sdk.error import PlaybooksError
from playbooks_sdk.resource import (
    ApiResponse,
    Data,
    Identifier,
    Resource,
    identifier,
    query_params,
    record,
    succeeded,
)
from playbooks_sdk.transport import Transport


class Endpoint:
    def __init__(self, transport: Transport, path: str) -> None:
        self._transport = transport
        self._path = path

    def _get(self, path: str, params: Data | None = None, read_only: bool = True) -> Any:
        return record(self._transport.request(path, params=params, read_only=read_only)["data"])

    def _action(self, path: str, method: str, data: Data | None = None) -> Any:
        return succeeded(self._transport.request(path, method, data, read_only=False)["data"], path)

    def _list(self, path: str, options: Data, read_only: bool = True) -> ApiResponse:
        response: ApiResponse = self._transport.request(
            path, params=query_params(options), read_only=read_only
        )
        return {**response, "data": [record(data) for data in response["data"]]}


class ReadEndpoint(Endpoint):
    def get(self) -> Resource:
        result: Resource = self._get(self._path)
        return result


class Settings(ReadEndpoint):
    def update(self, data: Data) -> Any:
        return self._action(self._path, "PUT", data)


class Listing(Endpoint):
    def list(self, **options: Any) -> ApiResponse:
        return self._list(self._path, options)


class ReadCollection(Listing):
    def get(self, id: Identifier, *, include: str | None = None) -> Resource:
        result: Resource = self._get(f"{self._path}/{identifier(id)}", {"include": include})
        return result


class ExploreTemplates(Endpoint):
    def __init__(
        self, public_transport: Transport, authenticated_transport: Transport, path: str
    ) -> None:
        super().__init__(public_transport, path)
        self._authenticated_transport = authenticated_transport

    def get(self, id: Identifier, *, include: str | None = None) -> Resource:
        result: Resource = self._get(f"{self._path}/{identifier(id)}", {"include": include})
        return result

    def versions(self, id: Identifier) -> ApiResponse:
        return self._list(f"{self._path}/{identifier(id)}/versions", {})

    def version(self, id: Identifier, version_id: Identifier) -> Any:
        return self._get(f"{self._path}/{identifier(id)}/versions/{identifier(version_id)}")

    def list(
        self,
        *,
        kind: Literal["project", "chat", "workspace", "all"] = "project",
        view: Literal["discover", "popular", "recent", "following"] = "discover",
        category: str | None = None,
        search: str | None = None,
        query: str | None = None,
        page: int | None = None,
        page_size: int | None = None,
        include: str | None = None,
        workspace: str | None = None,
    ) -> ApiResponse:
        if kind not in ("all", "project", "chat", "workspace"):
            raise PlaybooksError(422, "Select a current Template kind.")
        if view == "following":
            if not workspace:
                raise PlaybooksError(422, "Following requires a selected Workspace.")
            if not self._authenticated_transport.config.api_key:
                raise PlaybooksError(401, "Following requires an API key.")
            transport = self._authenticated_transport.scoped(identifier(workspace))
        else:
            if workspace is not None:
                raise PlaybooksError(422, "Workspace applies only to Following.")
            transport = self._transport
        response: ApiResponse = transport.request(
            self._path,
            params=query_params(
                {
                    "kind": kind,
                    "view": view,
                    "category": category,
                    "search": search,
                    "query": query,
                    "page": page,
                    "pageSize": page_size,
                    "include": include,
                }
            ),
        )
        return {**response, "data": [record(data) for data in response["data"]]}


class EditableResource(Resource):
    _transport: Transport
    _path: str
    _update_method: str

    def __init__(
        self, transport: Transport, path: str, data: Data, update_method: str = "PUT"
    ) -> None:
        super().__init__(data)
        object.__setattr__(self, "_transport", transport)
        object.__setattr__(self, "_path", path)
        object.__setattr__(self, "_update_method", update_method)

    def update(self, data: Data) -> Self:
        updated = succeeded(
            self._transport.request(self._path, self._update_method, data)["data"], self._path
        )
        self._replace(updated)
        return self


class EditableCollection(ReadCollection):
    update_method = "PUT"

    def _wrap(self, data: Data) -> EditableResource:
        id = identifier(data["uuid"] if data.get("uuid") is not None else data["id"])
        return EditableResource(self._transport, f"{self._path}/{id}", data, self.update_method)

    def list(self, **options: Any) -> ApiResponse:
        response = self._list(self._path, options)
        return {**response, "data": [self._wrap(item.to_dict()) for item in response["data"]]}

    def get(self, id: Identifier, *, include: str | None = None) -> EditableResource:
        return self._wrap(
            self._get(f"{self._path}/{identifier(id)}", {"include": include}).to_dict()
        )

    def update(self, id: Identifier, data: Data) -> EditableResource:
        return self._wrap(self._action(f"{self._path}/{identifier(id)}", self.update_method, data))


class Collection(EditableCollection):
    def create(self, data: Data) -> EditableResource:
        return self._wrap(self._action(self._path, "POST", data))


class Library(Listing):
    def _wrap(self, data: Data) -> EditableResource:
        id = identifier(data["uuid"] if data.get("uuid") is not None else data["id"])
        return EditableResource(self._transport, f"{self._path}/{id}", data)

    def list(self, **options: Any) -> ApiResponse:
        response = self._list(self._path, options)
        return {**response, "data": [self._wrap(item.to_dict()) for item in response["data"]]}

    def create(self, data: Data) -> EditableResource:
        return self._wrap(self._action(self._path, "POST", data))

    def update(self, id: Identifier, data: Data) -> EditableResource:
        return self._wrap(self._action(f"{self._path}/{identifier(id)}", "PUT", data))
