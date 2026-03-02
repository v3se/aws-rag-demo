from aws_lambda_powertools import Logger, Tracer
from aws_lambda_powertools.event_handler import APIGatewayRestResolver
from aws_lambda_powertools.utilities.typing import LambdaContext

from lib.lambdas.query.app.models.misc_models import HealthResponse
from lib.lambdas.query.app.routes.chat_routes import register_chat_routes
from lib.lambdas.query.app.routes.document_routes import register_document_routes
from lib.lambdas.query.app.routes.model_routes import register_model_routes

logger = Logger()
tracer = Tracer()

app = APIGatewayRestResolver(enable_validation=True)


@app.get("/health")
def health_check() -> HealthResponse:
    """Health check endpoint."""
    logger.info("Health check requested")
    return HealthResponse(status="healthy")


# Register route modules
register_chat_routes(app, logger)
register_document_routes(app, logger)
register_model_routes(app, logger)


@logger.inject_lambda_context
@tracer.capture_lambda_handler
def handler(event: dict, context: LambdaContext) -> dict:
    """Lambda handler with Powertools integration."""
    return app.resolve(event, context)
