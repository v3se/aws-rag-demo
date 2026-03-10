from app.models.document_models import (
    DocumentListResponse,
    DocumentUploadRequest,
    DocumentUploadResponse,
)
from app.services import document_service, kb_service
from app.services.kb_service import KbStatusResponse
from fastapi import APIRouter, Request

router = APIRouter()


def get_current_user_id(request: Request) -> str:
    return request.headers.get("authorization", "anonymous")


@router.post("/v1/documents", response_model=DocumentUploadResponse)
def create_upload_url(
    req: DocumentUploadRequest, request: Request
) -> DocumentUploadResponse:
    owner = get_current_user_id(request)
    return document_service.create_presigned_upload_url(req, owner)


@router.get("/v1/documents", response_model=DocumentListResponse)
def list_documents(request: Request) -> DocumentListResponse:
    owner = get_current_user_id(request)
    return document_service.list_documents(owner)


@router.delete("/v1/documents/{document_id:path}")
def delete_document(document_id: str, request: Request) -> dict:
    # In a real application, you'd check that the user owns the document before allowing deletion.
    return document_service.delete_document(document_id)


@router.get("/v1/kb/status", response_model=KbStatusResponse)
def get_kb_status() -> KbStatusResponse:
    return kb_service.get_kb_status()


@router.post("/v1/kb/sync", response_model=KbStatusResponse)
def start_kb_sync() -> KbStatusResponse:
    return kb_service.start_kb_sync()
