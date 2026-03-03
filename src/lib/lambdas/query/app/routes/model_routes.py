"""Model-related API routes."""

from aws_lambda_powertools import Logger
from aws_lambda_powertools.event_handler import APIGatewayRestResolver

from app.models.openai_models import ModelListResponse, ModelObject
from app.utils.model_config import MODEL_LIST


def register_model_routes(app: APIGatewayRestResolver, logger: Logger):
    """Register all Model related routes.

    Args:
        app: The APIGatewayRestResolver instance
        logger: The Lambda Powertools logger
    """

    @app.get("/v1/models")
    def create_model_list() -> ModelListResponse:
        """Endpoint to return a list of available models."""
        return ModelListResponse(data=MODEL_LIST)

    @app.get("/v1/models/{model}")
    def retrieve_model(model) -> ModelObject:
        """Endpoint to return a specific model."""
        return MODEL_LIST[model]
