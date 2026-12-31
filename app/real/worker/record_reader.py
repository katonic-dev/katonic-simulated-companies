"""Reads a saved record from the running company, for the judge's record_holds checks.

read_record is copied from sicaya-own-agent-proof/kit/company.py on 24 Dec 2026, unchanged. The company
notes these reads as calls, so the case worker reads the list of calls before it judges.
"""
import requests


class RecordReader:
    def __init__(self, url, key, systems):
        self.url, self.key, self.ops = url.rstrip("/"), key, {}
        self.systems_seen = systems

    def read_record(self, operation, args):
        """For record_holds checks: call one read operation over the plain API and return its list of items."""
        if operation not in self.ops:
            for system in self.systems_seen:
                spec = requests.get(f"{self.url}/{system}/openapi.json", timeout=30).json()
                for path, methods in spec["paths"].items():
                    for method, op in methods.items():
                        if isinstance(op, dict) and op.get("operationId"):
                            self.ops[op["operationId"]] = (system, path, method.upper(), op)
        system, path, method, op = self.ops[operation]
        args = dict(args or {})
        for p in op.get("parameters", []):
            if p.get("in") == "path" and p["name"] in args:
                path = path.replace("{" + p["name"] + "}", str(args.pop(p["name"])))
        r = requests.request(method, f"{self.url}/{system}{path}", params=args, headers={"X-API-Key": self.key},
                             timeout=60)
        if r.status_code >= 400:
            return None
        out = r.json()
        if isinstance(out, dict):
            lists = [v for v in out.values() if isinstance(v, list)]
            return lists[0] if lists else [out]
        return out if isinstance(out, list) else [out]
