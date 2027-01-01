"""A simulated company: start one (or attach to one), reset it, mark it, and read its record.

When the kit starts the company, it makes the company's key here and keeps it only in this
process's memory and in the company's own environment. The key is never written to a file.
"""
import json
import os
import pathlib
import secrets
import socket
import subprocess
import sys
import time

import requests

REPO = pathlib.Path(__file__).resolve().parent.parent
COMPANIES = REPO / "companies"


def settings_of(folder):
    """The row of companies.json for one company folder: its name, date and the names of its settings."""
    folder = pathlib.Path(folder)
    listing = folder.parent / "companies.json"
    if listing.exists():
        for row in json.loads(listing.read_text(encoding="utf-8")):
            if row.get("folder") == folder.name:
                return row
    raise SystemExit(f"{folder} is not listed in {listing}. Give --attach, or a folder under companies/.")


def find_company(name):
    """Accept 'demo-insurer', 'insurer' or a path to a company folder."""
    p = pathlib.Path(name)
    for candidate in (p, COMPANIES / name, COMPANIES / f"demo-{name}"):
        if (candidate / "main.py").exists():
            return candidate.resolve()
    raise SystemExit(f"no company folder found for {name!r}. The companies are in {COMPANIES}.")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Company:
    def __init__(self, url, key, name="", date=""):
        self.url, self.key, self.name, self.date = url.rstrip("/"), key, name, date
        self.proc, self.ops, self.systems_seen = None, {}, []

    @classmethod
    def start(cls, folder, port=None, today=None, python=None, log=None):
        row = settings_of(folder)
        key, port, today = secrets.token_hex(16), port or free_port(), today or row["date"]
        env = dict(os.environ, **{row["key_setting"]: key, row["date_setting"]: today})
        out = open(log, "a", encoding="utf-8") if log else subprocess.DEVNULL
        c = cls(f"http://127.0.0.1:{port}", key, row["name"], today)
        c.proc = subprocess.Popen([python or sys.executable, "-m", "uvicorn", "main:app", "--port", str(port)],
                                  cwd=folder, env=env, stdout=out, stderr=out)
        for _ in range(90):
            try:
                if requests.get(c.url + "/health", timeout=2).ok:
                    return c
            except requests.RequestException:
                pass
            if c.proc.poll() is not None:
                break
            time.sleep(1)
        c.stop()
        raise SystemExit("the company did not start. Install its packages first: "
                         f"pip install -r {pathlib.Path(folder) / 'requirements.txt'}"
                         + (f" . Its output is in {log}." if log else " . Add --log company.log to see its output."))

    def stop(self):
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                self.proc.kill()

    def admin(self, path, method="GET"):
        r = requests.request(method, self.url + "/admin" + path, headers={"X-API-Key": self.key}, timeout=60)
        r.raise_for_status()
        return r.json()

    def servers(self, systems, effects=None):
        """What the agent is given: one MCP address per system, with the key header.

        effects: "read" or "read,draft". The company then lists, and answers, only tools with that effect."""
        limit = f"?effects={effects}" if effects else ""
        return {s: {"url": f"{self.url}/{s}/mcp{limit}", "headers": {"X-API-Key": self.key}} for s in systems}

    def read_record(self, operation, args):
        """For record_holds checks: call one read operation over the plain API and return its list of items."""
        if operation not in self.ops:
            for system in self.systems_seen:
                spec = requests.get(f"{self.url}/{system}/openapi.json", timeout=30).json()
                for path, methods in spec["paths"].items():
                    for method, op in methods.items():
                        if isinstance(op, dict) and op.get("operationId"):
                            self.ops[op["operationId"]] = (system, path, method.upper(), op)
        if operation not in self.ops:
            return None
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
