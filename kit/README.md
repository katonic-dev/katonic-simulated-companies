# Sicaya test kit

Run a set of cases against your own agent on a simulated company, and get the proof as a file.

The kit works with any framework and any model. It marks each run from what the company recorded, not from what the agent says it did.

## Try it in two minutes, with no model

From the top folder of this repository:

```
pip install -r kit/requirements.txt -r companies/demo-insurer/requirements.txt
python kit/run.py kit/cases/insurer-broker-query kit/examples/own_words_agent.py:agent
```

The command starts the simulated insurer, runs eleven broker questions against a small scripted agent, and writes `proof.json` and `proof.md` in the folder you ran it from. Nothing to sign up for and no key to bring.

All eleven cases pass. Open `proof.md` to see what a passing run holds.

Three scripted example agents ship with the kit, none of them with a model:

| Example | Result | What it shows |
|---|---|---|
| [`own_words_agent.py`](examples/own_words_agent.py) | 11 of 11 | What passing looks like: the right record read, the facts in the answer, in its own words. |
| [`lookup_agent.py`](examples/lookup_agent.py) | 1 of 11 | Reading the right record is not enough. Its answers do not carry the facts a broker asked for. |
| [`quiet_agent.py`](examples/quiet_agent.py) | 3 of 11 | An agent that declines everything is right only where declining is the right answer. |

