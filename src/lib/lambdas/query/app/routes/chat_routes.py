from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from app.models.openai_models import ChatCompletionRequest, ChatCompletionResponse
from app.services.rag_service import create_chat_completion, stream_chat_completion

router = APIRouter()


@router.post("/v1/chat/completions")
def create_completion(event: ChatCompletionRequest) -> ChatCompletionResponse:
    if event.stream:
        return StreamingResponse(
            stream_chat_completion(event),
            media_type="text/event-stream",
        )
    return create_chat_completion(event)
