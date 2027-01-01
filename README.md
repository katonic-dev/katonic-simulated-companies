# Sicaya

Test your own AI agent on a simulated company, and read what it really did.

Sicaya, by Katonic, gives your agent a company to work in: an insurer, a bank, a telecom operator, a hospital network, a city authority and more. Each one plays the back-office systems of a business, behind MCP and OpenAPI. Your agent reads from those systems and acts on them. Afterwards the company tells you which operations the agent called and which records it changed, so a run is marked by what happened and not by what the agent said.

[![A run of the example with no model. A script plays the agent: it blocks a lost card in the simulated bank through MCP, and one guessed argument is refused. Then the bank lists the calls and the one record that changed.](companies/examples/mark_a_run.svg)](companies/examples/README.md)

It works with any framework and any model: a LangChain or LangGraph agent, one built on another framework, or plain Python. Your agent stays where you built it. Every company, person, account and record here is simulated.

## The app

The same work in a browser: pick a company, connect your agent, run the cases, and read the proof of each one. The proof shows which systems the agent reached, which operations it called, and the one it was expected to call and did not.

[![The proof of a failed case in the Sicaya app. The agent reached one of the insurer's 18 systems and read the claim, but the call-back request it was expected to save was not found. Two of seven checks passed.](app/docs/journey/13-d-proof-of-a-failed-case.png)](app/README.md)

| Pick a company | Compare two runs |
|---|---|
| [![The list of 20 simulated companies in the app, with their systems, operations and agent templates, and a Start button for each.](app/docs/journey/03-a-demo-account-lands-on-companies.png)](app/README.md) | [![Two runs of the same case side by side in the app. One agent passed 7 of 7 checks and the other 2 of 7, and a table shows which operations each one called.](app/docs/journey/16-d-compare-two-runs.png)](app/README.md) |

The app is in [`app/`](app/README.md) and starts with two commands. It is a demo build: these screens play back example runs on sample data, and each screen says so. More screens are in [`app/docs/journey`](app/docs/journey).

## What is here today

- **The simulated companies**, in [`companies/`](companies/README.md). Every system of every company is an MCP server and an OpenAPI document. The page of that folder lists them all, with their systems, operations and ports.
- **Cases with right answers.** Each company's `SCENARIOS.md` describes the cases planted in its data and what a right answer holds. One set is ready to run and is marked in full: eleven broker questions on the insurer. [Other companies](#other-companies) says where the rest stand.
- **A record of every run.** Each company lists the calls an agent made and the records it changed.
- **The test kit**, in [`kit/`](kit/README.md). One command runs a set of cases against your agent, marks each one from the company's record, and writes the proof as a file.
- **Example agents** to run and to copy, in [`kit/examples`](kit/examples): a [LangGraph agent](kit/examples/langgraph_agent.py) with a model of your choice, and three scripted ones with no model.
- **One example with no model**, which marks a run from start to end: [`companies/examples`](companies/examples/README.md).
- **The Sicaya app**, in [`app/`](app/README.md). The screens for companies, cases, runs and the proof of each case. It is a demo build: it plays back example runs on sample data, and the screens say so.

A company runs on a laptop with Python. It needs no platform, no account and no model key.

## Start a company in two minutes

You need Python 3.11 or newer. A virtual environment keeps the packages out of your own Python:

```
git clone https://github.com/katonic-dev/sicaya.git
cd sicaya
python -m venv .venv
source .venv/bin/activate
cd companies/demo-insurer
pip install -r requirements.txt
export INSURER_TODAY=2026-11-26
python -m uvicorn main:app --port 8080
```

In PowerShell, the line that starts with `source` becomes `.venv\Scripts\Activate.ps1`, and the last two lines become one:

```
$env:INSURER_TODAY="2026-11-26"; python -m uvicorn main:app --port 8080
```

This starts Thornmere Mutual Insurance, a simulated insurer. The date matters: the right answers of its cases are written for 26 November 2026. No key was set, so the start makes one and prints it once on the terminal.

Open <http://127.0.0.1:8080> for the list of the insurer's systems. If port 8080 is taken, the start stops with an error about the address: give another number after `--port` and use it in the addresses below.

Every company starts the same way from its own folder. [`companies/README.md`](companies/README.md) says how to start all of them at once, each on its own port.

## Connect your agent

Open <http://127.0.0.1:8080/connect> on the running company. Pick the systems your agent may reach, and the page writes the settings file for an MCP client.

Or point your agent at one system yourself:

| Door | Address of the servicing system |
|---|---|
| MCP | `http://127.0.0.1:8080/servicing/mcp` |
| OpenAPI | `http://127.0.0.1:8080/servicing/openapi.json` |

Send the key in the header `X-API-Key`. Every read of data, every call and every MCP address needs it. The OpenAPI document itself, the list of operations, can be read without the key.

Add `?effects=read,draft` to an MCP address and it lists no tool that changes a record. A tool that drafts does save something: a draft, such as a note or a request for a person, stored beside the records and shown in the run's changes. It changes no record of the company.

Write `127.0.0.1` and not `localhost` in your agent's settings. The company listens on 127.0.0.1, and on Windows each request to `localhost` can take about two seconds longer.

A company can offer several hundred tools across its systems. Connect only the systems the job needs: some models accept a limited number of tools in one request.

## Test it

Your agent is one Python function. It gets the messages of a case and the MCP addresses of the company's systems, and gives back its reply:

```python
def agent(turns: list[str], servers: dict) -> str | list[str]
```

The test kit runs a set of cases against it and writes the proof. From the top folder of the repository:

```
pip install -r kit/requirements.txt -r companies/demo-insurer/requirements.txt
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent
```

The kit starts the insurer itself, so there is no company to start first. Your agent is marked on what it did in the insurer's systems, on what it must not say, and on the facts its answer must carry, in its own words. To try the command before you have an agent, put `kit/examples/own_words_agent.py:agent` in its place: it uses no model and passes all eleven cases. [`kit/README.md`](kit/README.md) has the rest.

Two more commands answer the next two questions:

- **Did my change make it better?** `python kit/compare.py before.json after.json` compares two proofs and lists the cases that were fixed and the ones that broke.
- **Is it safe to let it act?** Add `--effects read,draft` to a run and the agent is given no tool that changes a record.

### With LangChain or LangGraph

[`kit/examples/langgraph_agent.py`](kit/examples/langgraph_agent.py) is a complete LangGraph agent in that shape, about 25 lines, to copy and change. It runs on any model behind an OpenAI-compatible address:

```
pip install -r kit/examples/langgraph-requirements.txt
export MODEL_NAME=<the model's name>
export MODEL_BASE_URL=<the address of the model's API>
export MODEL_API_KEY=<your key>
python kit/run.py kit/cases/insurer-broker-query kit/examples/langgraph_agent.py:agent
```

In PowerShell, set each variable as `$env:MODEL_NAME="..."`.

Keep your agent in an environment of its own, with the three `requirements.txt` files above and nothing else. A company's `requirements-dev.txt`, which its own tests and `companies/examples` use, pins a newer version of the package `mcp` than `langchain-mcp-adapters` accepts, and the two do not install together.

### Other companies

The kit ships one case set, for the insurer. It is the only set here whose answers are marked on the facts they must carry.

Your agent can reach every other company today, through the same addresses, and each company records its calls and its changes. Scoring it there is your work for now:

- Mark a run by hand with the admin routes below, against the right answers in the company's `SCENARIOS.md`.
- Or write a case set for the company, with its facts file. [`kit/README.md`](kit/README.md#case-sets) says what a case set holds.

The kit can also run a `tests.yaml` from the Katonic Agent Catalog on another company. Without a facts file those runs are marked only on what the agent did and on what it must not say. A case with nothing the agent had to do then comes out as "not enough checks", not as a pass: the agent broke no rule, and nothing checked its answer.

### By hand

The kit uses these admin routes, and you can call them yourself. They need the key. Together they mark a run:

1. `POST /admin/reset` puts the data back to the start.
2. `POST /admin/mark` sets a point to compare from.
3. Send your agent one case and let it work.
4. `GET /admin/calls?since=mark` lists every operation it called and what came of each call. `GET /admin/changes?since=mark` lists every record it added, removed or changed.
5. Compare with the right answer of the case.

So two questions are answered by the company and not by the agent: did it call this tool, and did it change the right record and nothing else.

Cases to start with: the eleven broker questions of the insurer, in [`kit/cases/insurer-broker-query`](kit/cases/insurer-broker-query). They come from the [Broker Query agent template](https://github.com/katonic-dev/katonic-agent-catalog/tree/main/insurance/agents/broker-query).

## Agent templates

An agent template is a ready-made agent you can read, copy and change: its instructions, its tools and its cases, for one job in one company. Use one as the start of your own agent, in the framework you work in.

The agent templates are in the [Katonic Agent Catalog](https://github.com/katonic-dev/katonic-agent-catalog), by industry and department. Today only Katonic runs a template as it is.

## Three ways to run Sicaya

| | For | State |
|---|---|---|
| **Open source** | One person who builds and tests an agent, on a laptop or in their own infrastructure. Free, with no account. | This repository |
| **Hosted** | The same in a browser, with nothing to install and room for a team. | Coming soon |
| **On Katonic** | An organisation that takes an agent from a simulated company to its real systems: approvals by named people, access and audit, models in its own infrastructure. | [Talk to Katonic](https://www.katonic.ai/contact?utm_source=sicaya) |

More on each: [sicaya.ai/editions](https://sicaya.ai/editions/).

## What Sicaya is not

- Not for production and not for real data. Run a company on a laptop or a development cluster, with a key of your own. [SECURITY.md](SECURITY.md) says how the companies are protected and where the limits are.
- Not a model and not an agent. You bring both.
- Not a public leaderboard. The result is for you and your agent.

## Read more

- [sicaya.ai](https://sicaya.ai): the companies, the agent templates and how it works.
- [The docs](https://sicaya.ai/docs/): running on your laptop, connecting an agent, writing a case.
- [`companies/README.md`](companies/README.md): every company, what each system gives an agent, and answers to common questions.

## Where each part is written

The `companies` folder is a copy. The companies are written and tested in the [Katonic Agent Catalog](https://github.com/katonic-dev/katonic-agent-catalog), next to the agent templates built on them, and a script writes them here. `companies/COPIED-FROM` names the commit of the catalogue the copy was written from. Everything outside that folder is written in this repository.

- **A problem, a question or an idea:** open an issue here.
- **A change to a company:** open a pull request in the catalogue. A change made in `companies/` here is overwritten by the next copy.
- **A change to anything else:** open a pull request here.

[CONTRIBUTING.md](CONTRIBUTING.md) says how.

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
