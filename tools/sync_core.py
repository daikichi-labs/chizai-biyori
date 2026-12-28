"""Copy a reviewed DLE checkout and its tests. Normal builds need no network."""

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "vendor" / "dle"
FILES = ("learning-core.js", "learning-core.test.js")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument(
        "--commit", help="Reviewed commit when using an archive instead of a checkout"
    )
    args = parser.parse_args()
    files = {name: (args.checkout / name).read_bytes() for name in FILES}
    commit = (
        args.commit
        or subprocess.check_output(
            ["git", "-C", str(args.checkout), "rev-parse", "HEAD"], text=True
        ).strip()
    )
    if not re.fullmatch("[0-9a-f]{40}", commit):
        parser.error("Expected a full DLE commit SHA")
    if not args.commit:
        for name, data in files.items():
            original = subprocess.check_output(
                ["git", "-C", str(args.checkout), "show", f"{commit}:{name}"]
            )
            if data != original:
                parser.error(f"Uncommitted DLE changes in {name}")
    pin = {
        "source": "https://github.com/daikichi-labs/daikichi-learning-engine",
        "commit": commit,
        "sha256": {key: hashlib.sha256(data).hexdigest() for key, data in files.items()},
    }
    DEST.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (DEST / name).write_bytes(data)
    (DEST / "source.json").write_text(json.dumps(pin, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
