#!/usr/bin/env python3
"""Export the OpenAPI spec from the FastAPI app to openapi.json."""
import json
import sys
from pathlib import Path

# Add the app to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent / "src/lib/lambdas/query"))

from app.main import app

spec = app.openapi()
out = Path(__file__).parent.parent / "openapi.json"
out.write_text(json.dumps(spec, indent=2) + "\n")
print(f"OpenAPI spec written to {out.name}")
