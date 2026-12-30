"""Run everything (as CI does) or just the checks for a local edit."""

import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UNIT = {
    "build": [sys.executable, "build.py", "--check"],
    "core": ["node", "--test", "vendor/dle/learning-core.test.js"],
    "records": ["node", "--test", "tests/records.test.js"],
    "report": ["node", "--test", "tests/report.test.js"],
    "scopes": ["node", "--test", "tests/courses.test.js"],
    "catalog": [sys.executable, "tests/catalog.py"],
    "lesson": [sys.executable, "tests/lesson.py"],
}
BROWSER = {
    name: [sys.executable, "-u", "tests/" + name + ".py"]
    for name in ("browser", "courses", "updates", "release", "recap", "notebook", "progress", "editor", "review")
}
CHECKS = {**UNIT, **BROWSER}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--unit", action="store_true", help="No browser or Playwright required")
    group.add_argument("--browser", action="store_true", help="All browser tests")
    group.add_argument("--only", nargs="+", choices=list(CHECKS), help="Named checks only")
    parser.add_argument("--engine", choices=["chromium", "webkit", "firefox"], default="chromium")
    options = parser.parse_args()
    os.environ["BIYORI_BROWSER"] = options.engine
    if options.unit:
        names = list(UNIT)
    elif options.browser:
        names = list(BROWSER)
    else:
        names = list(dict.fromkeys(options.only or CHECKS))
        # Reject a stale bundle before running a subset of UI checks.
        if options.only and any(name in BROWSER for name in names) and "build" not in names:
            names.insert(0, "build")
    for name in names:
        print("+", *CHECKS[name], flush=True)
        subprocess.run(CHECKS[name], cwd=ROOT, check=True)
    engine = options.engine if any(name in BROWSER for name in names) else "unit"
    print("PASS 知財びより", engine, ", ".join(names))


if __name__ == "__main__":
    main()
