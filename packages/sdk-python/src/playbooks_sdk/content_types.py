from typing import Literal, NotRequired, TypedDict


class ArtifactOrigin(TypedDict):
    conversationId: int
    chatId: NotRequired[int]
    projectId: NotRequired[int]


class ArtifactSourceReceipt(TypedDict):
    sourceType: Literal["workspace", "project"]
    sourceId: str
    sourceRevisionId: str


class _ArtifactSourceLocation(TypedDict):
    id: str
    revisionId: str
    entrypoint: str


class ArtifactEditingSource(_ArtifactSourceLocation):
    type: Literal["chat-tree", "project-branch", "submitted-content"]


class ArtifactPreparationSource(_ArtifactSourceLocation):
    type: Literal["chat-tree", "project-branch"]


class _ArtifactRequest(TypedDict):
    origin: ArtifactOrigin
    requestId: str
    name: str
    type: NotRequired[str]


class ArtifactRegisterInput(_ArtifactRequest):
    sourceReceipt: NotRequired[ArtifactSourceReceipt]
    editingSource: NotRequired[ArtifactEditingSource | None]


class ArtifactPrepareInput(_ArtifactRequest):
    artifactId: NotRequired[str]
    editingSource: ArtifactPreparationSource
    paths: list[str]
    routingMode: NotRequired[Literal["files", "spa"]]


class _TypedArtifactOrigin(TypedDict):
    conversationId: str
    chatId: NotRequired[str]
    projectId: NotRequired[str]


class _TypedArtifactSource(TypedDict):
    artifactKind: Literal[
        "briefing",
        "docs",
        "sheets",
        "slides",
        "design",
        "whiteboard",
        "calendar",
        "reminders",
        "tasks",
        "custom",
        "data",
    ]
    schemaVersion: Literal[1]
    source: dict[str, object]


class TypedArtifactPrepareInput(TypedDict):
    requestId: str
    name: str
    origin: _TypedArtifactOrigin
    typedSource: _TypedArtifactSource


class EditableArtifactSource(TypedDict):
    artifactKind: Literal["docs", "sheets", "custom"]
    schemaVersion: Literal[1]
    source: dict[str, object]


class ArtifactRevision(TypedDict):
    requestId: str
    expectedVersionId: str
    expectedSourceRevision: str
    expectedAudienceRevision: str
    typedSource: EditableArtifactSource


class ArtifactExportOptions(TypedDict, total=False):
    format: str
    sheetId: str
    editionId: str
    pageId: str
    frameId: str


class ArtifactUpdateInput(TypedDict, total=False):
    name: str
    description: str
    activityConversationId: str
