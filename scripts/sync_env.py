#!/usr/bin/env python3
"""Fetch CloudFormation stack outputs and update env.json for local development."""

import argparse
import json
import sys
from pathlib import Path

import boto3

ROOT = Path(__file__).parent.parent


def get_output(outputs: list[dict], key: str) -> str:
    try:
        return next(o["OutputValue"] for o in outputs if o["OutputKey"] == key)
    except StopIteration:
        print(f"ERROR: Output '{key}' not found in stack", file=sys.stderr)
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--env", default="dev")
    parser.add_argument("--region", default="eu-north-1")
    args = parser.parse_args()

    stage = args.env.capitalize()
    cfn = boto3.client("cloudformation", region_name=args.region)
    sts = boto3.client("sts", region_name=args.region)

    kb_stack = f"Application{stage}-KnowledgeBaseStack"
    print(f"Fetching outputs from {kb_stack}...")

    try:
        resp = cfn.describe_stacks(StackName=kb_stack)
    except Exception as e:
        print(f"ERROR: Could not describe stack '{kb_stack}': {e}", file=sys.stderr)
        sys.exit(1)

    outputs = resp["Stacks"][0]["Outputs"]
    kb_id = get_output(outputs, "KnowledgeBaseId")
    doc_bucket = get_output(outputs, "DocumentBucket")
    data_source_id = get_output(outputs, "DataSourceId")
    account = sts.get_caller_identity()["Account"]
    model_arn = (
        f"arn:aws:bedrock:{args.region}:{account}:"
        "inference-profile/eu.anthropic.claude-haiku-4-5-20251001-v1:0"
    )

    env_file = ROOT / "env.json"
    env = json.loads(env_file.read_text())
    key = next(iter(env))  # first (and only) top-level key

    env[key]["KNOWLEDGE_BASE_ID"] = kb_id
    env[key]["DATA_SOURCE_ID"] = data_source_id
    env[key]["DOCUMENT_BUCKET"] = doc_bucket
    env[key]["MODEL_ARN"] = model_arn

    env_file.write_text(json.dumps(env, indent=2) + "\n")

    print("env.json updated:")
    for k, v in env[key].items():
        print(f"  {k} = {v}")


if __name__ == "__main__":
    main()
