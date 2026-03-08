#!/usr/bin/env python3
"""Launch uvicorn with env vars from env.json injected into the process environment."""
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent

env_file = ROOT / "env.json"
if not env_file.exists():
    print("ERROR: env.json not found. Copy env.json.example and fill in your values.")
    sys.exit(1)

env_data = json.loads(env_file.read_text())
if not env_data:
    print("ERROR: env.json is empty.")
    sys.exit(1)

overrides = list(env_data.values())[0]
env = {**os.environ, **overrides}

# Validate critical vars up front so you get a clear error, not a 500
for key in ("KNOWLEDGE_BASE_ID", "DATA_SOURCE_ID", "DOCUMENT_BUCKET", "MODEL_ARN"):
    if not env.get(key):
        print(f"ERROR: {key} is not set in env.json")
        sys.exit(1)

venv_python = ROOT / "src/lib/lambdas/query/app/.venv/bin/python"
cmd = [
    str(venv_python),
    "-m", "uvicorn", "app.main:app",
    "--host", "0.0.0.0",
    "--port", "8080",
    "--reload",
    "--reload-dir", str(ROOT / "src/lib/lambdas/query/app"),
    "--app-dir", str(ROOT / "src/lib/lambdas/query"),
]

print(f"Starting API with DOCUMENT_BUCKET={env['DOCUMENT_BUCKET']}")
sys.exit(subprocess.run(cmd, env=env).returncode)
