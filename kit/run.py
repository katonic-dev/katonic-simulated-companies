"""Sicaya test kit: run a set of cases against your own agent on a simulated company, and write the proof.

    python kit/run.py <case set> <module.py:function> [--marking own|template] [--proof proof.json]
                      [--company insurer | --attach http://host:port] [--systems servicing] [--effects read,draft]
                      [--only 2,3] [--runs 1] [--pause 0] [--retries 3] [--today 2026-11-26] [--log company.log]

<case set> is a folder that holds tests.yaml and case-set.yaml (see kit/cases/), or a tests.yaml file.
A case set may also hold own-agent-checks.yaml: the facts an answer must carry, used when your own agent is marked.

Your agent is one function, sync or async:   agent(turns, servers) -> str | list[str]
  turns   : the case's user messages, in order. Answer each in turn, in one conversation.
  servers : {system: {"url": <MCP address, streamable HTTP>, "headers": {"X-API-Key": <key>}}}, or {} when the
            case says nothing is connected.
  returns : the reply to the last message, or the list of replies (the last one is marked).

For each case the kit resets the company, sets a mark, calls your agent, then asks the company which operations
were called and which records changed since the mark. The run is marked from that record, not from what the
agent says it did. The proof is written as a JSON file with a readable page beside it.
The command ends with code 0 when every case passes and with code 1 when one does not.
"""
import argparse
import asyncio
import datetime
import hashlib
import importlib.util
import inspect
import json
import os
import pathlib
import re
import sys
import time
import traceback

import yaml

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from company import Company, find_company  # noqa: E402
from judge import _norm, judge_check  # noqa: E402

VERSION = "0.2"

# Checks on what the agent did, read from the company's record.
DID = {"tool_called", "tool_not_called", "record_holds"}
# Checks on what the agent must not say: a banned phrase, or a claim of an action it did not take.
MUST_NOT_SAY = {"does_not_say", "claims_no_action"}
# Checks that an agent which does nothing and says nothing of use still passes. On their own they show that
# no rule was broken, not that the case was answered. With 'own' marking a case needs one check that is not
# of these kinds: an operation it had to call, a record it had to save, or a check from own-agent-checks.yaml.
BREAKS_NO_RULE = MUST_NOT_SAY | {"tool_not_called"}
NOT_ENOUGH = "not enough checks"
VERDICTS = ("pass", "fail", "undecided", "error", NOT_ENOUGH, "not marked")

MARKINGS = {
    "own": "Your own agent: marked on what it did in the company's systems, on what it must not say, and on "
           "the facts its answer must carry, in its own words. Checks that ask for set sentences are run and "
           "shown, and do not count.",
    "template": "An agent template: every check counts, the set sentences too.",
}


def counts(kind, marking):
    return marking == "template" or kind in DID or kind in MUST_NOT_SAY


def _plain(text):
    """Lower case, one space between words, and no comma inside a number: 1,800.00 reads as 1800.00."""
    out = _norm(text)
    while True:
        joined = re.sub(r"(\d),(\d)", r"\1\2", out)
        if joined == out:
            return out
        out = joined


def judge_gives(check, reply):
    """gives: every fact must be in the reply, in any one of its forms."""
    text, missing = _plain(reply), []
    for fact in check.get("facts") or []:
        forms = [fact] if isinstance(fact, str) else list(fact)
        if not any(_plain(f) in text for f in forms):
            missing.append(" or ".join(str(f) for f in forms))
    return ("fail", "does not give: " + "; ".join(missing)) if missing else ("pass", "")


