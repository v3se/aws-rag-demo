import os
from datetime import datetime
from typing import Optional

import boto3
from aws_lambda_powertools import Logger
from pydantic import BaseModel

logger = Logger()

bedrock = boto3.client("bedrock-agent")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID", "")
DATA_SOURCE_ID = os.environ.get("DATA_SOURCE_ID", "")


class KbStatusResponse(BaseModel):
    status: str
    started_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    message: Optional[str] = None


def get_kb_status() -> KbStatusResponse:
    """Return the status of the most recent ingestion job for this knowledge base."""
    if not KNOWLEDGE_BASE_ID or not DATA_SOURCE_ID:
        return KbStatusResponse(status="unknown", message="KB not configured")

    resp = bedrock.list_ingestion_jobs(
        knowledgeBaseId=KNOWLEDGE_BASE_ID,
        dataSourceId=DATA_SOURCE_ID,
        sortBy={"attribute": "STARTED_AT", "order": "DESCENDING"},
        maxResults=1,
    )
    jobs = resp.get("ingestionJobSummaries", [])
    if not jobs:
        return KbStatusResponse(status="NONE")

    job = jobs[0]
    return KbStatusResponse(
        status=job["status"],
        started_at=job.get("startedAt"),
        updated_at=job.get("updatedAt"),
    )
