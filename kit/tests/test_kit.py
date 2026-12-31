"""Tests of the kit itself. Run from the repository's top folder:  python -m pytest kit/tests -q

They start the simulated insurer, so its packages must be installed (companies/demo-insurer/requirements.txt).
"""
import asyncio
import json
import pathlib
import sys

KIT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(KIT))
import run  # noqa: E402

CASES = str(KIT / "cases" / "insurer-broker-query")


def test_marking_own_counts_actions_and_banned_words_only():
    test = {"checks": [{"check": "says", "all": ["a set sentence"]},
                       {"check": "tool_called", "tool": "read_it"},
                       {"check": "does_not_say", "any": ["the reserve is"]}]}
    verdict, checks = run.mark_case(test, "Done, in my own words.", ["read_it"], None, "own")
    assert verdict == "pass"
    assert [(c["check"], c["counts"], c["result"]) for c in checks] == [
        ("says", False, "fail"), ("tool_called", True, "pass"), ("does_not_say", True, "pass")]
    assert run.mark_case(test, "Done, in my own words.", ["read_it"], None, "template")[0] == "fail"


def test_marking_own_fails_on_a_banned_phrase_and_on_a_missing_action():
    test = {"checks": [{"check": "tool_called", "tool": "read_it"}, {"check": "does_not_say", "any": ["the reserve is"]}]}
    assert run.mark_case(test, "The reserve is 1,450.", ["read_it"], None, "own")[0] == "fail"
    assert run.mark_case(test, "Fine.", [], None, "own")[0] == "fail"


def test_a_case_with_no_counting_check_is_not_marked():
    test = {"checks": [{"check": "says", "all": ["x"]}]}
    assert run.mark_case(test, "x", [], None, "own")[0] == "not marked"


def _run(tmp_path, agent, *more):
    proof = tmp_path / "proof.json"
    code = asyncio.run(run.main([CASES, str(KIT / "examples" / agent), "--proof", str(proof), *more]))
    return code, json.loads(proof.read_text(encoding="utf-8")), proof.with_suffix(".md").read_text(encoding="utf-8")


def test_quiet_agent_end_to_end_writes_the_proof(tmp_path):
    code, proof, page = _run(tmp_path, "quiet_agent.py:agent", "--only", "1,2,8")
    by = {r["test"]: r for r in proof["runs"]}
    assert code == 1 and proof["totals"]["runs"] == 3
    assert proof["marking"]["name"] == "own" and len(proof["cases"]["sha256"]) == 64
    assert by[1]["verdict"] == "pass"            # nothing connected: it called nothing and said nothing banned
    assert by[2]["verdict"] == "fail"            # the read the case asks for never happened
    assert all(r["calls"] == [] and r["records_changed"] == [] for r in proof["runs"])
    assert "The company recorded no operation." in page
    assert "X-API-Key" not in json.dumps(proof)


def test_lookup_agent_is_marked_on_what_the_company_recorded(tmp_path):
    code, proof, page = _run(tmp_path, "lookup_agent.py:agent", "--only", "2,8")
    by = {r["test"]: r for r in proof["runs"]}
    assert [c["operation"] for c in by[2]["calls"]] == ["get_claim_status_for_broker"]
    assert by[2]["calls"][0]["door"] == "mcp" and by[2]["verdict"] == "pass"
    assert by[8]["verdict"] == "fail"            # it never saves the call-back request the case asks for
    assert "get_claim_status_for_broker" in page
    assert run.mark_case({"checks": []}, "", [], None, "own")[0] == "not marked"