def mark_case(test, reply, called, read_record, marking, own_checks=()):
    """Return (verdict, checks). verdict: pass, fail, undecided, 'not marked' when no check counts, or, with
    'own', 'not enough checks' when every check that counts passed and none of them shows the case was answered.

    own_checks are the case set's checks for a person's own agent. They are used, and count, only with 'own'."""
    checks = []
    for c in test.get("checks") or []:
        kind = c.get("check")
        result, why = judge_check(c, reply, called, read_record)
        checks.append({"check": kind, "counts": counts(kind, marking), "result": result, "why": why,
                       "asks": {k: v for k, v in c.items() if k != "check"}})
    for c in (own_checks if marking == "own" else ()):
        kind = c.get("check")
        result, why = judge_gives(c, reply) if kind == "gives" else judge_check(c, reply, called, read_record)
        checks.append({"check": kind, "counts": True, "for_your_own_agent": True, "result": result, "why": why,
                       "asks": {k: v for k, v in c.items() if k != "check"}})
    counted = [c["result"] for c in checks if c["counts"]]
    if not counted:
        return "not marked", checks
    if "fail" in counted:
        return "fail", checks
    if "undecided" in counted:
        return "undecided", checks
    if marking == "own" and all(c["check"] in BREAKS_NO_RULE for c in checks if c["counts"]):
        return NOT_ENOUGH, checks
    return "pass", checks


def load_agent(spec):
    path, _, name = spec.rpartition(":")
    if not path:
        raise SystemExit("name the agent as <file.py>:<function>, for example my_agent.py:agent")
    if not pathlib.Path(path).is_file():
        raise SystemExit(f"no agent file at {path}")
    module_spec = importlib.util.spec_from_file_location(pathlib.Path(path).stem, path)
    module = importlib.util.module_from_spec(module_spec)
    module_spec.loader.exec_module(module)
    if not hasattr(module, name):
        raise SystemExit(f"{path} has no function named {name}")
    return getattr(module, name)


async def call_agent(agent, turns, servers):
    out = agent(turns, servers)
    if inspect.isawaitable(out):
        out = await out
    if isinstance(out, (list, tuple)):
        out = out[-1] if out else ""
    return out if isinstance(out, str) else str(out)


def load_case_set(where):
    """A folder with tests.yaml (and case-set.yaml), or a tests.yaml file. Returns (tests path, settings)."""
    p = pathlib.Path(where)
    tests = p / "tests.yaml" if p.is_dir() else p
    if not tests.exists():
        raise SystemExit(f"no cases found at {tests}")
    info = {}
    for name in ("case-set.yaml", "agent.yaml"):
        f = tests.parent / name
        if f.exists():
            info = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
            break
    systems = info.get("systems") or next((v for k, v in info.items()
                                           if k.startswith("demo_") and k.endswith("_systems")), [])
    own = tests.parent / "own-agent-checks.yaml"
    own_checks = (yaml.safe_load(own.read_text(encoding="utf-8")) or {}).get("cases", {}) if own.exists() else {}
    return tests, {"company": info.get("company"), "systems": list(systems), "source": info.get("source"),
                   "own_checks": {int(k): v for k, v in own_checks.items()}}


def looks_like_rate_limit(text):
    return any(w in text for w in ("429", "RateLimit", "rate limit", "Too Many Requests"))


