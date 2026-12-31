"""Runs the company's own program (main:app) for the app, and ends when the app does.

    <the insurer Python> company_host.py --dir <the program's folder> --port <port>

The app (server/real/supervisor.ts) holds this process's stdin open. When the app ends, also when it is killed, that
pipe closes and this process ends itself, so no company is left behind without its app. uvicorn runs inside this
process: there is no child to forget.

The key and the date come from the environment (INSURER_API_KEY, INSURER_TODAY) and are never printed. Nothing is
written in the folder; set PYTHONDONTWRITEBYTECODE=1. Windows only.
"""
import argparse
import os
import sys

from app_pipe import end_with_the_app


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--dir", required=True)
    args.add_argument("--port", type=int, required=True)
    given = args.parse_args()

    end_with_the_app()
    # The Python of a virtual environment is a launcher with a child, so the app cannot know the real process otherwise.
    print(f"company-host pid {os.getpid()}", flush=True)

    os.chdir(given.dir)
    sys.path[0] = given.dir  # in place of the folder of this file, so that main:app is the company's
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=given.port, log_level="warning", access_log=False)


main()
