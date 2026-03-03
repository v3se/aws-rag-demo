from aws_lambda_powertools import Logger
from aws_lambda_powertools.event_handler import APIGatewayRestResolver

from app.models.document_models import (
    DocumentListResponse,
    DocumentUploadRequest,
    DocumentUploadResponse,
)
from app.services import document_service


# TODO: replace with real auth helper
def get_current_user_id(app: APIGatewayRestResolver) -> str:
    # This is a placeholder; verify a JWT or Cognito token in headers
    # and return the associated user ID.
    return app.current_event.headers.get("Authorization", "anonymous")


def register_document_routes(app: APIGatewayRestResolver, logger: Logger):
    """Register document/file related endpoints."""

    @app.post("/v1/documents")
    def create_upload_url(req: DocumentUploadRequest) -> DocumentUploadResponse:
        owner = get_current_user_id(app)
        logger.info(f"Presigned URL requested by {owner} for {req.filename}")
        return document_service.create_presigned_upload_url(req, owner)

    @app.get("/v1/documents")
    def list_documents() -> DocumentListResponse:
        owner = get_current_user_id(app)
        logger.info(f"Listing documents for {owner}")
        return document_service.list_documents(owner)
