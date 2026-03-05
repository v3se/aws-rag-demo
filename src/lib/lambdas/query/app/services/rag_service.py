import os
import time
import uuid

import boto3
from app.models.openai_models import (
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatMessage,
    Choice,
    Citation,
    Usage,
)

bedrock = boto3.client("bedrock-agent-runtime")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID", "")


def create_chat_completion(
    logger, event: ChatCompletionRequest
) -> ChatCompletionResponse:
    """Create a chat completion using the RAG system."""
    logger.info(f"Received chat completion request: {event}")

    kb_query_response = _query_knowledge_base(event.messages[-1].content)
    logger.info(f"Knowledge base response: {kb_query_response}")
    citations = _get_citations(kb_query_response)

    response_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"
    created = int(time.time())

    model = event.model

    answer_text = kb_query_response["output"]["text"]  # from agent

    choice = Choice(
        index=0,
        message=ChatMessage(role="assistant", content=answer_text),
        finish_reason="stop",
    )

    choices = [choice]

    # Placeholder
    usage = Usage(
        prompt_tokens=0,
        completion_tokens=0,
        total_tokens=0,
    )

    response = ChatCompletionResponse(
        id=response_id,
        created=created,
        model=model,
        choices=choices,
        usage=usage,
        citations=citations,
    )

    return response


def _query_knowledge_base(query: str):
    """Query the Bedrock knowledge base and return relevant documents."""
    response = bedrock.retrieve_and_generate(
        input={"text": query},
        retrieveAndGenerateConfiguration={
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": {
                "knowledgeBaseId": KNOWLEDGE_BASE_ID,
                "modelArn": "arn:aws:bedrock:eu-north-1::foundation-model/anthropic.claude-haiku-4-5-20251001-v1:0",
            },
        },
    )
    return response


def _get_citations(response) -> list[Citation]:
    """Parse the Bedrock response and convert it to our ChatCompletionResponse model."""
    citations: list[Citation] = []
    for citation in response.get("citations", []):
        citations.append(
            Citation(
                text=citation["generatedResponsePart"]["textResponsePart"]["text"],
                source=citation["generatedResponsePart"]["location"]["s3Location"][
                    "uri"
                ],
            )
        )
    return citations
