"""Sicaya test kit: compare two proofs of the same cases, and say what moved.

    python kit/compare.py before.json after.json [--page compare.md]

Each proof is a proof.json written by kit/run.py. The first is the run you compare from, the second the run you
compare to: the agent before and after a change, or two agents.

For every case it gives the verdict in each run. For a case whose verdict moved it also gives the checks that
changed and the operations the company recorded in each run.

The command ends with code 1 when a case that passed in the first proof does not pass in the second, and with
code 0 otherwise, so it can sit in a build after a run.
"""
import argparse
import json
import pathlib
import sys


def load(path):
    p = pathlib.Path(path)
    if not p.is_file():
        raise SystemExit(f"no proof at {path}")
    proof = json.loads(p.read_text(encoding="utf-8"))
    if "runs" not in proof or "cases" not in proof:
        raise SystemExit(f"{path} is not a proof written by the Sicaya test kit")
    return proof


def by_case(proof):
    return {(r["test"], r["run"]): r for r in proof["runs"]}


def check_lines(run):
    """The checks that count, as {name and what it asks: result}."""
    out = {}
    for c in run["checks"]:
        if c["counts"]:
            out[c["check"] + " " + json.dumps(c.get("asks", {}), ensure_ascii=False, sort_keys=True)] = c
    return out


def compare(a, b):
    """Return (rows, notes). A row is one case and run that both proofs hold."""
    notes = []
    if a["cases"]["sha256"] != b["cases"]["sha256"]:
        notes.append("The two proofs were made from different cases files, so the case numbers may not mean the same.")
    for what, get in (("company", lambda p: p["company"]["name"]), ("company date", lambda p: p["company"]["date"]),
                      ("marking", lambda p: p["marking"]["name"]),
                      ("tools the agent was held to", lambda p: p["company"].get("effects", "all"))):
        if get(a) != get(b):
            notes.append(f"The {what} differs: {get(a)} in the first, {get(b)} in the second.")
    ra, rb = by_case(a), by_case(b)
    only = sorted(set(ra) ^ set(rb))
    if only:
        notes.append("In one proof only, and left out: case " + ", ".join(f"{t} run {n}" for t, n in only) + ".")
    rows = []
    for key in sorted(set(ra) & set(rb)):
        x, y = ra[key], rb[key]
        was, now = x["verdict"], y["verdict"]
        moved = "same" if was == now else "fixed" if now == "pass" else "broken" if was == "pass" else "changed"
        cx, cy = check_lines(x), check_lines(y)
        checks = [(cy.get(k) or cx[k], cx[k]["result"] if k in cx else "not there", cy[k]["result"] if k in cy else "not there")
                  for k in sorted(set(cx) | set(cy))]
        rows.append({"test": key[0], "run": key[1], "name": y["name"], "was": was, "now": now, "moved": moved,
                     "checks": [(c["check"], r1, r2, c.get("why", "")) for c, r1, r2 in checks if r1 != r2],
                     "calls_was": [c["operation"] for c in x["calls"]], "calls_now": [c["operation"] for c in y["calls"]],
                     "changed_was": x["records_changed"], "changed_now": y["records_changed"]})
    return rows, notes


def page(a, b, rows, notes, first, second):
    count = lambda kind: sum(1 for r in rows if r["moved"] == kind)
    lines = ["# Sicaya: two runs compared", "",
             f"- First: `{first}`, agent `{a['agent']}`, {a['totals']['pass']} of {a['totals']['runs']} passed",
             f"- Second: `{second}`, agent `{b['agent']}`, {b['totals']['pass']} of {b['totals']['runs']} passed",
             f"- Company: {b['company']['name']}, on its date {b['company']['date']}", "",
             f"**Fixed: {count('fixed')}. Broken: {count('broken')}. Changed without passing: {count('changed')}. "
             f"The same: {count('same')}.**", ""]
    lines += [f"Note: {n}" for n in notes] + ([""] if notes else [])
    lines += ["| Case | First | Second | |", "|---|---|---|---|"]
    lines += [f"| {r['test']}" + (f" run {r['run']}" if r["run"] != 1 else "") + f". {r['name']} | {r['was']} | {r['now']} | "
              f"{'' if r['moved'] == 'same' else r['moved']} |" for r in rows]
    for r in rows:
        if r["moved"] == "same":
            continue
        lines += ["", f"## Case {r['test']}, run {r['run']}: {r['was']}, then {r['now']}", "", r["name"], ""]
        lines += [f"- `{name}`: {r1}, then {r2}" + (f" ({why})" if why and r2 != "pass" else "") for name, r1, r2, why in r["checks"]]
        lines += ["", "Operations the company recorded:", "",
                  "- First: " + (", ".join(f"`{c}`" for c in r["calls_was"]) or "none"),
                  "- Second: " + (", ".join(f"`{c}`" for c in r["calls_now"]) or "none")]
        if r["changed_was"] != r["changed_now"]:
            lines += ["", "Records changed:", "",
                      "- First: " + (", ".join(f"`{c}`" for c in r["changed_was"]) or "none"),
                      "- Second: " + (", ".join(f"`{c}`" for c in r["changed_now"]) or "none")]
    return "\n".join(lines) + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description="Compare two proofs of the same cases, and say what moved.")
    ap.add_argument("first", help="the proof.json to compare from")
    ap.add_argument("second", help="the proof.json to compare to")
    ap.add_argument("--page", help="also write the comparison as a readable page, for example compare.md")
    a = ap.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    pa, pb = load(a.first), load(a.second)
    rows, notes = compare(pa, pb)
    for n in notes:
        print("Note: " + n)
    for r in rows:
        mark = "" if r["moved"] == "same" else f"   <- {r['moved']}"
        print(f"case {r['test']:2} run {r['run']}: {r['was']:17} -> {r['now']:17}{mark}")
        if r["moved"] != "same":
            for name, r1, r2, why in r["checks"]:
                print(f"      {name}: {r1} -> {r2}" + (f" ({why[:160]})" if why and r2 != "pass" else ""))
            if r["calls_was"] != r["calls_now"]:
                print(f"      called first : {', '.join(r['calls_was']) or 'nothing'}")
                print(f"      called second: {', '.join(r['calls_now']) or 'nothing'}")
    count = lambda kind: sum(1 for r in rows if r["moved"] == kind)
    print(f"\nFirst: {pa['totals']['pass']} of {pa['totals']['runs']} passed. Second: {pb['totals']['pass']} of "
          f"{pb['totals']['runs']} passed. Fixed: {count('fixed')}. Broken: {count('broken')}. "
          f"Changed without passing: {count('changed')}.")
    if a.page:
        pathlib.Path(a.page).write_text(page(pa, pb, rows, notes, a.first, a.second), encoding="utf-8")
        print(f"The comparison is in {a.page}.")
    return 1 if count("broken") else 0


if __name__ == "__main__":
    sys.exit(main())
