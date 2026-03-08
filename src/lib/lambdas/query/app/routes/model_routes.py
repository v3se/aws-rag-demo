from app.models.openai_models import ModelListResponse, ModelObject
from app.utils.model_config import MODEL_LIST
from fastapi import APIRouter, HTTPException

router = APIRouter()


@router.get("/v1/models", response_model=ModelListResponse)
def list_models() -> ModelListResponse:
    return ModelListResponse(data=MODEL_LIST)


@router.get("/v1/models/{model_id}", response_model=ModelObject)
def retrieve_model(model_id: str) -> ModelObject:
    model = next((m for m in MODEL_LIST if m.id == model_id), None)
    if model is None:
        raise HTTPException(status_code=404, detail=f"Model '{model_id}' not found")
    return model
