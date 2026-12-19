"""Exercise public synchronous and asynchronous Command definition methods."""

import asyncio
import os

from playbooks_sdk import AsyncPlaybooksSDK, PlaybooksError, PlaybooksSDK

options = {
    "api_key": os.environ["PLAYBOOKS_TOKEN"],
    "base_url": os.environ["PLAYBOOKS_API_URL"],
}
workspace = os.environ["COMMAND_WORKSPACE"]
command = os.environ["COMMAND_UUID"]

with PlaybooksSDK(**options) as client:
    commands = client.workspaces.reference(workspace).commands
    exported = commands.export_definition(command)
    assert exported["schemaVersion"] == 1
    assert exported["kind"] == "command"
    payload = {"definition": exported}
    assert not commands.validate(payload)["valid"]
    try:
        commands.import_definition(payload)
    except PlaybooksError as error:
        assert error.status == 409
    else:
        raise AssertionError("Duplicate Command import succeeded")


async def async_checks():
    async with AsyncPlaybooksSDK(**options) as client:
        commands = client.workspaces.reference(workspace).commands
        assert await commands.export_definition(command) == exported
        assert not (await commands.validate(payload))["valid"]
        try:
            await commands.import_definition(payload)
        except PlaybooksError as error:
            assert error.status == 409
        else:
            raise AssertionError("Duplicate Command import succeeded")


asyncio.run(async_checks())
