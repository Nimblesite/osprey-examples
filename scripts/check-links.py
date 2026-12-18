#!/usr/bin/env python3
"""Every relative link in tracked Markdown must reach a file. `--fix-from DIR` rewrites links that only resolve in an osprey checkout."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OSPREY = "https://github.com/Nimblesite/osprey/blob/main/"
LINK = re.compile(r"(\]\(|(?:href|src)=\")(?!https?:|mailto:|#)([^)\"\s#]+)")
UPSTREAM = "|".join(
    ("window_size", "url_launcher", "go_router", "collection", "logging", "meta", "plugin_platform_interface")
    + ("url_launcher_platform_interface", "adaptive_breakpoints", "adaptive_navigation")
)
VENDORED = re.compile(
    rf"/(?:LICENSES|third_party)/|^src/osprey/packages/(?:{UPSTREAM})/(?:README|CHANGELOG)\.md$",
)
"""Upstream READMEs, kept byte-identical: verify-vendored-upstreams.mjs checks them instead."""


def documents() -> list[Path]:
    listed = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "*.md"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return [ROOT / name for name in listed.splitlines() if not VENDORED.search(name) and (ROOT / name).is_file()]


def broken(document: Path) -> list[str]:
    return [target for _, target in LINK.findall(document.read_text(encoding="utf-8")) if not (document.parent / target).exists()]


def rewrite(document: Path, osprey: Path) -> None:
    def replace(match: re.Match[str]) -> str:
        path = os.path.relpath((document.parent / match[2]).resolve(), ROOT)
        missing = not (document.parent / match[2]).exists()
        return f"{match[1]}{OSPREY}{path}" if missing and (osprey / path).exists() else match[0]

    document.write_text(LINK.sub(replace, document.read_text(encoding="utf-8")), encoding="utf-8")


def main() -> int:
    if sys.argv[1:2] == ["--fix-from"]:
        for document in documents():
            rewrite(document, Path(sys.argv[2]).resolve())
    problems = [f"{document.relative_to(ROOT)}: {target}" for document in documents() for target in broken(document)]
    print("\n".join(problems) if problems else f"{len(documents())} documents: every relative link resolves")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
