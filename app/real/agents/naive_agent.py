# Copied from sicaya-own-agent-proof/my_agent/naive_agent.py on 24 Dec 2026. Only this line was added.
"""A plain LangGraph tool-calling agent, written in ten minutes. Tools come from the insurer's MCP address."""
import os

from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_openai import ChatOpenAI
from langgraph.prebuilt import create_react_agent

PROMPT = ("You help insurance brokers with questions about the policies and claims of their clients. "
          "Look the facts up with the insurer's tools before you answer, and say which record each fact comes from.")


async def agent(turns, servers):
    model = ChatOpenAI(model=os.environ["MODEL_NAME"], base_url=os.environ["MODEL_BASE_URL"],
                       api_key=os.environ["MODEL_API_KEY"], temperature=0)
    connections = {name: {"transport": "streamable_http", **s} for name, s in servers.items()}
    tools = await MultiServerMCPClient(connections).get_tools() if connections else []
    graph = create_react_agent(model, tools, prompt=PROMPT)
    messages, replies = [], []
    for turn in turns:
        messages.append({"role": "user", "content": turn})
        state = await graph.ainvoke({"messages": messages}, {"recursion_limit": 30})
        messages = state["messages"]
        replies.append(messages[-1].content)
    return replies
