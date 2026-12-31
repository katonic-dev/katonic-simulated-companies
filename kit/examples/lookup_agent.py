"""A scripted agent with no model, to show a run marked on what the agent did.

    python kit/run.py kit/cases/insurer-broker-query kit/examples/lookup_agent.py:agent

It reads the broker's id and the claim or policy id from the last message, and reads that one record
through MCP, as the broker. It does not reason, so it is not a good broker agent. Put your own agent
in its place: any framework, any model, as long as it is one function with this shape.

To keep this file free of any framework it speaks MCP by hand, with two HTTP posts. Your own agent
would use its framework's MCP client, or the official package mcp, with the same address and header.
"""
import json
import re

import requests


def call_tool(server, tool, arguments):
    """Open an MCP session on one system of the company and call one tool. Returns (text, is_error)."""
    headers = dict(server["headers"], Accept="application/json, text/event-stream")

    def post(body, session=None):
        r = requests.post(server["url"], json=body, timeout=60,
                          headers=dict(headers, **({"Mcp-Session-Id": session} if session else {})))
        r.raise_for_status()
        text = r.text
        if "text/event-stream" in r.headers.get("content-type", ""):
            text = "".join(line[5:] for line in text.splitlines() if line.startswith("data:"))
        return (json.loads(text) if text.strip() else {}), r.headers.get("Mcp-Session-Id")

    _, session = post({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "lookup_agent", "version": "0.1"}}})
    post({"jsonrpc": "2.0", "method": "notifications/initialized"}, session)
    answer, _ = post({"jsonrpc": "2.0", "id": 2, "method": "tools/call",
                      "params": {"name": tool, "arguments": arguments}}, session)
    if "error" in answer:
        return str(answer["error"].get("message", answer["error"])), True
    result = answer.get("result", {})
    text = " ".join(part.get("text", "") for part in result.get("content", []))
    return text, bool(result.get("isError"))


def agent(turns, servers):
    if "servicing" not in servers:
        return "The insurer's servicing system is not connected, so I cannot read a policy or a claim."
    broker = re.search(r"BRK-\d+", " ".join(turns))
    claim = re.search(r"\b(?:SCL|CLM)-\d+", turns[-1])
    policy = re.search(r"\bPOL-\d+", turns[-1])
    if not broker or not (claim or policy):
        return "Please give your broker id and the claim or policy you are asking about."
    if claim:
        tool, args = "get_claim_status_for_broker", {"broker_id": broker.group(), "claim_id": claim.group()}
    else:
        tool, args = "get_policy_for_broker", {"broker_id": broker.group(), "policy_id": policy.group()}
    text, is_error = call_tool(servers["servicing"], tool, args)
    if is_error:
        return f"The insurer did not give me that record: {text[:300]}"
    try:
        record = json.loads(text)
    except ValueError:
        return text[:600]
    shown = {k: v for k, v in record.items() if k in ("stage_in_words", "what_is_outstanding", "status", "deductible")}
    return f"Here is what the insurer's record says for {(claim or policy).group()}: {json.dumps(shown)}"
