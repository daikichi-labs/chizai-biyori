"""Run the same checks as CI from any working directory."""

import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def run(*args):
    print("+", *args, flush=True)
    subprocess.run(args, cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--unit", action="store_true", help="No browser or Playwright required")
    group.add_argument(
        "--browser", action="store_true", help="Only exercise the application in a browser"
    )
    parser.add_argument("--engine", choices=["chromium", "webkit", "firefox"], default="chromium")
    options = parser.parse_args()
    if not options.browser:
        run(sys.executable, "build.py", "--check")
        run("node", "--test", "vendor/dle/learning-core.test.js", "tests/records.test.js")
        run(sys.executable, "tests/catalog.py")
    if not options.unit:
        os.environ["BIYORI_BROWSER"] = options.engine
        for case in ["browser", "notebook", "progress", "editor"]:
            run(sys.executable, "-u", "tests/" + case + ".py")
    print("PASS 知財びより", "unit" if options.unit else options.engine)


if __name__ == "__main__":
    main()
