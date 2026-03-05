from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class DocumentUploadRequest(BaseModel):
    """Schema used when a client asks for an upload."""

    filename: str = Field(..., description="Original filename provided by the user")
    content_type: Optional[str] = Field(
        None,
        description="MIME type of the file; used when generating a presigned URL so the client can set the correct Content-Type header.",
    )


class DocumentUploadResponse(BaseModel):
    """Response schema when returning a presigned POST for upload."""

    status: Literal["ok", "error"]
    upload_url: Optional[str] = Field(
        None, description="The presigned POST URL the client submits to."
    )
    upload_fields: Optional[dict] = Field(
        None, description="Form fields the client must include in the multipart POST."
    )
    document_id: Optional[str] = Field(
        None,
        description="An opaque ID representing the uploaded document; clients can use this to refer to the document in future requests.",
    )


class DocumentMetadata(BaseModel):
    """Metadata about an uploaded document."""

    id: str = Field(..., description="Unique identifier for the document")
    filename: str = Field(..., description="Original filename provided by the user")
    s3_key: str = Field(..., description="The S3 key where the document is stored")
    owner_id: str = Field(..., description="ID of the user who owns this document")
    created_at: datetime = Field(
        ..., description="Timestamp when the document was uploaded"
    )
    size_bytes: Optional[int] = Field(
        None, description="Size of the document in bytes (if available)"
    )


class DocumentListResponse(BaseModel):
    """Response schema for listing documents."""

    documents: List[DocumentMetadata] = Field(
        ..., description="List of documents owned by the user"
    )
