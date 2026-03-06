import logging
import os

import boto3

logger = logging.getLogger()

bedrock_client = boto3.client("bedrock-agent")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID")
DATA_SOURCE_ID = os.environ.get("DATA_SOURCE_ID")


def handler(event, context):
    """Lambda handler for KB sync."""

    for record in event.get("Records", []):
        key = record.get("s3", {}).get("object", {}).get("key")
        logger.info(f"New s3 object uploaded: {key}, starting KB ingestion job")
        try:
            sequencer = record["s3"]["object"]["sequencer"]
            response = bedrock_client.start_ingestion_job(
                knowledgeBaseId=KNOWLEDGE_BASE_ID,
                dataSourceId=DATA_SOURCE_ID,
                clientToken=sequencer,  # Use S3 event's sequencer for idempotency
                description=f"Ingestion job for s3 object: {key}",
            )

            logger.info(f"Started ingestion job for {key}, response: {response}")

        except bedrock_client.exceptions.ConflictException as e:
            logger.warning(f"Ingestion job already in progress for {key}: {str(e)}")
            continue

        except Exception as e:
            logger.error(f"Error starting ingestion job for {key}: {str(e)}")
            continue
    return {"status": "KB sync triggered"}
