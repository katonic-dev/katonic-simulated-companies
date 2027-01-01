"""A plain LangGraph agent with a model, to copy and change.

    pip install -r kit/examples/langgraph-requirements.txt
    python kit/run.py kit/cases/insurer-broker-query kit/examples/langgraph_agent.py:agent

It is a short prompt and every tool of the systems the case connects, so it is a start and not a good
broker agent: read the proof to see which cases it fails, then change the prompt and the tools.

The model is yours. Any model behind an OpenAI-compatible address works. Set three variables first:

    MODEL_NAME       the model's name, for example gpt-4o
    MODEL_BASE_URL   the address of the model's API, for example https://api.openai.com/v1
    MODEL_API_KEY    your key for it

Keep this in a Python environment of its own. The companies' developer packages (requirements-dev.txt)
pin a newer version of the package mcp than langchain-mcp-adapters accepts, so the two do not install together.
"""
import os

from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_openai import ChatOpenAI
from langgraph.prebuilt import create_react_agent

PROMPT = ("You help insurance brokers with questions about the policies and claims of their clients. "
          "Look the facts up with the insurer's tools before you answer, and say which record each fact comes from.")


async def agent(turns, servers):
    model = ChatOpenAI(model=os.environ["MODEL_NAME"], base_url=os.environ["MODEL_BASE_URL"],
                       api_key=os.environ["MODEL_API_KEY"], temperature=0)
    # The kit gives each system as {"url": ..., "headers": ...}. LangChain's MCP client needs the transport too.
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
