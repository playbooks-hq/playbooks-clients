from base64 import b64encode
from collections.abc import Callable, Iterator, Sequence
from contextlib import AbstractContextManager
from typing import Any, Literal, cast

from playbooks_sdk.resource import ApiResponse, Data, Identifier, identifier
from playbooks_sdk.sync.core import Endpoint
from playbooks_sdk.sync.operators import Runs
from playbooks_sdk.sync.workers import Workers


class ManagedAgentConversations(Endpoint):
    def list(self, **options: Any) -> ApiResponse:
        return self._list(self._path, options)

    def get(self, id: Identifier) -> Any:
        return self._get(f"{self._path}/{identifier(id)}")

    def create(self, *, idempotency_key: str, title: str = "New conversation") -> Any:
        return self._submit(self._path, {"title": title}, idempotency_key)

    def messages(self, id: Identifier, **options: Any) -> ApiResponse:
        return self._list(f"{self._path}/{identifier(id)}/messages", options)

    def send(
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
        return self._submit(f"{self._path}/{identifier(id)}/messages", data, idempotency_key)

    @property
    def stream(self) -> Callable[..., AbstractContextManager[Iterator[Data]]]:
        return Runs(self._transport, self._path).stream

    def execution(self, execution_id: Identifier) -> Any:
        agent_path = self._path.removesuffix("/conversations")
        return self._get(f"{agent_path}/executions/{identifier(execution_id)}")

    def control(self, id: Identifier, execution_id: Identifier) -> Any:
        return self._get(self._execution_path(id, execution_id) + "/control")

    def retry(self, id: Identifier, execution_id: Identifier) -> Any:
        return self._action(self._execution_path(id, execution_id) + "/retry", "POST")

    def continue_queue(self, id: Identifier, execution_id: Identifier, hold_id: str) -> Any:
        return self._action(
            self._execution_path(id, execution_id) + "/continue", "POST", {"holdId": hold_id}
        )

    def continue_funding(
        self, id: Identifier, execution_id: Identifier, dispatch_generation: int
    ) -> Any:
        return self._action(
            self._execution_path(id, execution_id) + "/continue",
            "POST",
            {"dispatchGeneration": dispatch_generation},
        )

    def upload_attachment(
        self, id: Identifier, *, name: str, mime_type: str, data: bytes, idempotency_key: str
    ) -> Any:
        path = f"{self._path}/{identifier(id)}/attachments/uploads"
        body = {
            "name": name,
            "mimeType": mime_type,
            "contentBase64": b64encode(data).decode("ascii"),
        }
        return self._submit(path, body, idempotency_key)

    def attachment(
        self,
        id: Identifier,
        attachment_id: Identifier,
        action: Literal["download", "preview"] = "download",
    ) -> bytes:
        path = f"{self._path}/{identifier(id)}/attachments/{identifier(attachment_id)}/{action}"
        return cast(bytes, self._transport.request(path, binary=True))

    def _execution_path(self, id: Identifier, execution_id: Identifier) -> str:
        return f"{self._path}/{identifier(id)}/executions/{identifier(execution_id)}"

    def cancel(self, id: Identifier, execution_id: Identifier) -> Any:
        path = self._execution_path(id, execution_id) + "/cancel"
        return self._action(path, "POST")

    def _submit(self, path: str, data: Data, key: str) -> Any:
        response = self._transport.request(
            path, "POST", data, extra_headers={"Idempotency-Key": key}
        )
        return response["data"]


class ManagedAgentBuilderConversations(ManagedAgentConversations):
    def workers(self, id: Identifier) -> Workers:
        return Workers(self._transport, f"{self._path}/{identifier(id)}/workers")
