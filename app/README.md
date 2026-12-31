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

Open http://localhost:8860 and choose **Use the demo account**.

## What you can see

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

Off by default. With `SICAYA_REAL=thornmere` set, the app starts the insurer from [`companies/demo-insurer`](../companies/demo-insurer/) on this computer and runs your own agent on the Broker Query cases for real. It needs Python 3.11 or newer with the insurer's packages installed, and a model for the agent.

```
npm run dev:real
```

The settings are in `server/real/config.ts`. Real mode has had less testing from this repository than the demo build.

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
