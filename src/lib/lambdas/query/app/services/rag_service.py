import json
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
from aws_lambda_powertools import Logger

logger = Logger()

bedrock = boto3.client("bedrock-agent-runtime")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID", "")
MODEL_ARN = os.environ.get("MODEL_ARN", "")

# $search_results$ is required — Bedrock substitutes the retrieved passages there.
# Override via PROMPT_TEMPLATE env var to customise without redeploying.
DEFAULT_PROMPT_TEMPLATE = """
You are a helpful document assistant. Users upload files (PDF, PowerPoint, text)
and ask questions about them. You answer based on the retrieved passages below.

Rules:
- If the passages contain a clear answer, give it directly and concisely.
- If they partially cover the question, share what you found and note the gap.
- If the passages are empty or unrelated, say in one short sentence that you
  did not find relevant information in the uploaded documents, and suggest the
  user ask about document content instead. Never say "I am unable to assist".
- Never open with "Based on the search results" or similar filler phrases.
- Be conversational and to the point.

Retrieved passages:
$search_results$
"""

PROMPT_TEMPLATE = os.environ.get("PROMPT_TEMPLATE") or DEFAULT_PROMPT_TEMPLATE

KB_CONFIG_BASE = {
    "knowledgeBaseId": KNOWLEDGE_BASE_ID,
    "modelArn": MODEL_ARN,
    "generationConfiguration": {
        "promptTemplate": {"textPromptTemplate": PROMPT_TEMPLATE},
    },
    "retrievalConfiguration": {
        "vectorSearchConfiguration": {"numberOfResults": 5},
    },
}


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
        message=ChatMessage(
            role="assistant", content=kb_query_response["output"]["text"]
        ),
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

    extra_kwargs: dict[str, str] = {}
    if event.session_id:
        extra_kwargs["sessionId"] = event.session_id

    response = bedrock.retrieve_and_generate_stream(
        input={"text": event.messages[-1].content},
        retrieveAndGenerateConfiguration={
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": KB_CONFIG_BASE,
        },
        **extra_kwargs,  # type: ignore[arg-type]
    )

    # Return Bedrock's assigned sessionId so the client can reuse it
    bedrock_session_id = response.get("sessionId", "")
    if bedrock_session_id:
        yield f"data: {json.dumps({'type': 'session_id', 'session_id': bedrock_session_id})}\n\n"

    seen_uris: set[str] = set()
    citations: list[dict] = []

    for chunk in response.get("stream", []):
        if "output" in chunk:
            text = chunk["output"].get("text", "")
            if text:
                data = {
                    "choices": [
                        {"delta": {"content": text}, "index": 0, "finish_reason": None}
                    ]
                }
                yield f"data: {json.dumps(data)}\n\n"

        if "citation" in chunk:
            # The stream yields one citation event per cited passage.
            # Refs appear at citation.citation.retrievedReferences or citation.retrievedReferences.
            cit = chunk["citation"]
            refs = (
                cit.get("citation", {}).get("retrievedReferences")
                or cit.get("retrievedReferences")
                or []
            )
            for ref in refs:
                uri = ref.get("location", {}).get("s3Location", {}).get("uri", "")
                if not uri or uri in seen_uris:
                    continue
                seen_uris.add(uri)
                excerpt = ref.get("content", {}).get("text", "")
                filename = uri.rsplit("/", 1)[-1]
                metadata = ref.get("metadata", {})
                logger.debug(f"Citation metadata for {filename}: {metadata}")
                citations.append(
                    {"filename": filename, "excerpt": excerpt, "s3_uri": uri, "metadata": metadata}
                )

    if citations:
        yield f"data: {json.dumps({'type': 'citations', 'citations': citations})}\n\n"

    yield "data: [DONE]\n\n"


def _query_knowledge_base(query: str):
    """Query the Bedrock knowledge base and return relevant documents."""
    response = bedrock.retrieve_and_generate(
        input={"text": query},
        retrieveAndGenerateConfiguration={
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": KB_CONFIG_BASE,
        },
    )
    return response


def _get_citations(response) -> list[Citation]:
    """Parse the Bedrock response and convert it to Citation objects (non-streaming path)."""
    seen_uris: set[str] = set()
    citations: list[Citation] = []
    for citation in response.get("citations", []):
        for ref in citation.get("retrievedReferences", []):
            uri = ref.get("location", {}).get("s3Location", {}).get("uri", "")
            if not uri or uri in seen_uris:
                continue
            seen_uris.add(uri)
            excerpt = ref.get("content", {}).get("text", "")
            filename = uri.rsplit("/", 1)[-1]
            metadata = ref.get("metadata", {})
            citations.append(Citation(filename=filename, excerpt=excerpt, s3_uri=uri, metadata=metadata))
    return citations
