# Sicaya

Test your own AI agent on a simulated company, and read what it really did.

Sicaya, by Katonic, gives your agent a company to work in: an insurer, a bank, a telecom operator, a hospital network, a city authority and more. Each one plays the back-office systems of a business, behind MCP and OpenAPI. Your agent reads from those systems and acts on them. Afterwards the company tells you which operations the agent called and which records it changed, so a run is marked by what happened and not by what the agent said.

[![A run of the example with no model. A script plays the agent: it blocks a lost card in the simulated bank through MCP, and one guessed argument is refused. Then the bank lists the calls and the one record that changed.](companies/examples/mark_a_run.svg)](companies/examples/README.md)

It works with any framework and any model. Your agent stays where you built it. Every company, person, account and record here is simulated.

## What is here today

- **The simulated companies**, in [`companies/`](companies/README.md). Every system of every company is an MCP server and an OpenAPI document. The page of that folder lists them all, with their systems, operations and ports.
- **Cases with right answers.** Each company's `SCENARIOS.md` describes the cases planted in its data and what a right answer holds.
- **A record of every run.** Each company lists the calls an agent made and the records it changed.
- **The test kit**, in [`kit/`](kit/README.md). One command runs a set of cases against your agent, marks each one from the company's record, and writes the proof as a file.
- **One example with no model**, which marks a run from start to end: [`companies/examples`](companies/examples/README.md).
- **The Sicaya app**, in [`app/`](app/README.md). The screens for companies, cases, runs and the proof of each case. It is a demo build: it plays back example runs on sample data, and the screens say so.

A company runs on a laptop with Python. It needs no platform, no account and no model key.

## What is coming to this repository

This is built and not yet published here:

- **Example agents** to run and to copy.

## Start a company in two minutes

```
git clone https://github.com/katonic-dev/sicaya.git
cd sicaya/companies/demo-insurer
pip install -r requirements.txt
export INSURER_TODAY=2026-11-26
python -m uvicorn main:app --port 8080
```

In PowerShell, the last two lines become one:

```
$env:INSURER_TODAY="2026-11-26"; python -m uvicorn main:app --port 8080
```

This starts Thornmere Mutual Insurance, a simulated insurer. The date matters: the right answers of its cases are written for 26 November 2026. No key was set, so the start makes one and prints it once on the terminal.

Open <http://localhost:8080> for the list of the insurer's systems. Every company starts the same way from its own folder, on Python 3.11 or newer. [`companies/README.md`](companies/README.md) says how to start all of them at once.

## Connect your agent

Open <http://localhost:8080/connect> on the running company. Pick the systems your agent may reach, and the page writes the settings file for an MCP client.

Or point your agent at one system yourself:

| Door | Address of the servicing system |
|---|---|
| MCP | `http://localhost:8080/servicing/mcp` |
| OpenAPI | `http://localhost:8080/servicing/openapi.json` |

Send the key in the header `X-API-Key`. Add `?effects=read,draft` to an MCP address and it lists no tool that changes a record.

## Test it

Your agent is one Python function. The test kit runs a set of cases against it and writes the proof:

```
pip install -r kit/requirements.txt -r companies/demo-insurer/requirements.txt
python kit/run.py kit/cases/insurer-broker-query my_agent.py:agent
```

The kit starts the insurer itself, so there is no company to start first. Your agent is marked on what it did in the insurer's systems, on what it must not say, and on the facts its answer must carry, in its own words. To try the command before you have an agent, put `kit/examples/own_words_agent.py:agent` in its place: it uses no model and passes all eleven cases. [`kit/README.md`](kit/README.md) has the rest.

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
