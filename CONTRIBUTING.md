# Contributing

This repository has two kinds of files.

The simulated companies, in the `companies` folder, are written in the [Katonic Agent Catalog](https://github.com/katonic-dev/katonic-agent-catalog), in its `demo-*` folders. The `companies` folder here is a copy of those folders, written again from the catalogue when they change.

Everything outside the `companies` folder is written in this repository.

## A problem, a question or an idea

Open an issue in this repository. Say which company and which system, what you called, what came back and what you expected. A call that can be repeated helps most: the route, the arguments and the company's date setting.

For a security problem, do not open an issue. See [SECURITY.md](SECURITY.md).

## A change to a company

Open a pull request in the catalogue, not here. A change made in `companies/` here is overwritten by the next copy.

1. Fork and clone https://github.com/katonic-dev/katonic-agent-catalog.
2. Work in the company's folder, for example `demo-bank/`. The folders and the files have the same names there as in `companies/` here.
3. Run that company's tests from its folder: `pip install -r requirements-dev.txt`, then `pytest`. In the catalogue this also runs the tests that check the agent packs against the company.
4. Open the pull request. The catalogue runs the tests of each company a pull request touches, on Python 3.11 and 3.12.

## A change to anything else

Open a pull request in this repository. Say what the change is for and how you checked it.

## What a change to a company should keep

- Simulated data. No real person, company, account, product or code set.
- Every operation says what it does to the data (`x-effect` is `read`, `draft` or `change`) and has a description written for a language model.
- A change to the data or to an operation comes with its test, and with its line in the company's `README.md` or `SCENARIOS.md` where the page describes it.
- Where a page says a script in `tools/` writes it, change what the script reads and run the script. Do not edit the page by hand.
- Plain words. The pages are read by people who are new to the company's trade.

## Licence

This repository is under Apache-2.0. Section 5 of the licence covers contributions.
