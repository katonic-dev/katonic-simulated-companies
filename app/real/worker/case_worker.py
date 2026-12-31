"""Runs one case of a cases file (tests.yaml) against one agent on a running company, and judges it.

    case_worker.py --tests <tests.yaml> --test <n> --agent <file.py>:<function> --company <address> --systems <a,b>
    case_worker.py --tests <tests.yaml> --list

The company's key comes from the environment variable SICAYA_COMPANY_KEY. The caller resets and marks the company
first. The agent is one function, sync or async, as in the test kit:   agent(turns, servers) -> str | list[str]

Standard output holds one JSON line and nothing else (what the agent prints goes to standard error):

    verdict     pass, fail, undecided or error (an agent, model or company failure is said plainly, never judged)
    checks      every check of the test in its order: {check, result, why, spec}. Empty after an error.
    calls       the company's calls since the mark, read BEFORE the judge reads any record. null when they could not
                be read.
    reply       the reply that was judged (the last one)
    seconds     how long the agent took
    error       the reason, or null
    rate_limit  true when the error reads like a rate limit

With --end-with-app the worker ends itself, with no line, when its standard input closes: the app holds it open, so a
case never outlives the app.

With --list the line is the list of the tests: {n, name, given, turns, expected, checks}.
The exit code is 0 whenever the line was printed. A wrong command line prints no line and ends with code 2.
"""
import argparse
import asyncio
import importlib.util
import inspect
import json
import os
import pathlib
import sys
import time

import requests
import yaml

from app_pipe import end_with_the_app
from judge import judge_test
from record_reader import RecordReader

HIDDEN = "[key removed]"  # the same words as redact() in server/real/config.ts


def load_agent(spec):  # as kit/run.py does
    path, _, name = spec.rpartition(":")
    module_spec = importlib.util.spec_from_file_location(pathlib.Path(path).stem, path)
    if module_spec is None:
        raise ImportError(f"{path} is not a Python file")
    module = importlib.util.module_from_spec(module_spec)
    module_spec.loader.exec_module(module)
    return getattr(module, name)


async def call_agent(agent, turns, servers):  # as kit/run.py does
    out = agent(turns, servers)
    if inspect.isawaitable(out):
        out = await out
    if isinstance(out, (list, tuple)):
        out = out[-1] if out else ""
    return out if isinstance(out, str) else str(out)


def looks_like_rate_limit(text):  # as kit/run.py does
    return any(w in text for w in ("429", "RateLimit", "rate limit", "Too Many Requests"))


def said(ex):
    """What went wrong, in one line. The MCP client wraps errors in groups that say nothing: name what is inside."""
    if isinstance(ex, BaseExceptionGroup):
        return "; ".join(dict.fromkeys(said(e) for e in ex.exceptions))
    try:
        text = str(ex)
    except Exception:  # an error class of the agent whose own text cannot be made
        text = "its text could not be read"
    return f"{type(ex).__name__}: {text}" if text else type(ex).__name__


def hide(value, secrets):
    """The keys taken out of every text of the answer, before a text is cut or leaves this process."""
    if isinstance(value, str):
        for s in secrets:
            value = value.replace(s, HIDDEN)
        return value
    if isinstance(value, list):
        return [hide(v, secrets) for v in value]
    if isinstance(value, dict):
        return {k: hide(v, secrets) for k, v in value.items()}
    return value


def tests_of(path):
    return yaml.safe_load(pathlib.Path(path).read_text(encoding="utf-8"))["tests"]


def turns_of(test):
    return test.get("turns") or [test["input"]]


def listed(tests):
    return [{"n": n, "name": t["name"], "given": t.get("given"), "turns": turns_of(t),
             "expected": t.get("expected") or [], "checks": t.get("checks") or []} for n, t in enumerate(tests, 1)]


def run_case(test, agent_spec, url, systems, key, secrets):
    url = url.rstrip("/")
    out = {"verdict": "error", "checks": [], "calls": None, "reply": "", "seconds": 0, "error": None, "rate_limit": False}

    def failed(ex, before=""):
        if out["error"] is None:
            text = hide(before + said(ex), secrets)
            out["error"], out["rate_limit"] = text[:500], looks_like_rate_limit(text)

    connected = test.get("given") != "nothing_connected"
    servers = {s: {"url": f"{url}/{s}/mcp", "headers": {"X-API-Key": key}} for s in systems} if connected else {}
    started = time.time()
    try:
        agent = load_agent(agent_spec)
        started = time.time()  # the time of the agent, without the time to load it
        out["reply"] = asyncio.run(call_agent(agent, turns_of(test), servers))
    except BaseException as ex:  # a cancelled task, an exit and an interrupt are no Exception, and need their line too
        failed(ex)
    out["seconds"] = round(time.time() - started, 1)

    try:  # before the judge: its own reads are noted by the company as calls
        r = requests.get(f"{url}/admin/calls?since=mark", headers={"X-API-Key": key}, timeout=60)
        r.raise_for_status()
        out["calls"] = r.json()["items"]
    except Exception as ex:
        failed(ex, "The calls could not be read from the company. ")

    if out["error"] is None:
        try:
            called = [c["operation"] for c in out["calls"]]
            out["verdict"], out["checks"] = judge_test(test, out["reply"], called,
                                                       RecordReader(url, key, systems).read_record)
        except Exception as ex:
            failed(ex, "The reply could not be judged. ")
    return hide(out, secrets)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tests", required=True)
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--test", type=int)
    ap.add_argument("--agent")
    ap.add_argument("--company")
    ap.add_argument("--systems", default="")
    ap.add_argument("--end-with-app", action="store_true")
    a = ap.parse_args()
    systems = [s for s in a.systems.split(",") if s]
    if not a.list and not (a.test and a.agent and a.company and systems):
        ap.error("give --list, or all of --test, --agent, --company and --systems")

    if a.end_with_app:
        end_with_the_app()

    # Standard output is kept for the one line: what the agent, or a program it starts, prints goes to standard error.
    line_out = os.dup(1)
    os.dup2(2, 1)

    tests = tests_of(a.tests)
    if a.list:
        answer = listed(tests)
    else:
        if not 1 <= a.test <= len(tests):
            ap.error(f"--test must be from 1 to {len(tests)}")
        key = os.environ.get("SICAYA_COMPANY_KEY", "")
        if not key:
            ap.error("SICAYA_COMPANY_KEY is not set")
        secrets = sorted({s for s in (key, os.environ.get("MODEL_API_KEY", "").strip()) if s}, key=len, reverse=True)
        answer = run_case(tests[a.test - 1], a.agent, a.company, systems, key, secrets)

    # "replace": half an emoji in a reply cannot be written as UTF-8, and must not cost the case its line
    with os.fdopen(line_out, "w", encoding="utf-8", errors="replace", newline="\n") as f:
        f.write(json.dumps(answer, ensure_ascii=False, default=str) + "\n")
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(0)  # a thread the agent left behind must not keep the case open


if __name__ == "__main__":
    main()
