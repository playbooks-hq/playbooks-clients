from base64 import b64encode
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import AbstractAsyncContextManager
from typing import Any, Literal, cast

from playbooks_sdk.asynchronous.core import Endpoint
from playbooks_sdk.asynchronous.operators import Runs
from playbooks_sdk.asynchronous.workers import Workers
from playbooks_sdk.resource import ApiResponse, Data, Identifier, identifier


class ManagedAgentConversations(Endpoint):
    async def list(self, **options: Any) -> ApiResponse:
        return await self._list(self._path, options)

    async def get(self, id: Identifier) -> Any:
        return await self._get(f"{self._path}/{identifier(id)}")

    async def create(self, *, idempotency_key: str, title: str = "New conversation") -> Any:
        return await self._submit(self._path, {"title": title}, idempotency_key)

    async def messages(self, id: Identifier, **options: Any) -> ApiResponse:
        return await self._list(f"{self._path}/{identifier(id)}/messages", options)

    async def send(
        self,
        id: Identifier,
        text: str,
        *,
        idempotency_key: str,
        operation_grant: Data | None = None,
        attachments: Sequence[Data] | None = None,
    ) -> Any:
        data: Data = {"text": text}
        if operation_grant is not None:
            data["operationGrant"] = operation_grant
        if attachments is not None:
            data["attachments"] = list(attachments)
        return await self._submit(f"{self._path}/{identifier(id)}/messages", data, idempotency_key)

    @property
    def stream(self) -> Callable[..., AbstractAsyncContextManager[AsyncIterator[Data]]]:
        return Runs(self._transport, self._path).stream

    async def execution(self, execution_id: Identifier) -> Any:
        agent_path = self._path.removesuffix("/conversations")
        return await self._get(f"{agent_path}/executions/{identifier(execution_id)}")

    async def control(self, id: Identifier, execution_id: Identifier) -> Any:
        return await self._get(self._execution_path(id, execution_id) + "/control")

    async def retry(self, id: Identifier, execution_id: Identifier) -> Any:
        return await self._action(self._execution_path(id, execution_id) + "/retry", "POST")

    async def continue_queue(self, id: Identifier, execution_id: Identifier, hold_id: str) -> Any:
        return await self._action(
            self._execution_path(id, execution_id) + "/continue", "POST", {"holdId": hold_id}
        )

    async def continue_funding(
        self, id: Identifier, execution_id: Identifier, dispatch_generation: int
    ) -> Any:
        return await self._action(
            self._execution_path(id, execution_id) + "/continue",
            "POST",
            {"dispatchGeneration": dispatch_generation},
        )

    async def upload_attachment(
        self, id: Identifier, *, name: str, mime_type: str, data: bytes, idempotency_key: str
    ) -> Any:
        path = f"{self._path}/{identifier(id)}/attachments/uploads"
        body = {
            "name": name,
            "mimeType": mime_type,
            "contentBase64": b64encode(data).decode("ascii"),
        }
        return await self._submit(path, body, idempotency_key)

    async def attachment(
        self,
        id: Identifier,
        attachment_id: Identifier,
        action: Literal["download", "preview"] = "download",
    ) -> bytes:
        path = f"{self._path}/{identifier(id)}/attachments/{identifier(attachment_id)}/{action}"
        return cast(bytes, await self._transport.request(path, binary=True))

    def _execution_path(self, id: Identifier, execution_id: Identifier) -> str:
        return f"{self._path}/{identifier(id)}/executions/{identifier(execution_id)}"

    async def cancel(self, id: Identifier, execution_id: Identifier) -> Any:
        path = self._execution_path(id, execution_id) + "/cancel"
        return await self._action(path, "POST")

    async def _submit(self, path: str, data: Data, key: str) -> Any:
        response = await self._transport.request(
            path, "POST", data, extra_headers={"Idempotency-Key": key}
        )
        return response["data"]


class ManagedAgentBuilderConversations(ManagedAgentConversations):
    def workers(self, id: Identifier) -> Workers:
        return Workers(self._transport, f"{self._path}/{identifier(id)}/workers")