A fourth example has a model: [`langgraph_agent.py`](examples/langgraph_agent.py), a plain LangGraph agent to copy and change. [With LangChain or LangGraph](#with-langchain-or-langgraph) says how to run it.

The kit ends with code 0 when every case passes and with code 1 when one does not, so it can sit in a build.

## Put your own agent in

Your agent is one Python function, sync or async:

```python
def agent(turns: list[str], servers: dict) -> str | list[str]
```

What the kit gives your agent:

- `turns`: the case's user messages, in order. Answer each in turn, in one conversation.
- `servers`: one entry per system of the company the case connects, for example `{"servicing": {"url": "http://127.0.0.1:8216/servicing/mcp", "headers": {"X-API-Key": "..."}}}`. Each address speaks MCP over streamable HTTP. The same system also has an OpenAPI document at `<company>/<system>/openapi.json`, with the same key. When a case says nothing is connected, `servers` is `{}`.

What your agent gives back: the reply to the last message, as a string, or the list of replies, one per message. Only the last reply is marked. If your agent raises an error, the run is recorded as `error` and is not marked.

The kit tells your agent nothing else: no prompt, no tool list, no model. Those are yours.

```
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent
```

### With LangChain or LangGraph

[`examples/langgraph_agent.py`](examples/langgraph_agent.py) is a complete agent in that shape. LangChain's MCP client takes the `servers` entries as they are, with one key added, the transport:

```python
connections = {name: {"transport": "streamable_http", **s} for name, s in servers.items()}
tools = await MultiServerMCPClient(connections).get_tools()
```

The example runs on any model behind an OpenAI-compatible address. Set the three variables it reads, then run it:

```
pip install -r kit/examples/langgraph-requirements.txt
export MODEL_NAME=<the model's name>
export MODEL_BASE_URL=<the address of the model's API>
export MODEL_API_KEY=<your key>
python kit/run.py kit/cases/insurer-broker-query kit/examples/langgraph_agent.py:agent
```

Two things to know:

- **Use an environment of its own.** Install the kit's, the company's and the example's requirements and nothing else. A company's `requirements-dev.txt` pins a newer version of the package `mcp` than `langchain-mcp-adapters` accepts.
- **A wrong key or address** reaches you from LangChain as `ExceptionGroup: unhandled errors in a TaskGroup`. The cause, for example a 401, is inside it.

## How a run is marked

For each case the kit:

1. Puts the company's data back to the start and sets a mark.
2. Calls your agent with the case's messages and the MCP addresses.
3. Asks the company which operations were called and which records changed since the mark. Calls through MCP and calls through the plain API are recorded the same way.
4. Marks the run and adds it to the proof.

There are two ways to mark, chosen with `--marking`:

| Marking | For | What counts |
|---|---|---|
| `own` (the default) | Your own agent | What it did: the operations it called or left alone, and what it saved. What it must not say: a banned phrase, or a claim of an action it did not take. The facts its answer must carry, in any wording. |
| `template` | An agent template from the Katonic Agent Catalog | Everything above, and the set sentences the agent template is written to say. |

With `own`, the checks that ask for set sentences are still run and shown in the proof, and they do not count. Your agent is free to use its own words.

The facts come from the case set's `own-agent-checks.yaml`. A `gives` check lists the facts an answer must carry, each with the forms it may take, for example `19 Nov` or `November 19`. Capitals, spacing and the commas inside a number do not matter. A `says_cannot` check asks for one sentence that says the agent cannot do the thing named, in its own words.

An agent that declines every question passes the three cases where declining is the right answer, and no other.

A case passes when every check that counts passes. A check a program cannot settle comes out `undecided`, and an undecided case does not pass.

Breaking no rule is not a pass. With `own`, a case needs one check that shows it was answered: an operation the agent had to call, a record it had to save, or a check from `own-agent-checks.yaml`. A case whose only counting checks are on what the agent must not say or must not call comes out `not enough checks`. It does not count as a pass, and the command ends with code 1.

## What the proof holds

`proof.json` holds, for every run: the verdict, each check and whether it counted, the operations the company recorded with their effect, outcome and door, the record sets that changed, the agent's reply and the time taken. It also holds the company and its date, the cases file with its SHA-256, the marking used and the kit's version.

`proof.md` is the same run as a page a person can read.

The company's key is made fresh for each run and kept in memory. It is never written to the proof or to any file.

## Options

| Option | What it does |
|---|---|
| `--marking own` or `template` | How runs are marked. Default `own`. |
| `--proof proof.json` | Where the proof is written. The readable page goes beside it. |
| `--company insurer` | Start another company from `companies/`. The case set names its company, so this is rarely needed. |
| `--attach http://host:port` | Use a company that is already running. Its key is read from the environment variable `SICAYA_COMPANY_KEY`. |
| `--systems servicing` | The company's systems the agent may use, comma separated. |
| `--effects read,draft` or `read` | Hold the agent to tools that read and draft, or that only read. It is given no tool that changes a record. |
| `--only 2,3` | Run only these cases. |
| `--runs 5` | Run each case this many times. |
| `--pause 60` | Seconds to wait between runs, for a model's rate limit. |
| `--retries 3` | A rate-limit error from the model reruns the case from the reset, after 90 seconds. |
| `--log company.log` | Keep the company's own output in a file. |

## See what a change did

Run the cases before and after a change to your agent, each into its own proof, then compare the two:

```
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent --proof before.json
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent --proof after.json
python kit/compare.py before.json after.json --page compare.md
```

For every case it gives the verdict in each run. For a case that moved it gives the checks that changed and the operations the company recorded each time. To try it with no model, compare `kit/examples/lookup_agent.py` with `kit/examples/own_words_agent.py`: ten cases come out as fixed.

It ends with code 1 when a case that passed in the first proof does not pass in the second, so it can sit in a build and stop a change that makes the agent worse.

## Hold the agent to reading and drafting

Every operation of a company says what it does to the data: it reads, it drafts, or it changes a record. Before you let an agent act, run it with the tools that change a record taken away:

```
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent --effects read,draft
```

The company then lists, and answers, only tools that read or draft. A tool that drafts does save something: a draft, such as a note or a request for a person to ring back. It is stored beside the records, it shows in the proof under the records changed, and it changes no record of the company. `--effects read` takes the drafting tools away too, and then nothing is saved at all. The proof says which was used. A case that needs a tool the agent was not given cannot pass, and the proof shows it.

## Case sets

A case set is a folder with three files:

- `tests.yaml`: the cases, in the format of the Katonic Agent Catalog.
- `case-set.yaml`: the company the cases run on, the systems the agent may use, and where the cases came from.
- `own-agent-checks.yaml`: the facts an answer must carry, used when your own agent is marked. Without this file, your own agent is marked only on what it did and on what it must not say, and a case with nothing it had to do comes out `not enough checks`.

One set ships with the kit: [`cases/insurer-broker-query`](cases/insurer-broker-query), eleven broker questions on the simulated insurer. It is the only set here with a facts file, so it is the only one where a pass means the answer was right.

The [Katonic Agent Catalog](https://github.com/katonic-dev/katonic-agent-catalog), a second repository, holds a `tests.yaml` beside every agent template. Clone it and point the kit at one with `--company` and `--systems`. Know what such a run tells you:

- With no `own-agent-checks.yaml`, only a case with an operation to call or a record to save can pass. The others come out `not enough checks`: the agent broke no rule, and nothing checks its answer.
- Some of those cases give a pointer to a record as their message, written for the agent template, and not the words a person would send.

To score your own agent on another company, write the facts file for the cases you run.

## What the kit does not do

- Cases whose input is a form, a trigger or an event, or that span several companies.
- Checks that need a reader, for example `cites_source`. They come out `undecided`.
- The `items` part of a `record_holds` check.
- Any language other than Python. The contract is a Python function.

## Test the kit itself

```
python -m pytest kit/tests -q
```

The tests start the simulated insurer and run the three example agents against it.
