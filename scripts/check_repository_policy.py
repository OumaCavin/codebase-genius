#!/usr/bin/env python3
"""Repository policy checks.

These checks enforce the conventions this repository is built on:

* every commit is authored by ``OumaCavin <cavin.otieno012@gmail.com>``
* every commit subject follows ``<type>(<scope>): <description>``
* no file contains the strings ``MiniMax`` or ``MiniMax Agent``
* no file contains Chinese characters
* no file uses the retired purple gradient palette

Run it locally with ``python scripts/check_repository_policy.py`` and from the
CI workflow.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

EXPECTED_NAME = "OumaCavin"
EXPECTED_EMAIL = "cavin.otieno012@gmail.com"

FORBIDDEN_TERMS = ("minimax",)

CJK_PATTERN = re.compile(r"[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]")

FORBIDDEN_COLORS = ("#667eea", "#764ba2", "#8b5cf6", "#a855f7", "#7c3aed", "violet")

CONVENTIONAL_PATTERN = re.compile(
    r"^(feat|fix|docs|chore|build|ci|refactor|test|perf|style|revert)"
    r"(\([a-z0-9._/-]+\))?: .+"
)

# Binary and generated files that are never inspected.
SKIPPED_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".ico", ".pdf", ".zip", ".woff", ".woff2"}


def run_git(*arguments: str) -> str:
    return subprocess.check_output(
        ["git", *arguments], cwd=REPO_ROOT, text=True, stderr=subprocess.DEVNULL
    )


def tracked_files() -> list[Path]:
    listing = run_git("ls-files", "-z").split("\0")
    return [REPO_ROOT / name for name in listing if name]


def check_content() -> list[str]:
    """Return a list of policy violations found in the tracked files."""
    failures: list[str] = []

    for path in tracked_files():
        if not path.is_file() or path.suffix.lower() in SKIPPED_SUFFIXES:
            continue
        # This file lists the forbidden terms so it has to define them.
        if path.resolve() == Path(__file__).resolve():
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue

        relative = path.relative_to(REPO_ROOT)

        lowered = text.lower()
        for term in FORBIDDEN_TERMS:
            if term in lowered:
                failures.append(f"{relative}: contains the forbidden term '{term}'")

        match = CJK_PATTERN.search(text)
        if match:
            failures.append(
                f"{relative}: contains the Chinese character '{match.group(0)}' "
                f"(U+{ord(match.group(0)):04X})"
            )

        for color in FORBIDDEN_COLORS:
            if color in lowered:
                failures.append(f"{relative}: uses the retired accent colour '{color}'")

    return failures


def check_history() -> list[str]:
    """Return a list of policy violations found in the commit history."""
    failures: list[str] = []

    raw = run_git("log", "--pretty=format:%H%x1f%an%x1f%ae%x1f%s")
    for line in raw.splitlines():
        if not line:
            continue
        commit, author, email, subject = line.split("\x1f", 3)

        if author != EXPECTED_NAME:
            failures.append(f"{commit[:8]}: author is '{author}', expected '{EXPECTED_NAME}'")
        if email.lower() != EXPECTED_EMAIL:
            failures.append(f"{commit[:8]}: email is '{email}', expected '{EXPECTED_EMAIL}'")
        if not CONVENTIONAL_PATTERN.match(subject):
            failures.append(
                f"{commit[:8]}: subject '{subject}' does not follow "
                "'<type>(<scope>): <description>'"
            )

    return failures


def main() -> int:
    content_failures = check_content()
    history_failures = check_history()
    failures = content_failures + history_failures

    if failures:
        print("Repository policy violations found:\n")
        for failure in failures:
            print(f"  - {failure}")
        print(f"\n{len(failures)} violation(s) found.")
        return 1

    file_count = len(tracked_files())
    commit_count = int(run_git("rev-list", "--count", "HEAD").strip() or 0)
    print(
        f"Repository policy checks passed: {file_count} files and "
        f"{commit_count} commits comply."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())