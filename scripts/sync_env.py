#!/usr/bin/env python3
"""Fetch CloudFormation stack outputs and update .env for local development."""

import argparse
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

    # Read existing .env to preserve AWS credentials
    env_file = ROOT / ".env"
    existing = {}
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key, _, value = line.partition("=")
            if key:
                existing[key.strip()] = value.strip()

    # Update with fresh stack outputs
    existing["KNOWLEDGE_BASE_ID"] = kb_id
    existing["DATA_SOURCE_ID"] = data_source_id
    existing["DOCUMENT_BUCKET"] = doc_bucket
    existing["MODEL_ARN"] = model_arn
    existing.setdefault("AWS_DEFAULT_REGION", args.region)
    existing.setdefault("AWS_ACCESS_KEY_ID", "")
    existing.setdefault("AWS_SECRET_ACCESS_KEY", "")

    lines = [
        "# AWS credentials",
        f"AWS_ACCESS_KEY_ID={existing['AWS_ACCESS_KEY_ID']}",
        f"AWS_SECRET_ACCESS_KEY={existing['AWS_SECRET_ACCESS_KEY']}",
        f"AWS_DEFAULT_REGION={existing['AWS_DEFAULT_REGION']}",
        "",
        "# Bedrock Knowledge Base",
        f"KNOWLEDGE_BASE_ID={kb_id}",
        f"DATA_SOURCE_ID={data_source_id}",
        f"DOCUMENT_BUCKET={doc_bucket}",
        f"MODEL_ARN={model_arn}",
    ]
    env_file.write_text("\n".join(lines) + "\n")

    print(".env updated:")
    print(f"  KNOWLEDGE_BASE_ID = {kb_id}")
    print(f"  DATA_SOURCE_ID = {data_source_id}")
    print(f"  DOCUMENT_BUCKET = {doc_bucket}")
    print(f"  MODEL_ARN = {model_arn}")


if __name__ == "__main__":
    main()
