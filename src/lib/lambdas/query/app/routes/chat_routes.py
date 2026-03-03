"""Chat-related API routes."""

from aws_lambda_powertools import Logger
from aws_lambda_powertools.event_handler import APIGatewayRestResolver

from app.models.openai_models import ChatCompletionRequest, ChatCompletionResponse
from app.services.rag_service import create_chat_completion


def register_chat_routes(app: APIGatewayRestResolver, logger: Logger):
    """Register all chat related routes.

    Args:
        app: The APIGatewayRestResolver instance
        logger: The Lambda Powertools logger
    """

    @app.post("/v1/chat/completions")
    def create_completion(event: ChatCompletionRequest) -> ChatCompletionResponse:
        """Endpoint to create a new chat completion."""
        return create_chat_completion(logger, event)
