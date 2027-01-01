from typing import Any, Literal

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
from playbooks_sdk.sync.core import Endpoint, Listing


class SharedPlugin(Endpoint):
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


class WorkspaceConnections(Listing):
    def list(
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
        return self._list(self._path, options)

    def shared(self, provider: CollaborativeProvider, workspace_connection_id: int) -> SharedPlugin:
        return SharedPlugin(
            self._transport, collaborative_account(provider, workspace_connection_id)
        )


class PluginPackages(Endpoint):
    """Review a package, pin its digest and inspect receipts before retrying writes."""

    def sources(self, key: str | None = None) -> list[Data]:
        result: list[Data] = (
            self._transport.request(f"{self._path}/sources", params={"key": key})
        )["data"]
        return result

    def preview(
        self, proposal: PluginProposal, sample: Data | None = None
    ) -> PluginProposalPreview:
        body: Data = dict(proposal) if sample is None else {"proposal": proposal, "sample": sample}
        result: PluginProposalPreview = self._action(f"{self._path}/preview", "POST", body)
        return result

    def validate(
        self, proposal: PluginProposal, samples: list[Data] | None = None
    ) -> PluginProposalValidation:
        """Check a draft and up to six inert samples without submitting or executing it."""
        body = validation_request(proposal, samples)
        response = self._transport.request(f"{self._path}/preview", "POST", body)
        return validation_report(response["data"], len(samples or []))

    def submit(self, data: PluginSubmission) -> Data:
        result: Data = self._action(f"{self._path}/submit", "POST", dict(data))
        return result

    def manage(self, data: PluginPackageAction) -> Data:
        result: Data = self._action(f"{self._path}/manage", "POST", dict(data))
        return result

    def execute(self, data: PluginPackageInvocation) -> Data:
        """Omit confirmation for a preview. Supply it only after reviewing the exact request."""
        result: Data = self._action(f"{self._path}/execute", "POST", dict(data))
        return result

    def receipts(self, key: str | None = None) -> list[PluginPackageReceiptHistoryEntry]:
        result: list[PluginPackageReceiptHistoryEntry] = (
            self._transport.request(f"{self._path}/receipts", params={"key": key})
        )["data"]
        return result

    def list(self) -> list[PluginPackageEntry]:
        result: list[PluginPackageEntry] = (self._transport.request(self._path))["data"]
        return result
