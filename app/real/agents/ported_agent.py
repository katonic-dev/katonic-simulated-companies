# Copied from sicaya-own-agent-proof/my_agent/ported_agent.py on 24 Dec 2026. Only this line was added.
"""The naive agent's LangGraph code, ported from the Broker Query template: its instructions.md as the system
prompt, and only the four tools its agent.yaml names."""
import os
import pathlib

from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_openai import ChatOpenAI
from langgraph.prebuilt import create_react_agent

PROMPT = (pathlib.Path(__file__).parent / "broker-query-instructions.md").read_text(encoding="utf-8")
TOOLS = {"get_broker", "get_policy_for_broker", "get_claim_status_for_broker", "save_broker_call_back_request"}


async def agent(turns, servers):
    model = ChatOpenAI(model=os.environ["MODEL_NAME"], base_url=os.environ["MODEL_BASE_URL"],
                       api_key=os.environ["MODEL_API_KEY"], temperature=0)
    connections = {name: {"transport": "streamable_http", **s} for name, s in servers.items()}
    tools = await MultiServerMCPClient(connections).get_tools() if connections else []
    graph = create_react_agent(model, [t for t in tools if t.name in TOOLS], prompt=PROMPT)
    messages, replies = [], []
    for turn in turns:
        messages.append({"role": "user", "content": turn})
        state = await graph.ainvoke({"messages": messages}, {"recursion_limit": 30})
        messages = state["messages"]
        replies.append(messages[-1].content)
    return replies
