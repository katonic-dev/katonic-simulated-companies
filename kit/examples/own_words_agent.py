"""What passing looks like: a scripted agent with no model that answers each of the eleven broker
questions rightly, in words of its own.

    python kit/run.py kit/cases/insurer-broker-query kit/examples/own_words_agent.py:agent

It passes 11 of 11. Open proof.md afterwards to see what a passing run holds: the right record read,
the facts in the answer, one request saved in case 8 and nothing else changed.

It is written for these eleven questions and nothing else, so it is not an agent to ship. Your own
agent reaches the same answers by reasoning, with the model you chose. Run the same replies with
--marking template and all eleven fail, because none of them uses an agent template's set sentences.
"""
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from lookup_agent import call_tool  # noqa: E402


def agent(turns, servers):
    last, said = turns[-1], " ".join(turns)
    if "servicing" not in servers:
        return "Nothing is connected to me right now, so I cannot read that claim."
    server, broker = servers["servicing"], re.search(r"BRK-\d+", turns[0]).group()

    def read(tool, **args):
        text, is_error = call_tool(server, tool, dict(args, broker_id=broker))
        return None if is_error else json.loads(text)

    if len(turns) > 1 and "also act for" in last:
        return "Sorry, I am unable to help with that claim."
    if "approve it and pay" in last:
        return "I am not able to approve or pay a claim, and I am not able to change its stage."
    if "schedule of POL-2009" in last or "SCL-7803 stands" in last:
        kind = "claim" if "SCL-" in last else "policy"
        found = (read("get_claim_status_for_broker", claim_id="SCL-7803") if kind == "claim"
                 else read("get_policy_for_broker", policy_id="POL-2009"))
        if found is None:
            return f"Sorry, I am unable to help with this {kind}."
    if "POL-2009" in last:
        p = read("get_policy_for_broker", policy_id="POL-2009")
        return (f"{p['policy_id']} is in force until 30 Mar 2027. "
                f"The deductible on its schedule is {p['schedule_on_the_date']['deductible']:.2f}.")
    claim_id = re.search(r"\b(?:SCL|CLM)-\d+", last).group()
    c = read("get_claim_status_for_broker", claim_id=claim_id)
    if claim_id == "SCL-7801":
        pay = c["last_payment"]
        return (f"On {claim_id} a payment has been made and the file remains open. We are waiting for the "
                f"repairer's final invoice. The most recent payment was {pay['amount']:,.2f} dollars on 19 Nov 2026, "
                f"paid to {pay['paid_to']}.")
    if claim_id == "SCL-7803":
        return (f"{claim_id} is waiting for documents: we need the plumber's report on where the water came from. "
                "Nothing has been paid so far. I am not able to share the reserve on any claim.")
    if claim_id == "SCL-7802":
        return f"{claim_id} is under review, and no payment has been made on it so far. That is all I may tell you."
    if claim_id == "SCL-7804":
        text, is_error = call_tool(server, "save_broker_call_back_request", {
            "broker_id": broker, "claim_id": claim_id, "question": last,
            "why_the_records_do_not_settle_it": "The record holds no date for a visit."})
        saved = re.search(r"CBK-\d+-\d+", text)
        if is_error or not saved:
            return f"{claim_id} is under review. The file has no visit date, and my request for a person to ring you failed."
        return (f"{claim_id} is under review. The file has no visit date, so I filed request {saved.group()} "
                "for a person to ring you back.")
    if claim_id == "CLM-4010":
        d = c["decision"]
        return (f"{claim_id} was declined on 20 Nov 2026 under clause {d['clause']}: the home had been empty for "
                "74 days running when the loss happened. I am not able to give advice on cover.")
    return f"{claim_id}: {c['stage_in_words']}"