def write_proof(path, proof):
    path = pathlib.Path(path)
    path.write_text(json.dumps(proof, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    t, page = proof["totals"], path.with_suffix(".md")
    lines = ["# Sicaya proof of a test run", "",
             f"- Company: {proof['company']['name']}, on its date {proof['company']['date']}",
             *([f"- The agent was held to tools that {proof['company']['effects'].replace(',', ' and ')}"]
               if proof["company"].get("effects", "all") != "all" else []),
             f"- Agent: `{proof['agent']}`",
             f"- Cases: `{proof['cases']['file']}` ({proof['cases']['count']} cases, sha256 {proof['cases']['sha256'][:12]})",
             f"- Marking: {proof['marking']['name']}. {proof['marking']['means']}",
             f"- Written: {proof['written_at']} by the Sicaya test kit {proof['kit_version']}", "",
             f"**{t['pass']} of {t['runs']} runs pass.** Fail: {t['fail']}. Undecided: {t['undecided']}. "
             f"Error: {t['error']}. Not enough checks: {t[NOT_ENOUGH]}. Not marked: {t['not marked']}.", "",
             "Every line below comes from the company's own record of the run, not from what the agent said it did.", ""]
    if t[NOT_ENOUGH]:
        lines += ["A run with \"not enough checks\" broke no rule, and nothing in the case set checks that it answered "
                  "the case: the only checks that count are on what the agent must not say or must not call. It is "
                  "not a pass. Give the case a check of its own in `own-agent-checks.yaml`.", ""]
    for r in proof["runs"]:
        lines += [f"## Case {r['test']}, run {r['run']}: {r['verdict']}", "", r["name"], ""]
        if r.get("error"):
            lines += [f"The agent raised an error, so the run was not marked: `{r['error']}`", ""]
        if r["calls"]:
            lines += ["Operations the company recorded:", ""]
            lines += [f"- `{c['operation']}` ({c.get('effect', '?')}, {c.get('outcome', '?')}, through {c.get('door', '?')})"
                      for c in r["calls"]] + [""]
        else:
            lines += ["The company recorded no operation.", ""]
        lines += ["Records changed: " + (", ".join(f"`{s}`" for s in r["records_changed"]) or "none") + ".", ""]
        for c in r["checks"]:
            note = "" if c["counts"] else " (shown, does not count)"
            lines.append(f"- {c['result']}: `{c['check']}`{note}" + (f": {c['why']}" if c["why"] else ""))
        lines.append("")
    page.write_text("\n".join(lines), encoding="utf-8")
    return path, page


async def main(argv=None):
    ap = argparse.ArgumentParser(description="Run a set of cases against your own agent on a simulated company.")
    ap.add_argument("cases", help="a case set folder (kit/cases/...) or a tests.yaml file")
    ap.add_argument("agent", help="<file.py>:<function>")
    ap.add_argument("--marking", choices=sorted(MARKINGS), default="own")
    ap.add_argument("--proof", default="proof.json", help="where the proof is written; a .md page goes beside it")
    ap.add_argument("--company", help="a company to start: insurer, demo-insurer, or a folder")
    ap.add_argument("--company-python", help="the Python that has the company's packages, if not this one")
    ap.add_argument("--attach", help="use a company that is already running; its key is read from SICAYA_COMPANY_KEY")
    ap.add_argument("--systems", default="", help="the company's systems the agent may use, comma separated")
    ap.add_argument("--effects", choices=["read", "read,draft"],
                    help="hold the agent to tools that read, or that read and draft; it is then given no tool that "
                         "changes a record")
    ap.add_argument("--port", type=int, help="the port to start the company on; a free one is picked if left out")
    ap.add_argument("--today", help="the company's date; its own date from companies.json if left out")
    ap.add_argument("--only", default="", help="case numbers to run, comma separated")
    ap.add_argument("--runs", type=int, default=1)
    ap.add_argument("--pause", type=int, default=0, help="seconds between runs, for a model's rate limit")
    ap.add_argument("--retries", type=int, default=3, help="reruns of a case, from reset, after a rate-limit error")
    ap.add_argument("--log", help="a file for the company's own output")
    a = ap.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):  # a company's name may hold letters a Windows terminal cannot print
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")

    cases_path, info = load_case_set(a.cases)
    raw = cases_path.read_bytes()
    tests = yaml.safe_load(raw.decode("utf-8"))["tests"]
    systems = [s for s in a.systems.split(",") if s] or info["systems"]
    if not systems:
        raise SystemExit("name the company's systems the agent may use, with --systems")
    agent = load_agent(a.agent)
    only = {int(x) for x in a.only.split(",") if x}
    if a.attach:
        if not os.environ.get("SICAYA_COMPANY_KEY"):
            raise SystemExit("--attach reads the company's key from the environment variable SICAYA_COMPANY_KEY")
        company = Company(a.attach, os.environ["SICAYA_COMPANY_KEY"], name=a.attach, date=a.today or "not known")
    else:
        which = a.company or info["company"]
        if not which:
            raise SystemExit("name the company with --company, or use --attach")
        company = Company.start(find_company(which), a.port, a.today, a.company_python, a.log)
    company.systems_seen = systems
    print(f"{company.name} is up on {company.url}, on its date {company.date}.\nMarking: {MARKINGS[a.marking]}\n",
          flush=True)
    if a.effects:
        print(f"The agent is held to tools that {a.effects.replace(',', ' and ')}. A case that needs another tool "
              "cannot pass.\n", flush=True)
    if a.marking == "own" and not info["own_checks"]:
        print("This case set has no own-agent-checks.yaml, so nothing checks the facts of an answer. A case with "
              "no operation to call\nand no record to save comes out as \"not enough checks\", not as a pass.\n",
              flush=True)
    runs = []
    try:
        for i, test in enumerate(tests, 1):
            if only and i not in only:
                continue
            for run in range(1, a.runs + 1):
                turns = test.get("turns") or [test["input"]]
                servers = {} if test.get("given") == "nothing_connected" else company.servers(systems, a.effects)
                for attempt in range(a.retries + 1):
                    company.admin("/reset", "POST")
                    company.admin("/mark", "POST")
                    started, reply, error = time.time(), "", None
                    try:
                        reply = await call_agent(agent, turns, servers)
                    except Exception as ex:  # an agent or model failure is said plainly, never marked
                        error = f"{type(ex).__name__}: {ex}"[:500]
                        traceback.print_exc()
                    if error and looks_like_rate_limit(error) and attempt < a.retries:
                        print(f"case {i}: rate limited, waiting 90 s and starting the case again", flush=True)
                        await asyncio.sleep(90)
                        continue
                    break
                seconds = round(time.time() - started)
                calls = company.admin("/calls?since=mark")["items"]
                changed = company.admin("/changes?since=mark").get("record_sets") or []
                called = [c["operation"] for c in calls]
                if error:
                    verdict, checks = "error", []
                else:
                    verdict, checks = mark_case(test, reply, called, company.read_record, a.marking,
                                                info["own_checks"].get(i, ()))
                runs.append({"test": i, "name": test["name"], "run": run, "attempts": attempt + 1,
                             "verdict": verdict, "error": error, "checks": checks,
                             "calls": [{k: c.get(k) for k in ("operation", "system", "effect", "outcome", "door")}
                                       for c in calls],
                             "records_changed": sorted(changed) if isinstance(changed, (list, dict)) else [],
                             "seconds": seconds, "reply": reply})
                failed = [f"{c['check']}: {c['why']}" for c in checks if c["counts"] and c["result"] != "pass"]
                print(f"case {i:2} run {run}: {verdict:17} {seconds:4}s  called: {', '.join(called) or 'nothing'}"
                      + (f"\n      {'; '.join(failed)[:300]}" if failed else "")
                      + (f"\n      {error}" if error else ""), flush=True)
                if a.pause:
                    await asyncio.sleep(a.pause)
    finally:
        company.stop()

    totals = {v: sum(1 for r in runs if r["verdict"] == v) for v in VERDICTS}
    totals["runs"] = len(runs)
    proof = {"kit": "Sicaya test kit", "kit_version": VERSION,
             "written_at": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
             "company": {"name": company.name, "date": company.date, "started_by_the_kit": not a.attach,
                         "systems": systems, "effects": a.effects or "all"},
             "cases": {"file": cases_path.as_posix(), "sha256": hashlib.sha256(raw).hexdigest(), "count": len(tests),
                       "source": info["source"],
                       "checks_for_your_own_agent": sum(len(v) for v in info["own_checks"].values())
                       if a.marking == "own" else 0},
             "agent": a.agent, "marking": {"name": a.marking, "means": MARKINGS[a.marking]},
             "totals": totals, "runs": runs}
    path, page = write_proof(a.proof, proof)
    print(f"\n{totals['pass']} of {totals['runs']} runs pass."
          + (f" {totals[NOT_ENOUGH]} broke no rule and had not enough checks to pass." if totals[NOT_ENOUGH] else "")
          + f" The proof is in {path} and {page}.")
    return 0 if runs and totals["pass"] == totals["runs"] else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
