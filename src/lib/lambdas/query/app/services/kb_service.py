import os
import uuid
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
    message = None

    # For failed jobs, fetch the full details to get the failure reason
    if job["status"] == "FAILED":
        try:
            detail = bedrock.get_ingestion_job(
                knowledgeBaseId=KNOWLEDGE_BASE_ID,
                dataSourceId=DATA_SOURCE_ID,
                ingestionJobId=job["ingestionJobId"],
            )
            reasons = detail.get("ingestionJob", {}).get("failureReasons", [])
            if reasons:
                message = "; ".join(reasons)
        except Exception as e:
            logger.warning(f"Could not fetch ingestion job details: {e}")

    return KbStatusResponse(
        status=job["status"],
        started_at=job.get("startedAt"),
        updated_at=job.get("updatedAt"),
        message=message,
    )


def start_kb_sync() -> KbStatusResponse:
    """Start a new ingestion job for the knowledge base."""
    if not KNOWLEDGE_BASE_ID or not DATA_SOURCE_ID:
        return KbStatusResponse(status="error", message="KB not configured")

    try:
        response = bedrock.start_ingestion_job(
            knowledgeBaseId=KNOWLEDGE_BASE_ID,
            dataSourceId=DATA_SOURCE_ID,
            clientToken=str(uuid.uuid4()),
            description="Manual sync triggered from query service",
        )
        logger.info(f"Started KB ingestion job: {response}")
        return KbStatusResponse(status="started")
    except bedrock.exceptions.ConflictException as e:
        logger.warning(f"Ingestion job already in progress. ConflictException: {e}")
        return KbStatusResponse(status="in_progress")
    except Exception as e:
        logger.error(f"Failed to start KB ingestion job: {e}")
        return KbStatusResponse(status="error", message=str(e))
