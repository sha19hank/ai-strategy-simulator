"""Legacy evaluation entry point (kept for backward compatibility).

Historically this imported `version1.env.v1_wrappers`, which no longer exists
in the repository. Canonical evaluation lives in:

    python version1/agents/eval_tournament.py

This wrapper redirects to that script so historical invocations remain valid.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


def main(argv: list[str] | None = None) -> int:
    eval_py = Path(__file__).resolve().parent / "eval_tournament.py"
    cmd = [sys.executable, str(eval_py)]
    cmd.extend(sys.argv[1:] if argv is None else argv)
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
