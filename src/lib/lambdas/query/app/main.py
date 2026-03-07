import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models.misc_models import HealthResponse
from app.routes.chat_routes import router as chat_router
from app.routes.document_routes import router as document_router
from app.routes.model_routes import router as model_router

app = FastAPI(title="RAG Query API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ALLOW_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat_router)
app.include_router(document_router)
app.include_router(model_router)


@app.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(status="healthy")
