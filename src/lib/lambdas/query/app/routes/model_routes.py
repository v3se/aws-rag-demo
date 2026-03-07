from fastapi import APIRouter

from app.models.openai_models import ModelListResponse, ModelObject
from app.utils.model_config import MODEL_LIST

router = APIRouter()


@router.get("/v1/models", response_model=ModelListResponse)
def list_models() -> ModelListResponse:
    return ModelListResponse(data=MODEL_LIST)


@router.get("/v1/models/{model_id}", response_model=ModelObject)
def retrieve_model(model_id: str) -> ModelObject:
    return MODEL_LIST[model_id]
