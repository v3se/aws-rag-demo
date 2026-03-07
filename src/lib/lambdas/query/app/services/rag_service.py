import json
import os
import time
import uuid

import boto3
from aws_lambda_powertools import Logger
from app.models.openai_models import (
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatMessage,
    Choice,
    Citation,
    Usage,
)

logger = Logger()

bedrock = boto3.client("bedrock-agent-runtime")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID", "")
MODEL_ARN = os.environ.get("MODEL_ARN", "")


def create_chat_completion(event: ChatCompletionRequest) -> ChatCompletionResponse:
    """Create a non-streaming chat completion using the RAG system."""
    logger.info(f"Received chat completion request: {event}")

    kb_query_response = _query_knowledge_base(event.messages[-1].content)
    logger.info(f"Knowledge base response: {kb_query_response}")
    citations = _get_citations(kb_query_response)

    response_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"
    created = int(time.time())

    choice = Choice(
        index=0,
        message=ChatMessage(role="assistant", content=kb_query_response["output"]["text"]),
        finish_reason="stop",
    )

    return ChatCompletionResponse(
        id=response_id,
        created=created,
        model=event.model,
        choices=[choice],
        usage=Usage(prompt_tokens=0, completion_tokens=0, total_tokens=0),
        citations=citations,
    )


def stream_chat_completion(event: ChatCompletionRequest):
    """Stream chat completion as SSE chunks using retrieve_and_generate_stream."""
    logger.info(f"Received streaming chat completion request: {event}")

    response = bedrock.retrieve_and_generate_stream(
        input={"text": event.messages[-1].content},
        retrieveAndGenerateConfiguration={
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": {
                "knowledgeBaseId": KNOWLEDGE_BASE_ID,
                "modelArn": MODEL_ARN,
            },
        },
    )

    for chunk in response.get("stream", []):
        if "output" in chunk:
            text = chunk["output"].get("text", "")
            if text:
                data = {
                    "choices": [{"delta": {"content": text}, "index": 0, "finish_reason": None}]
                }
                yield f"data: {json.dumps(data)}\n\n"

    yield "data: [DONE]\n\n"


def _query_knowledge_base(query: str):
    """Query the Bedrock knowledge base and return relevant documents."""
    response = bedrock.retrieve_and_generate(
        input={"text": query},
        retrieveAndGenerateConfiguration={
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": {
                "knowledgeBaseId": KNOWLEDGE_BASE_ID,
                "modelArn": MODEL_ARN,
            },
        },
    )
    return response


def _get_citations(response) -> list[Citation]:
    """Parse the Bedrock response and convert it to our ChatCompletionResponse model."""
    citations: list[Citation] = []
    for citation in response.get("citations", []):
        text = citation["generatedResponsePart"]["textResponsePart"]["text"]
        for ref in citation.get("retrievedReferences", []):
            source = ref.get("location", {}).get("s3Location", {}).get("uri", "")
            citations.append(Citation(text=text, source=source))
    return citations
