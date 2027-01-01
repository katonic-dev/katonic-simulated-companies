# The Sicaya app

The screens of Sicaya: the simulated companies, their cases, a run and its proof, and the agent templates (ready-made agents you can read, copy and change).

**This is a demo build.** It is a front end on a dummy back end. No agent and no company runs in it: the back end holds sample data and plays back example runs, and the screens say which results are examples. To test your own agent for real today, use the [test kit](../kit/) on a company in [`companies/`](../companies/).

## Run it

You need Node.js 24 or newer.

```
cd app
npm install
npm run dev -- --port 8860 --strictPort
```

Open http://localhost:8860. There is no sign-in: on the computer the app runs on, you land on Companies as the demo user.

**Signing in.** No password ships with the app.

- **On your own computer** nothing is asked. If you sign out, the page offers **Use the demo account**, and one click signs you in again.
- **From another computer** there is no way in, and the demo account is closed. To open the app to others, start it with a password of your own in `SICAYA_PASSWORD`. The sign-in page then shows a form, for the email `demo.user@example.com` and that password, and nobody is signed in without it.

This is for trying the app out. It is not how a shared copy should be protected: see [SECURITY.md](../SECURITY.md).

## What you can see

[![The proof of a failed case: the systems the agent reached, the operation it called, and the one it was expected to call and did not.](docs/journey/13-d-proof-of-a-failed-case.png)](docs/journey)

The 38 screens of one walk through the app are in [`docs/journey`](docs/journey).

- **Companies.** The list of simulated companies, each with its systems, its operations, and the page that connects an agent through MCP or OpenAPI.
- **Cases, runs and proof.** A set of cases, a run of them, and the proof of one case: what was asked, what the agent called, what changed in the company, and each check.
- **Agent templates.** The templates by pack, each with its instructions and tests.
- **A company of your own.** The steps that reshape a company.
- **Named systems.** A proposal: which product a system could also answer as. No named door is built.

The numbers on the screens come from the sample data of this build, which can be behind the repository.

## Test it

The tests use Playwright on Microsoft Edge. They start and stop the app themselves.

```
npm run typecheck
npm run test:e2e
```

## Real mode

Off by default. In real mode the app starts the insurer from [`companies/demo-insurer`](../companies/demo-insurer/) on this computer and runs an agent on the Broker Query cases for real. It needs Python 3.11 or newer, and a model for the agent.

**1. Give the app a Python of its own.** From this folder, once:

```
python -m venv real/.venv
real/.venv/bin/python -m pip install -r real/requirements.txt -r ../companies/demo-insurer/requirements.txt
```

On Windows the second line starts with `real\.venv\Scripts\python.exe`. This one Python runs the insurer and the agent.

**2. Name your model.** The agent runs on any model behind an OpenAI-compatible address. Set three variables in the terminal you start the app from:

| Variable | What it holds |
|---|---|
| `MODEL_NAME` | The model's name. |
| `MODEL_BASE_URL` | The address of the model's API. |
| `MODEL_API_KEY` | Your key for it. It is passed to the agent alone, and is never stored, shown or logged. |

Without them the insurer still starts, and a run of the agent is refused with the names that are missing.

**3. Start it.**

```
npm run dev:real
```

Open <http://localhost:8870> (not 8860, which is the demo build). `npm run dev:real -- --port 8872` uses another port. Open Thornmere Mutual Insurance and press Start. The insurer itself listens on 8216.

**The agent it runs** is [`real/agents/ported_agent.py`](real/agents/ported_agent.py), a LangGraph agent with the instructions of the Broker Query agent template. To run your own, name it:

| Variable | What it changes | If left out |
|---|---|---|
| `SICAYA_OWN_AGENT` | Your agent, as `<file.py>:<function>`, in the shape the [test kit](../kit/README.md) uses. | `real/agents/ported_agent.py:agent` |
| `SICAYA_AGENT_PYTHON` | The Python that runs the agent, if its packages are somewhere else. | `real/.venv` |
| `SICAYA_THORNMERE_PYTHON` | The Python that runs the insurer: a whole path, or a command name such as `python`. | `real/.venv` |
| `SICAYA_THORNMERE_PORT` | The port of the insurer. | 8216 |
| `SICAYA_THORNMERE_DIR` | The folder of the insurer. | `../companies/demo-insurer` |

If Start answers "The Python that runs it is not on this computer", step 1 is not done, or one of the two Python variables names a file that is not there.

Real mode has had less testing from this repository than the demo build, and it is tested on Windows only.

## The hosted edition

The hosted edition of Sicaya is coming soon. The sign-in code and the Helm chart for it are in `server/` and `deploy/`.

## What is in this folder

| Folder | What it holds |
|---|---|
| `src/` | The front end (React). |
| `server/` | The dummy back end and its sample data. |
| `shared/` | The types both sides use. |
| `real/` | Real mode: the worker that runs your agent and marks the run. |
| `design/` | The drawn screens and their specifications, which the tests read. |
| `e2e/`, `e2e-real/`, `e2e-hosted/` | The tests. |
| `rig/` | A tester's console for walking the journey by hand. |
| `deploy/` | The Dockerfile's start script and the Helm chart. |

Licensed under Apache-2.0, as the rest of this repository.
