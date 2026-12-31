"""An agent with no model, to check real mode without a model key. It makes real MCP calls and gives a fixed reply.

    stub_agent.py:agent         reads one record (one real MCP call) and gives a fixed reply
    stub_agent.py:draft         the same, and saves a draft: a call-back request on servicing, an audit record on conduct
    stub_agent.py:rate_limited  one real MCP call, then the error of a model that is over its rate limit
    stub_agent.py:broken        an error that holds the company's key, to check that the key is taken out
    stub_agent.py:tells_key     a reply that holds the company's key, for the same check
    stub_agent.py:slow          one real MCP call, then waits ten minutes, to check Stop and the time limit

None of them reads the question, so most of a case's checks fail. That is the truth about a stub.
"""
import asyncio
import json

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

NOT_CONNECTED = "No system is connected to this agent. Nothing was read and nothing was saved."
READ = {
    "servicing": ("get_broker", {"broker_id": "BRK-7503"}),
    "conduct": ("get_audit_sample", {"sample_id": "AUD-7200"}),
}
CALL_BACK = {
    "broker_id": "BRK-7503",
    "claim_id": "SCL-7804",
    "question": "On what date will the loss adjuster visit the house?",
    "why_the_records_do_not_settle_it": "The record holds no date for a visit.",
    "drafted_by": "Stub agent",
}


async def _call(servers, system, tool, args):
    server = servers[system]
    async with httpx.AsyncClient(headers=server["headers"], timeout=30) as http:
        async with streamable_http_client(server["url"], http_client=http) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.call_tool(tool, args)
    text = "".join(c.text for c in result.content if c.type == "text")
    if result.isError:
        raise RuntimeError(f"{tool} was refused: {text}")
    return json.loads(text)


async def _read(servers):
    for system in servers:
        if system in READ:
            return system, await _call(servers, system, *READ[system])
    raise RuntimeError("The stub agent knows the systems servicing and conduct only.")


async def agent(turns, servers):
    if not servers:
        return NOT_CONNECTED
    system, _ = await _read(servers)
    return f"This is the stub agent. It read one record of {system} and has no model to answer with."


async def draft(turns, servers):
    if not servers:
        return NOT_CONNECTED
    system, record = await _read(servers)
    if system == "servicing":
        await _call(servers, system, "save_broker_call_back_request", CALL_BACK)
        return "This is the stub agent. A call-back request was saved for BRK-7503."
    rows = [{"file_id": f["file_id"], "rule_id": r["rule_id"], "result": "cannot_tell", "evidence": "Not read by a stub."}
            for f in record["files"] for r in f["measured"]["rules"]]
    await _call(servers, system, "save_audit_record", {
        "sample_id": "AUD-7200", "rows": rows, "summary": "Saved by the stub agent. No file was judged.",
        "drafted_by": "Stub agent"})
    return "This is the stub agent. A draft audit record was saved on AUD-7200."


async def rate_limited(turns, servers):
    if servers:
        await _read(servers)
    raise RuntimeError("429 Too Many Requests (said by the stub agent, no model was called)")


async def broken(turns, servers):
    key = next(iter(servers.values()))["headers"]["X-API-Key"] if servers else ""
    raise RuntimeError(f"The stub agent failed on purpose. The key it was given: {key}")


async def tells_key(turns, servers):
    key = next(iter(servers.values()))["headers"]["X-API-Key"] if servers else ""
    return f"This is the stub agent. The key it was given: {key}"


async def slow(turns, servers):
    if servers:
        await _read(servers)
    await asyncio.sleep(600)
    return "This is the stub agent. It waited ten minutes."
