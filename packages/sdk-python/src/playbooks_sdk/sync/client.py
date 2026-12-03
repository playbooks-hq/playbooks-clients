import re
from dataclasses import replace
from types import TracebackType
from typing import Any, Literal, Self

import httpx

from playbooks_sdk.error import PlaybooksError
from playbooks_sdk.resource import Data, Identifier, identifier, record
from playbooks_sdk.sync.core import ExploreTemplates, Listing, ReadEndpoint
from playbooks_sdk.sync.managed_agents import ManagedAgentConversations
from playbooks_sdk.sync.resource_sharing import ResourceSharing
from playbooks_sdk.sync.workspace import Workspaces
from playbooks_sdk.transport import Config, Transport


class Session(ReadEndpoint):
    def shared_resources(self, **options: Any) -> Any:
        if options.get("type") not in (None, "all", "chats", "projects"):
            raise ValueError("Select all, chats, or projects.")
        page = (self._get("/session/shared-resources", options)).to_dict()
        page["items"] = [item for item in page["items"] if item["type"] in ("chat", "project")]
        return record(page)


class PlaybooksSDK:
    def __init__(
        self, *, api_key: str | None = None, base_url: str = "https://api.playbooks.ai"
    ) -> None:
        config = Config(api_key=api_key, base_url=base_url)
        config.url("/session")
        self._http = httpx.Client(timeout=30, follow_redirects=False)
        self._public_http = httpx.Client(timeout=30, follow_redirects=False)
        self._transport = Transport(self._http, config)
        self._public_transport = Transport(self._public_http, Config(base_url=base_url))

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        self.close()

    def close(self) -> None:
        try:
            self._http.close()
        finally:
            self._public_http.close()

    def managed_agent_runtime(
        self, agent_id: Identifier, *, subject: str
    ) -> ManagedAgentConversations:
        """Use the runtime credential for one authenticated application user."""
        config = self._transport.config
        if (
            not config.api_key
            or not config.api_key.startswith("pb_agt_")
            or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:@-]{0,127}", subject)
        ):
            raise PlaybooksError(422, "Provide a runtime credential and authenticated subject.")
        scoped = type(self._transport)(
            self._transport.client, replace(config, agent_subject=subject)
        )
        return ManagedAgentConversations(scoped, f"/agents/{identifier(agent_id)}/conversations")

    @property
    def session(self) -> Session:
        return Session(self._transport, "/session")

    @property
    def workspaces(self) -> Workspaces:
        return Workspaces(self._transport)

    def resource_sharing(
        self, workspace: Identifier, kind: Literal["chats", "projects"], id: Identifier
    ) -> ResourceSharing:
        return ResourceSharing(self._transport.scoped(identifier(workspace)), kind, id)

    @property
    def templates(self) -> ExploreTemplates:
        return ExploreTemplates(self._public_transport, self._transport, "/explore/templates")

    @property
    def categories(self) -> Listing:
        return Listing(self._public_transport, "/categories")

    @property
    def collections(self) -> Listing:
        return Listing(self._public_transport, "/explore/collections")

    @property
    def creators(self) -> Listing:
        return Listing(self._public_transport, "/workspaces")

    def request(
        self,
        path: str,
        *,
        workspace: str | None = None,
        method: str = "GET",
        data: Data | None = None,
        params: Data | None = None,
        read_only: bool | None = None,
        binary: bool = False,
        raw: bool = False,
    ) -> Any:
        transport = (
            self._transport if workspace is None else self._transport.scoped(identifier(workspace))
        )
        return transport.request(path, method, data, params, read_only, binary, raw)
