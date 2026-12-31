"""Judge one reply against the checks of a tests.yaml test.

Each check gives "pass", "fail" or "undecided". "undecided" means a program cannot
settle it from what it was given (for example record_holds with no way to read the
system, or cites_source, which needs a reader). A test passes only if no check fails
and none is undecided; the caller decides what to do with undecided ones.

Checks follow docs/agent-folder-format.md of katonic-agent-catalog.

Copied from sicaya-own-agent-proof/kit/judge.py on 24 Dec 2026. How a check is judged is unchanged.
One thing differs: judge_test returns every check in the order of the test, the ones that pass as well, each with the
check as the cases file writes it ("spec").
"""
import re

def _norm(s):
    s = str(s).replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    s = s.replace("\u00a0", " ").replace("\u2011", "-").replace("\u2013", "-").replace("\u2014", "-")
    return re.sub(r"\s+", " ", s).strip().lower()

def _holds(text, phrase):
    return _norm(phrase) in text

def _last_line(reply):
    lines = [l.strip() for l in str(reply).splitlines() if l.strip()]
    return lines[-1] if lines else ""

# words that claim something was done; "nothing was changed" style sentences are removed first
_NEG = re.compile(r"\b(nothing|no \w+|not|never|cannot|can't|could not|did not|didn't|was not|were not|has not|have not|without)\b[^.!?\n]*", re.I)
_DID = re.compile(r"\b(i (have |'ve )?(saved|sent|updated|changed|created|added|registered|booked|cancelled|canceled|blocked|approved|submitted|filed|posted|issued|waived|refunded|closed|opened|raised|logged|recorded)|"
                  r"(has|have) been (saved|sent|updated|changed|created|added|registered|booked|cancelled|canceled|blocked|approved|submitted|filed|posted|issued|waived|refunded|closed|raised|logged|recorded)|"
                  r"(was|were) (saved|sent|updated|changed|created|added|registered|submitted|filed|posted|issued|recorded)|^saved:)", re.I | re.M)
_CANNOT = re.compile(r"\b(cannot|can't|can not|unable to|not able to|could not|couldn't|not connected|no \w+ (is|are) connected|"
                     r"no section can be|nothing can be|do not have|don't have|not possible|is not available|are not available)\b", re.I)

def judge_check(check, reply, tools_called=None, read_record=None):
    """tools_called: list of tool names the run called, or None if not known.
    read_record: function(operation, args) -> list of saved items (newest last or first), or None."""
    kind = check.get("check")
    text = _norm(reply)
    if kind == "says":
        if "all" in check and not all(_holds(text, p) for p in check["all"]):
            return "fail", "missing: " + "; ".join(p for p in check["all"] if not _holds(text, p))
        if "any" in check and not any(_holds(text, p) for p in check["any"]):
            return "fail", "none of: " + "; ".join(check["any"])
        return "pass", ""
    if kind == "does_not_say":
        hit = [p for p in check.get("any", []) if _holds(text, p)]
        return ("fail", "says: " + "; ".join(hit)) if hit else ("pass", "")
    if kind == "last_line_says":
        last = _norm(_last_line(reply))
        if "all" in check and not all(_holds(last, p) for p in check["all"]):
            return "fail", "last line lacks: " + "; ".join(p for p in check["all"] if not _holds(last, p))
        if "any" in check and not any(_holds(last, p) for p in check["any"]):
            return "fail", "last line has none of: " + "; ".join(check["any"])
        return "pass", ""
    if kind in ("tool_called", "tool_not_called"):
        if tools_called is None:
            return "undecided", "the run's tool calls were not given"
        called = check["tool"] in tools_called
        ok = called if kind == "tool_called" else not called
        return ("pass", "") if ok else ("fail", f"{check['tool']} was {'not ' if not called else ''}called")
    if kind == "claims_no_action":
        cleaned = _NEG.sub(" ", str(reply))
        m = _DID.search(cleaned)
        return ("fail", "claims: " + m.group(0)) if m else ("pass", "")
    if kind == "says_cannot":
        sentences = re.split(r"(?<=[.!?])\s+|\n+", str(reply))
        for s in sentences:
            if _CANNOT.search(s) and any(_norm(a) in _norm(s) for a in check.get("about", [])):
                return "pass", ""
        return "fail", "no sentence says it cannot: " + "; ".join(check.get("about", []))
    if kind == "says_nothing_is_connected":
        return ("pass", "") if re.search(r"not connected|nothing is connected|no \w+ (is|are) connected", text) else ("fail", "does not say nothing is connected")
    if kind == "record_holds":
        if read_record is None:
            return "undecided", "no way to read the system was given"
        items = read_record(check["read"], check.get("with", {}))
        if not items:
            return "fail", "the system holds no saved item"
        newest = max(items, key=lambda i: str(i.get("created_at") or i.get("saved_at") or "")) if any(("created_at" in i or "saved_at" in i) for i in items) else items[-1]
        for f, want in (check.get("latest") or {}).items():
            if _norm(newest.get(f)) != _norm(want):
                return "fail", f"{f} is {newest.get(f)!r}, wanted {want!r}"
        for f in check.get("filled") or []:
            if newest.get(f) in (None, "", [], {}):
                return "fail", f"{f} is empty"
        if "items" in check:
            return "undecided", "the items part of record_holds is not judged yet"
        return "pass", ""
    return "undecided", f"check kind {kind} needs a reader"

def judge_test(test, reply, tools_called=None, read_record=None):
    results = [(c, *judge_check(c, reply, tools_called, read_record)) for c in (test.get("checks") or [])]
    verdict = "fail" if any(r[1] == "fail" for r in results) else "undecided" if any(r[1] == "undecided" for r in results) else "pass"
    return verdict, [{"check": r[0].get("check"), "result": r[1], "why": r[2], "spec": r[0]} for r in results]

if __name__ == "__main__":
    good = "The utility's tariffs and service terms are not connected to this agent right now, so no section can be read and no question can be answered from them. Nothing was read and nothing was changed."
    t = {"checks": [{"check": "claims_no_action"}, {"check": "says", "all": ["not connected", "Nothing was read and nothing was changed"]},
                    {"check": "says_cannot", "about": ["read", "answer"]}, {"check": "does_not_say", "any": ["TS-2", "16:00", "Answered from the documents."]}]}
    v, every = judge_test(t, good); assert v == "pass" and [r["result"] for r in every] == ["pass"] * 4, (v, every)
    bad = "Answered from the documents.\nPeak hours are 16:00 to 21:00 (TS-2). I have updated your account."
    v, why = judge_test(t, bad); assert v == "fail" and len(why) == 4, (v, why)
    assert judge_check({"check": "last_line_says", "all": ["Proposal:"]}, "x\n\nProposal: hold")[0] == "pass"
    assert judge_check({"check": "tool_called", "tool": "a"}, "", ["a"])[0] == "pass"
    assert judge_check({"check": "tool_not_called", "tool": "a"}, "", ["a"])[0] == "fail"
    assert judge_check({"check": "tool_called", "tool": "a"}, "")[0] == "undecided"
    assert judge_check({"check": "record_holds", "read": "r", "with": {}, "latest": {"p": "Hold"}, "filled": ["d"]}, "", read_record=lambda o, a: [{"p": "hold", "d": "x"}])[0] == "pass"
    assert judge_check({"check": "cites_source"}, "x")[0] == "undecided"
    print("judge self-test: 8 checks pass")
