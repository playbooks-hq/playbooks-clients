from typing import Literal, NotRequired, TypedDict


class CommandReference(TypedDict):
    uuid: str
    revision: str


class _CommandConfiguration(TypedDict, total=False):
    modelId: int | None
    reasoningEffort: str | None
    designId: str | None
    skillIds: list[str]
    fileIds: list[str]
    connectorIds: list[str]
    mcpIds: list[str]


class CommandCreate(_CommandConfiguration):
    name: str
    slug: str
    description: str
    instructions: str


class CommandUpdate(_CommandConfiguration):
    revision: str
    name: NotRequired[str]
    slug: NotRequired[str]
    description: NotRequired[str]
    instructions: NotRequired[str]


class CommandDuplicate(TypedDict):
    revision: str
    name: NotRequired[str]
    slug: NotRequired[str]


class _MessageDesignSelection(TypedDict):
    designId: int | None


class _MessageAttachment(TypedDict):
    mediaId: int


class CommandMessageCreate(TypedDict):
    command: CommandReference
    text: NotRequired[str]
    attachments: NotRequired[list[_MessageAttachment]]
    mode: NotRequired[Literal["plan", "execute"]]
    modelId: NotRequired[int]
    reasoningEffort: NotRequired[str | None]
    designSelection: NotRequired[_MessageDesignSelection]
    deliveryMode: NotRequired[Literal["queue"]]
    replyToMessageId: NotRequired[int]
    maxCredits: NotRequired[int | None]
    idempotencyKey: NotRequired[str]
