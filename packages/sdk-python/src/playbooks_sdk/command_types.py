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


class CommandDefinitionReference(TypedDict):
    key: str
    name: str


class CommandDefinitionConfiguration(TypedDict, total=False):
    model: CommandDefinitionReference
    reasoningEffort: Literal["none", "minimal", "low", "medium", "high", "xhigh", "max"]
    design: CommandDefinitionReference
    skills: list[CommandDefinitionReference]
    files: list[CommandDefinitionReference]
    connectors: list[CommandDefinitionReference]
    mcps: list[CommandDefinitionReference]


class CommandDefinition(TypedDict):
    schemaVersion: Literal[1]
    kind: Literal["command"]
    name: str
    slug: str
    description: str
    instructions: str
    configuration: NotRequired[CommandDefinitionConfiguration]


class CommandDefinitionInput(TypedDict):
    definition: CommandDefinition
    bindings: NotRequired[dict[str, str | int]]


class CommandDefinitionIssue(TypedDict):
    path: str
    message: str


class CommandDefinitionRequirement(CommandDefinitionReference):
    type: Literal["model", "design", "skill", "file", "connector", "mcp"]


class CommandDefinitionValidation(TypedDict):
    valid: bool
    issues: list[CommandDefinitionIssue]
    requirements: list[CommandDefinitionRequirement]
