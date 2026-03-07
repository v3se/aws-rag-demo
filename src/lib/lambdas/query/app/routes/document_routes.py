from fastapi import APIRouter, Request

from app.models.document_models import (
    DocumentListResponse,
    DocumentUploadRequest,
    DocumentUploadResponse,
)
from app.services import document_service

router = APIRouter()


def get_current_user_id(request: Request) -> str:
    return request.headers.get("authorization", "anonymous")


@router.post("/v1/documents", response_model=DocumentUploadResponse)
def create_upload_url(req: DocumentUploadRequest, request: Request) -> DocumentUploadResponse:
    owner = get_current_user_id(request)
    return document_service.create_presigned_upload_url(req, owner)


@router.get("/v1/documents", response_model=DocumentListResponse)
def list_documents(request: Request) -> DocumentListResponse:
    owner = get_current_user_id(request)
    return document_service.list_documents(owner)
