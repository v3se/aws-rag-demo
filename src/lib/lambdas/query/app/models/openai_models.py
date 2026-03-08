from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatCompletionRequest(BaseModel):
    model: str
    messages: list[ChatMessage]
    temperature: Optional[float] = 0.7
    max_tokens: Optional[int] = None
    stream: Optional[bool] = False
    session_id: Optional[str] = None


class Choice(BaseModel):
    index: int
    message: ChatMessage
    finish_reason: str


class Usage(BaseModel):
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int


class Citation(BaseModel):
    filename: str
    excerpt: str
    s3_uri: str
    metadata: Optional[dict] = None


class ChatCompletionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)
    id: str
    object_type: str = Field(alias="object", default="chat.completion")
    created: int
    model: str
    choices: list[Choice]
    usage: Usage
    citations: Optional[list[Citation]] = None
    session_id: Optional[str] = None


class ModelObject(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)
    id: str
    object_type: str = Field(alias="object", default="model")
    created: int = 1686935002
    owned_by: str = ""


class ModelListResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)
    object_type: str = Field(alias="object", default="list")
    data: list[ModelObject]
