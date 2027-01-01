from typing import Any, Literal

from playbooks_sdk.asynchronous.core import Endpoint, Listing
from playbooks_sdk.plugins import (
    CollaborativeProvider,
    PluginPackageAction,
    PluginPackageEntry,
    PluginPackageInvocation,
    PluginPackageReceiptHistoryEntry,
    PluginProposal,
    PluginProposalPreview,
    PluginProposalValidation,
    PluginSubmission,
    collaborative_account,
    validation_report,
    validation_request,
)
from playbooks_sdk.resource import ApiResponse, Data, identifier


class SharedPlugin(Endpoint):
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


class WorkspaceConnections(Listing):
    async def list(
        self,
        *,
        purpose: Literal["integration", "service_provider", "all"] | None = None,
        service_target: str | None = None,
        **options: Any,
    ) -> ApiResponse:
        if purpose is not None:
            options["purpose"] = purpose
        if service_target is not None:
            options["service_target"] = service_target
        return await self._list(self._path, options)

    def shared(self, provider: CollaborativeProvider, workspace_connection_id: int) -> SharedPlugin:
        return SharedPlugin(
            self._transport, collaborative_account(provider, workspace_connection_id)
        )


class PluginPackages(Endpoint):
    """Review a package, pin its digest and inspect receipts before retrying writes."""

    async def sources(self, key: str | None = None) -> list[Data]:
        result: list[Data] = (
            await self._transport.request(f"{self._path}/sources", params={"key": key})
        )["data"]
        return result

    async def preview(
        self, proposal: PluginProposal, sample: Data | None = None
    ) -> PluginProposalPreview:
        body: Data = dict(proposal) if sample is None else {"proposal": proposal, "sample": sample}
        result: PluginProposalPreview = await self._action(f"{self._path}/preview", "POST", body)
        return result

    async def validate(
        self, proposal: PluginProposal, samples: list[Data] | None = None
    ) -> PluginProposalValidation:
        """Check a draft and up to six inert samples without submitting or executing it."""
        body = validation_request(proposal, samples)
        response = await self._transport.request(f"{self._path}/preview", "POST", body)
        return validation_report(response["data"], len(samples or []))

    async def submit(self, data: PluginSubmission) -> Data:
        result: Data = await self._action(f"{self._path}/submit", "POST", dict(data))
        return result

    async def manage(self, data: PluginPackageAction) -> Data:
        result: Data = await self._action(f"{self._path}/manage", "POST", dict(data))
        return result

    async def execute(self, data: PluginPackageInvocation) -> Data:
        """Omit confirmation for a preview. Supply it only after reviewing the exact request."""
        result: Data = await self._action(f"{self._path}/execute", "POST", dict(data))
        return result

    async def receipts(self, key: str | None = None) -> list[PluginPackageReceiptHistoryEntry]:
        result: list[PluginPackageReceiptHistoryEntry] = (
            await self._transport.request(f"{self._path}/receipts", params={"key": key})
        )["data"]
        return result

    async def list(self) -> list[PluginPackageEntry]:
        result: list[PluginPackageEntry] = (await self._transport.request(self._path))["data"]
        return result
