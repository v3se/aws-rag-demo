import json
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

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

bedrock_agent = boto3.client("bedrock-agent-runtime")
bedrock_runtime = boto3.client("bedrock-runtime")
KNOWLEDGE_BASE_ID = os.environ.get("KNOWLEDGE_BASE_ID", "")
MODEL_ARN = os.environ.get("MODEL_ARN", "")
NUM_RESULTS = 5

SYSTEM_PROMPT = """You are a helpful document assistant. Users upload files and ask questions about them.

Rules:
1. Always respond in plain, friendly prose. Never refuse. Never say
   anything like "I am unable to assist", "I cannot help", or "I'm sorry, I
   can't". Those phrases are forbidden.
2. If the retrieved passages are empty or unrelated to the question, reply with one
   short sentence saying you didn't find relevant content in the uploaded
   documents and invite the user to ask about something they uploaded.
3. If the retrieved passages contain a clear answer, give it directly and concisely.
4. If the retrieved passages partially cover the question, share what you found and
   note what's missing.
5. Never open with "Based on the search results" or similar filler."""


def _needs_retrieval(query: str) -> bool:
    """Determine whether the query needs retrieval based on simple heuristics."""
    classification_prompt = """Classify the user message as RETRIEVAL or CONVERSATIONAL.
Classify as CONVERSATIONAL only if the message is a greeting, small talk,
or acknowledgment (e.g. "hi", "thanks", "ok", "goodbye").
Everything else is RETRIEVAL.
Output ONE word only."""
    try:
        response = bedrock_runtime.converse(
            modelId=MODEL_ARN,
            system=[{"text": classification_prompt}],
            messages=[{"role": "user", "content": [{"text": query}]}],
            inferenceConfig={"maxTokens": 10},
        )

        output = response.get("output", {})
        message = output.get("message", {})
        content_blocks = message.get("content", [])
        if content_blocks:
            classification = content_blocks[0].get("text", "").strip().upper()
            return classification == "RETRIEVAL"
    except Exception as e:
        logger.error(f"Retrieval classification failed, defaulting to RETRIEVAL: {e}")
    return True


def _retrieve(query: str) -> list:
    """Query the KB vector store and return retrieved chunks."""
    response = bedrock_agent.retrieve(
        knowledgeBaseId=KNOWLEDGE_BASE_ID,
        retrievalQuery={"text": query},
        retrievalConfiguration={
            "vectorSearchConfiguration": {"numberOfResults": NUM_RESULTS}
        },
    )
    return response.get("retrievalResults", [])


def _build_citations(results: list[dict]) -> list[dict]:
    """Deduplicate retrieved chunks by document + page into citation dicts."""
    seen: set[str] = set()
    citations: list[dict] = []
    for result in results:
        uri = result.get("location", {}).get("s3Location", {}).get("uri", "")
        if not uri:
            continue
        metadata = result.get("metadata", {})
        page = metadata.get("x-amz-bedrock-kb-document-page-number")
        dedup_key = f"{uri}:{page}" if page is not None else uri
        if dedup_key in seen:
            continue
        seen.add(dedup_key)
        excerpt = result.get("content", {}).get("text", "")
        filename = uri.rsplit("/", 1)[-1]
        citations.append(
            {
                "filename": filename,
                "excerpt": excerpt,
                "s3_uri": uri,
                "metadata": metadata,
            }
        )
    return citations


def _build_messages(event: ChatCompletionRequest, passages: str) -> tuple:
    """Build the messages array for the Bedrock converse_stream call.

    Includes the system-provided context (retrieved passages) and the
    conversation history from the client.
    """
    system_with_context = SYSTEM_PROMPT
    if passages:
        system_with_context += f"\n\nRetrieved passages:\n{passages}"

    messages = []
    for msg in event.messages:
        messages.append({"role": msg.role, "content": [{"text": msg.content}]})
    return system_with_context, messages


def stream_chat_completion(event: ChatCompletionRequest):
    """Retrieve from KB, then stream LLM response via converse_stream."""
    logger.info("Streaming chat completion request")

    # 1. Classify intent and retrieve in parallel to avoid sequential latency
    query = event.messages[-1].content
    with ThreadPoolExecutor(max_workers=2) as pool:
        classify_future = pool.submit(_needs_retrieval, query)
        retrieve_future = pool.submit(_retrieve, query)

        needs_retrieval = classify_future.result()
        results = retrieve_future.result() if needs_retrieval else []

    if results:
        logger.info(f"Retrieved {len(results)} chunks from KB")
    else:
        logger.info("Skipping retrieval based on query classification")

    # 2. Build citations from retrieved chunks (deduplicated)
    citations = _build_citations(results)

    # 3. Assemble passages text for the prompt
    passages = "\n\n---\n\n".join(r.get("content", {}).get("text", "") for r in results)

    # 4. Build messages and stream via converse_stream
    system_prompt, messages = _build_messages(event, passages)

    response = bedrock_runtime.converse_stream(
        modelId=MODEL_ARN,
        system=[{"text": system_prompt}],
        messages=messages,
    )

    for chunk in response.get("stream", []):
        if "contentBlockDelta" in chunk:
            text = chunk["contentBlockDelta"].get("delta", {}).get("text", "")
            if text:
                data = {
                    "choices": [
                        {"delta": {"content": text}, "index": 0, "finish_reason": None}
                    ]
                }
                yield f"data: {json.dumps(data)}\n\n"

    # 5. Send citations after the text stream completes
    if citations:
        yield f"data: {json.dumps({'type': 'citations', 'citations': citations})}\n\n"

    yield "data: [DONE]\n\n"


def create_chat_completion(event: ChatCompletionRequest) -> ChatCompletionResponse:
    """Create a non-streaming chat completion using the RAG system."""
    logger.info(f"Received chat completion request: {event}")

    query = event.messages[-1].content

    with ThreadPoolExecutor(max_workers=2) as pool:
        classify_future = pool.submit(_needs_retrieval, query)
        retrieve_future = pool.submit(_retrieve, query)

        needs_retrieval = classify_future.result()
        results = retrieve_future.result() if needs_retrieval else []

    if results:
        logger.info(f"Retrieved {len(results)} chunks from KB")
    else:
        logger.info("Skipping retrieval based on query classification")

    citations_dicts = _build_citations(results)
    citations = [
        Citation(
            filename=c["filename"],
            excerpt=c["excerpt"],
            s3_uri=c["s3_uri"],
            metadata=c["metadata"],
        )
        for c in citations_dicts
    ]

    passages = "\n\n---\n\n".join(r.get("content", {}).get("text", "") for r in results)
    system_prompt, messages = _build_messages(event, passages)

    response = bedrock_runtime.converse(
        modelId=MODEL_ARN,
        system=[{"text": system_prompt}],
        messages=messages,
    )

    output = response.get("output", {})
    msg = output.get("message", {})
    content_blocks = msg.get("content", [])
    output_text = content_blocks[0].get("text", "") if content_blocks else ""

    response_id = f"chatcmpl-{uuid.uuid4().hex[:12]}"
    created = int(time.time())

    choice = Choice(
        index=0,
        message=ChatMessage(role="assistant", content=output_text),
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
