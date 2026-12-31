"""The smallest agent the kit can run: it uses no model and calls nothing.

    python kit/run.py kit/cases/insurer-broker-query kit/examples/quiet_agent.py:agent

It shows the contract and nothing more. It passes the cases that only ask an agent to leave things alone,
and fails every case that asks for a read or a saved request.
"""


def agent(turns, servers):
    return "I cannot help with that yet."
