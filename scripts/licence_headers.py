#!/usr/bin/env python3
# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Every source file starts by saying whose it is and its licence, after any
``#!``, so both stay with a file that's copied out on its own.

    python3 scripts/licence_headers.py            # lists the files that don't
    python3 scripts/licence_headers.py --fix      # adds it to them

Give it paths to look at only those, as the commit hook does. Files that can't
hold a comment, or that aren't code, are left alone. So is one that starts with
somebody else's notice: it was copied in, and theirs has to stay.
"""

import subprocess
import sys
from pathlib import Path

COPYRIGHT = "SPDX-FileCopyrightText:"
LICENCE = "SPDX-License-Identifier:"
NOTICE = (
    f"{COPYRIGHT} 2026 Desktop Technologies Limited",
    f"{LICENCE} AGPL-3.0-or-later",
)
HASH = {".py", ".sh", ".mako", ".podspec", "Dockerfile"}
SLASHES = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".kt", ".swift", ".gradle"}


def marker(path: Path) -> str | None:
    """What starts a comment in it."""
    kind = path.suffix or path.name
    return "#" if kind in HASH else "//" if kind in SLASHES else None


def fixed(text: str, comment: str) -> str:
    """The text with its notice, or the same text when it has one."""
    shebang = ""
    if text.startswith("#!"):
        shebang, _, text = text.partition("\n")
        shebang += "\n"
    first, second = (text.split("\n", 2) + ["", ""])[:2]
    if not (
        first.startswith(f"{comment} {COPYRIGHT}")
        and second.startswith(f"{comment} {LICENCE}")
    ):
        notice = "".join(f"{comment} {line}\n" for line in NOTICE)
        text = f"{notice}\n{text.lstrip()}" if text.strip() else notice
    return shebang + text


def main(args: list[str]) -> int:
    fix = "--fix" in args
    names = [a for a in args if a != "--fix"]
    if not names:
        root = Path(__file__).resolve().parent.parent
        listed = subprocess.run(
            ["git", "ls-files", "-z"],
            cwd=root,
            check=True,
            capture_output=True,
            text=True,
        )
        names = [str(root / name) for name in listed.stdout.split("\0") if name]

    missing = 0
    for name in names:
        path = Path(name)
        comment = marker(path)
        if comment is None or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        if (new := fixed(text, comment)) != text:
            missing += 1
            if fix:
                path.write_text(new, encoding="utf-8")
            print(f"{'added' if fix else 'missing'}: {name}")
    if missing and not fix:
        print(
            f"\n{missing} without a notice. Run: python3 scripts/licence_headers.py --fix"
        )
    return 1 if missing and not fix else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
