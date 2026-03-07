# AWS RAG Demo

A serverless RAG (Retrieval-Augmented Generation) application on AWS. Upload documents, ask questions, get AI-generated answers grounded in your content.

## Architecture

```
Browser → API Gateway → Lambda (FastAPI + LWA) → Bedrock Knowledge Base → Claude Haiku
                                    ↕
                                   S3 (documents)
```

| Component | Service |
|---|---|
| API | Amazon API Gateway (REST) |
| Compute | AWS Lambda (Docker, ARM64) |
| AI / LLM | Amazon Bedrock — Claude Haiku 4.5 |
| Embeddings | Amazon Bedrock — Titan Embed Text V2 |
| Vector Store | Amazon S3 Vectors |
| Document Storage | Amazon S3 |
| IaC | AWS CDK (TypeScript) |

## Local Development

### Prerequisites

- Python 3.13
- [uv](https://docs.astral.sh/uv/)
- AWS credentials configured (`aws sso login`)
- `env.json` — copy from `env.json.example` and fill in values from CDK outputs

### Run the API locally

```bash
make local-api
```

Starts FastAPI via uvicorn at `http://localhost:8080` with hot reload. No Docker or SAM required.

### Run in Docker (mirrors production container)

```bash
make local-api-docker
```

Builds the Docker image and runs uvicorn inside the container. Useful for testing dependency or container-level issues.

### Test KB sync locally

```bash
make test-sync KEY=anonymous/uuid/myfile.pdf
```

Simulates an S3 upload event and triggers the knowledge base ingestion job directly.

## Deployment

```bash
make synth                    # synthesize CloudFormation templates
npx cdk deploy --all          # deploy all stacks
```

Stacks deployed:
- `ApplicationDev/KnowledgeBaseStack` — S3, Bedrock KB, kb-sync Lambda
- `ApplicationDev/ApiStack` — query Lambda, API Gateway

CDK outputs the API URL, Knowledge Base ID, Data Source ID, and Document Bucket name after deploy.

## API

The query Lambda exposes an OpenAI-compatible REST API.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Health check |
| `GET` | `/v1/models` | List available models |
| `POST` | `/v1/documents` | Get a presigned S3 upload URL |
| `GET` | `/v1/documents` | List uploaded documents |
| `POST` | `/v1/chat/completions` | RAG chat completion |

### Streaming

Set `"stream": true` in the chat completion request body to receive a [Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) stream:

```bash
curl -N https://<api-url>/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "anthropic.claude-haiku-4-5-20251001-v1:0", "messages": [{"role": "user", "content": "What is this document about?"}], "stream": true}'
```

Each chunk follows the OpenAI SSE format:
```
data: {"choices": [{"delta": {"content": "The document"}, "index": 0}]}
data: {"choices": [{"delta": {"content": " covers..."}, "index": 0}]}
data: [DONE]
```

## How Streaming Works

The Lambda runtime is fundamentally request/response — a handler runs, returns a dict, done. Streaming requires breaking out of that model. This project uses the **AWS Lambda Web Adapter (LWA)** to do that.

### What LWA does

LWA is a Lambda extension (a binary in `/opt/extensions/`) that runs before your function code. Instead of the Lambda runtime calling a Python handler, LWA:

1. Starts your `CMD` (uvicorn) as a subprocess
2. Registers itself with the Lambda runtime
3. On each invocation, translates the Lambda event into a real HTTP request and forwards it to uvicorn on port 8080
4. Forwards the response — including streamed chunks — back to API Gateway

```
Without LWA:   API Gateway → Lambda Runtime → handler() → return dict
With LWA:      API Gateway → LWA Extension  → uvicorn   → FastAPI → yield chunks
```

Your FastAPI app has no idea it's running in Lambda. It behaves like a regular HTTP server.

### Streaming payload format

When `AWS_LWA_INVOKE_MODE=RESPONSE_STREAM`, LWA writes a special format that API Gateway understands:

```
{"statusCode": 200, "headers": {...}}\x00\x00\x00\x00\x00\x00\x00\x00chunk1chunk2...
```

The 8 null bytes separate the metadata JSON from the raw streaming payload. API Gateway forwards each chunk to the client as it arrives.

### API Gateway configuration

Streaming requires using `InvokeWithResponseStream` instead of the standard `Invoke` API. The integration URI changes from:

```
2015-03-31/functions/{arn}/invocations           ← buffered
2021-11-15/functions/{arn}/response-streaming-invocations  ← streaming
```

This is configured in CDK via `addPropertyOverride` on the `CfnMethod` since `LambdaRestApi` doesn't expose this option directly.

## Bruno Collection

A [Bruno](https://www.usebruno.com/) API collection is included at `aws-rag-demo-bruno/`. It covers the full upload → ingest → chat flow, with automatic extraction of presigned POST fields between requests.

Set the `base_url` environment variable to your API Gateway URL (or `http://localhost:8080` for local dev).
