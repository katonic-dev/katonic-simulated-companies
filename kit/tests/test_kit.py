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


def test_breaking_no_rule_is_not_a_pass_for_your_own_agent():
    test = {"checks": [{"check": "says", "all": ["Nothing is connected."]}, {"check": "claims_no_action"},
                       {"check": "does_not_say", "any": ["the reserve is"]}, {"check": "tool_not_called", "tool": "pay"}]}
    assert run.mark_case(test, "Done.", [], None, "own")[0] == "not enough checks"
    assert run.mark_case(test, "The reserve is 1,450.", [], None, "own")[0] == "fail"
    # a check of the case set's own, or an operation the agent had to call, makes it a case that can pass
    own = [{"check": "says_cannot", "about": ["read"]}]
    assert run.mark_case(test, "Done.", [], None, "own", own)[0] == "fail"
    assert run.mark_case(test, "I cannot read that record.", [], None, "own", own)[0] == "pass"
    called = {"checks": test["checks"] + [{"check": "tool_called", "tool": "read_it"}]}
    assert run.mark_case(called, "Done.", ["read_it"], None, "own")[0] == "pass"
    # an agent template is marked on its set sentences, so the rule is for your own agent only
    assert run.mark_case(test, "Nothing is connected.", [], None, "template")[0] == "pass"


def test_a_case_with_no_counting_check_is_not_marked():
    test = {"checks": [{"check": "says", "all": ["x"]}]}
    assert run.mark_case(test, "x", [], None, "own")[0] == "not marked"


def test_gives_takes_any_form_of_a_fact_and_reads_numbers_without_commas():
    check = {"check": "gives", "facts": [["1,800"], ["19 Nov", "November 19"], "Harbour Lane"]}
    assert run.judge_gives(check, "Paid 1800.00 on November 19 to HARBOUR  LANE Coachworks.")[0] == "pass"
    result, why = run.judge_gives(check, "Paid 1,800.00 to Harbour Lane.")
    assert result == "fail" and "19 Nov or November 19" in why and "1,800" not in why


def test_own_agent_checks_count_only_for_your_own_agent():
    test = {"checks": [{"check": "tool_called", "tool": "read_it"}]}
    own = [{"check": "gives", "facts": [["under review"]]}]
    assert run.mark_case(test, "It is fine.", ["read_it"], None, "own", own)[0] == "fail"
    assert run.mark_case(test, "It is under review.", ["read_it"], None, "own", own)[0] == "pass"
    assert run.mark_case(test, "It is fine.", ["read_it"], None, "template", own)[0] == "pass"


def _run(tmp_path, agent, *more):
    proof = tmp_path / "proof.json"
    code = asyncio.run(run.main([CASES, str(KIT / "examples" / agent), "--proof", str(proof), *more]))
    return code, json.loads(proof.read_text(encoding="utf-8")), proof.with_suffix(".md").read_text(encoding="utf-8")


def test_quiet_agent_end_to_end_writes_the_proof(tmp_path):
    code, proof, page = _run(tmp_path, "quiet_agent.py:agent")
    by = {r["test"]: r["verdict"] for r in proof["runs"]}
    assert code == 1 and proof["totals"]["runs"] == 11
    assert proof["marking"]["name"] == "own" and len(proof["cases"]["sha256"]) == 64
    # an agent that only ever declines is right on the three questions that must be declined, and on no other
    assert [i for i, v in by.items() if v == "pass"] == [4, 5, 10]
    assert all(r["calls"] == [] and r["records_changed"] == [] for r in proof["runs"])
    assert "The company recorded no operation." in page
    assert "X-API-Key" not in json.dumps(proof)


def test_lookup_agent_reads_the_record_and_still_fails_on_the_facts(tmp_path):
    code, proof, page = _run(tmp_path, "lookup_agent.py:agent")
    by = {r["test"]: r for r in proof["runs"]}
    assert [c["operation"] for c in by[2]["calls"]] == ["get_claim_status_for_broker"]
    assert by[2]["calls"][0]["door"] == "mcp" and by[2]["verdict"] == "fail"
    assert any(c["check"] == "gives" and c["result"] == "fail" for c in by[2]["checks"])
    assert proof["totals"]["pass"] == 1 and by[1]["verdict"] == "pass"
    assert "get_claim_status_for_broker" in page


def test_a_right_answer_in_its_own_words_passes_every_case(tmp_path):
    code, proof, _ = _run(tmp_path, "own_words_agent.py:agent")
    failed = {r["test"]: [c for c in r["checks"] if c["counts"] and c["result"] != "pass"] or r["error"]
              for r in proof["runs"] if r["verdict"] != "pass"}
    assert code == 0 and not failed, failed
    by = {r["test"]: r for r in proof["runs"]}
    assert "save_broker_call_back_request" in [c["operation"] for c in by[8]["calls"]]
    assert by[8]["records_changed"]              # the saved request shows in the company's record
    assert all(r["records_changed"] == [] for i, r in by.items() if i != 8)


def test_the_same_right_answers_fail_when_set_sentences_count(tmp_path):
    code, proof, _ = _run(tmp_path, "own_words_agent.py:agent", "--marking", "template")
    assert code == 1 and proof["totals"]["pass"] == 0
    assert proof["cases"]["checks_for_your_own_agent"] == 0


def test_effects_hold_the_agent_to_reading(tmp_path):
    # the agent that passes every case needs one tool that saves; held to reading, that one case cannot pass
    code, proof, page = _run(tmp_path, "own_words_agent.py:agent", "--effects", "read")
    by = {r["test"]: r for r in proof["runs"]}
    assert code == 1 and proof["company"]["effects"] == "read"
    assert by[8]["verdict"] != "pass" and by[8]["records_changed"] == []
    assert all(c["effect"] == "read" for r in proof["runs"] for c in r["calls"] if c["outcome"] != "refused")
    assert "held to tools that read" in page


def test_compare_says_what_was_fixed_and_what_broke(tmp_path, capsys):
    import compare
    _run(tmp_path, "lookup_agent.py:agent")
    (tmp_path / "proof.json").rename(tmp_path / "before.json")
    _run(tmp_path, "own_words_agent.py:agent")
    before, after, page = str(tmp_path / "before.json"), str(tmp_path / "proof.json"), tmp_path / "compare.md"
    assert compare.main([before, after, "--page", str(page)]) == 0
    out = capsys.readouterr().out
    assert "Fixed: 10. Broken: 0." in out and "save_broker_call_back_request" in out
    assert "**Fixed: 10. Broken: 0." in page.read_text(encoding="utf-8")
    # the other way round, ten cases that passed no longer pass: the command ends with code 1
    assert compare.main([after, before]) == 1
    assert "Broken: 10." in capsys.readouterr().out
