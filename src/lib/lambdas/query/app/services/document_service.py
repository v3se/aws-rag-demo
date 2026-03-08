import logging
import os
import uuid

import boto3
from app.models.document_models import (
    DocumentListResponse,
    DocumentMetadata,
    DocumentUploadRequest,
    DocumentUploadResponse,
)
from botocore.config import Config

logger = logging.getLogger()
logger.setLevel(logging.INFO)

_region = os.environ.get("AWS_REGION", "eu-north-1")
s3 = boto3.client(
    "s3",
    region_name=_region,
    endpoint_url=f"https://s3.{_region}.amazonaws.com",
    config=Config(signature_version="s3v4"),
)
BUCKET = os.environ.get("DOCUMENT_BUCKET", "")


def create_presigned_upload_url(
    request: DocumentUploadRequest, owner_id: str
) -> DocumentUploadResponse:
    """Generate an S3 presigned POST and return metadata to the client."""

    key = f"{owner_id}/{uuid.uuid4()}/{request.filename}"

    # These are enforced server-side by S3 — the upload is rejected if violated.
    # Consider:
    #   - ["starts-with", "$Content-Type", "application/"]  — restrict MIME types
    #   - ["eq", "$Content-Type", "application/pdf"]  — exact MIME type match
    conditions = [
        ["content-length-range", 1, 50 * 1024 * 1024],  # 1 byte to 50MB
    ]

    presigned = s3.generate_presigned_post(
        Bucket=BUCKET,
        Key=key,
        Conditions=conditions,
        ExpiresIn=30,
    )

    return DocumentUploadResponse(
        status="ok",
        upload_url=presigned["url"],
        upload_fields=presigned["fields"],
        document_id=key,
    )


def list_documents(owner_id: str) -> DocumentListResponse:
    """Return documents owned by `owner_id`.

    This implementation simply lists objects under the owner's prefix in S3;
    a production system would keep DynamoDB metadata for faster queries and
    filtering.
    """

    prefix = f"{owner_id}/"
    result = s3.list_objects_v2(Bucket=BUCKET, Prefix=prefix)
    docs: list[DocumentMetadata] = []
    for obj in result.get("Contents", []):
        if "Key" not in obj or "LastModified" not in obj:
            continue
        docs.append(
            DocumentMetadata(
                id=obj["Key"],
                filename=obj["Key"].split("/")[-1],
                s3_key=obj["Key"],
                owner_id=owner_id,
                created_at=obj["LastModified"],
                size_bytes=obj.get("Size"),
            )
        )
    return DocumentListResponse(documents=docs)


def delete_document(document_id: str) -> dict:
    """Permanently delete all versions of an object from a versioned bucket.

    A plain delete_object() on a versioned bucket only inserts a delete marker,
    leaving the object (and its versions) in place. Bedrock's KB sync may fail
    when it encounters a delete marker instead of a permanently removed object.
    Deleting all versions and markers ensures a clean removal.
    """
    try:
        versions_resp = s3.list_object_versions(Bucket=BUCKET, Prefix=document_id)
        objects_to_delete = [
            {"Key": v["Key"], "VersionId": v["VersionId"]}
            for v in versions_resp.get("Versions", [])
            if v["Key"] == document_id
        ] + [
            {"Key": m["Key"], "VersionId": m["VersionId"]}
            for m in versions_resp.get("DeleteMarkers", [])
            if m["Key"] == document_id
        ]
        if objects_to_delete:
            s3.delete_objects(Bucket=BUCKET, Delete={"Objects": objects_to_delete})
        else:
            # Fallback: bucket may not be versioned in a local/test environment
            s3.delete_object(Bucket=BUCKET, Key=document_id)
    except Exception as e:
        logger.error(f"Error deleting document {document_id}: {str(e)}")
        raise
    return {"status": "deleted"}
