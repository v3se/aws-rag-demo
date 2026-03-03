import os
import uuid

import boto3
from botocore.config import Config
from app.models.document_models import (
    DocumentListResponse,
    DocumentMetadata,
    DocumentUploadRequest,
    DocumentUploadResponse,
)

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
    """Generate an S3 presigned URL and return metadata to the client."""

    key = f"{owner_id}/{uuid.uuid4()}/{request.filename}"
    params = {"Bucket": BUCKET, "Key": key}
    if request.content_type:
        params["ContentType"] = request.content_type

    url = s3.generate_presigned_url(
        ClientMethod="put_object", Params=params, ExpiresIn=900
    )

    # Optionally record metadata in a database here.
    return DocumentUploadResponse(status="ok", upload_url=url, document_id=key)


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
