"""Prints the starting data of the company as one JSON line, for Look inside in real mode.

    <the insurer Python> seed_dump.py <yyyy-mm-dd> [--records <folder>]

Run it in the working folder of the company's program (the export's demo-insurer): its own build_all makes the data
for the date, as it does when the company starts. Nothing is written there; set PYTHONDONTWRITEBYTECODE=1.
No key is needed.

--records is the app's seed folder (server/data/records/thornmere). Only two facts are taken from it: the system each
record set belongs to, and the name of the set's id field.

The line is {"today", "sets": [{"id", "system", "idField", "records", "keyWritten", "wrapped"}]}. Every record carries
its label in the set's id field. The label is what the company calls the record in GET /admin/changes: the key of a
keyed set; in a list the field `id` when it has one, else #<index> counted from 0.
    keyWritten   how many records did not hold their label in the id field, so that it was written in
    wrapped      how many values were no object (a list or a text) and are now under "value", as the company shows them
"""
import argparse
import json
import os
import pathlib
import sys
from datetime import date

sys.path.insert(0, os.getcwd())

RECORDS = pathlib.Path(__file__).resolve().parents[2] / "server" / "data" / "records" / "thornmere"


def set_facts(folder):
    """Set name -> (system, id field), from the app's seed files."""
    facts = {}
    for file in sorted(folder.glob("*.json")):
        for s in json.loads(file.read_text(encoding="utf-8"))["sets"]:
            facts[s["id"]] = (file.stem, s["idField"])
    return facts


def labelled(value):
    """(label, record) for every record of a set. A list as insurer/store.py labels it (_label)."""
    if isinstance(value, dict):
        return list(value.items())
    if isinstance(value, list):
        return [(str(r["id"]) if isinstance(r, dict) and r.get("id") not in (None, "") else f"#{i}", r)
                for i, r in enumerate(value)]
    return [("value", value)]


def dump_set(name, value, system, id_field):
    records, written, wrapped = [], 0, 0
    for label, record in labelled(value):
        if not isinstance(record, dict):
            record, wrapped = {"value": record}, wrapped + 1
        if str(record.get(id_field)) != label:
            if id_field in record:  # writing the label would hide a real field
                raise SystemExit(f"{name}: the record {label} holds another value in its id field {id_field}.")
            record, written = {id_field: label, **record}, written + 1
        records.append(record)
    return {"id": name, "system": system, "idField": id_field, "records": records,
            "keyWritten": written, "wrapped": wrapped}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("today", type=date.fromisoformat)
    ap.add_argument("--records", type=pathlib.Path, default=RECORDS)
    a = ap.parse_args()
    from insurer.seed import build_all  # the company's own program, from the working folder

    data = json.loads(json.dumps(build_all(a.today), default=str))  # as the company holds it in JSON
    facts = set_facts(a.records)
    unknown = sorted(set(data) - set(facts))
    if unknown:
        raise SystemExit(f"The app's seed files name no system for: {', '.join(unknown)}.")
    sets = [dump_set(name, value, *facts[name]) for name, value in data.items()]
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    print(json.dumps({"today": a.today.isoformat(), "sets": sets}, ensure_ascii=False))


if __name__ == "__main__":
    main()
