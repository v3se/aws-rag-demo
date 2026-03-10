# AWS RAG Demo

A serverless RAG (Retrieval-Augmented Generation) application on AWS.

Started this project for learning purposes. The learning goals were:

- Understand AWS Bedrock APIs better
- AWS Resources needed for a functional (cost-optimized) RAG pipeline
- How to build Lambda backed API with streaming support
- How to build IaC and Github workflows for automating the deployment of the solution
- How to develop and test the solution locally

![App screenshot](image.png)

## Features

- React + Vite based Frontend Chat UI
- Serverless Lambda backed backend (Self Hosted Docker option as well)
- Upload documents via UI
- Ask questions via Chat UI. Assistant will give sources (document name + page) for each answer provided. Currently only supports PDF + TXT.
- Multiple chat sessions

## Architecture

There are two options how to host the solution; AWS and and hybrid (self hosted frontend + API -> AWS S3 + Bedrock)

### AWS

Overview:

```
Browser → API Gateway → Lambda (FastAPI + LWA) → Bedrock Knowledge Base → AWS Bedrock
                                    ↕
                                   S3 (documents)
```

| Component        | Service                              |
| ---------------- | ------------------------------------ |
| API              | Amazon API Gateway (REST)            |
| Compute          | AWS Lambda (Docker, ARM64)           |
| AI / LLM         | Amazon Bedrock — Claude Haiku 4.5    |
| Embeddings       | Amazon Bedrock — Titan Embed Text V2 |
| Vector Store     | Amazon S3 Vectors                    |
| Document Storage | Amazon S3                            |
| IaC              | AWS CDK (TypeScript)                 |

Everything is hosted in AWS. The backend API runs as one single monolithic Lambda function that uses [Lambda Web Adapter (LWA)](https://github.com/awslabs/aws-lambda-web-adapter) for streaming support and closs-platform compatibility.

NOTE: The frontend Cloudfront + S3 hosting option is in progress and will be implemented later.

### Hybrid

```
Browser → Docker frontend (nginx) → nginx proxy -> Docker backend → Bedrock Knowledge Base → AWS Bedrock
                                                        ↕
                                                      S3 (documents)
```

In the hybrid hosting option, the frontend and backend are running as self hosted docker containers. Docker compose is used to deploy the self hosted services and CDK is used to deploy AWS resources such as S3 buckets and AWS Bedrock Knowledge base. This is suitable if you want to run this application in your own homelab for example.

To run as self hosted mode, use the selfHosted CDK Context flag in cdk.json to avoid deploying Lambda backend.

## Local Development

### Prerequisites

- Python 3.13
- [uv](https://docs.astral.sh/uv/)
- Node.js 22+
- AWS credentials configured (`aws sso login`)
- `.env` — copy from `.env.example` and fill in values from CDK outputs

### IAM Permissions

When deployed via CDK, these are granted automatically. For self-hosted/Docker Compose, attach this policy to the IAM user or role whose credentials are in `.env`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BedrockConverse",
      "Effect": "Allow",
      "Action": [
        "bedrock:Converse",
        "bedrock:ConverseStream",
        "bedrock:InvokeModel",
        "bedrock:InvokeModelWithResponseStream"
      ],
      "Resource": "*"
    },
    {
      "Sid": "BedrockKnowledgeBase",
      "Effect": "Allow",
      "Action": [
        "bedrock:Retrieve",
        "bedrock:ListIngestionJobs",
        "bedrock:GetIngestionJob",
        "bedrock:StartIngestionJob"
      ],
      "Resource": "arn:aws:bedrock:REGION:ACCOUNT_ID:knowledge-base/KB_ID"
    },
    {
      "Sid": "S3DocumentBucket",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket",
        "s3:ListBucketVersions"
      ],
      "Resource": [
        "arn:aws:s3:::BUCKET_NAME",
        "arn:aws:s3:::BUCKET_NAME/*"
      ]
    }
  ]
}
```

Replace `REGION`, `ACCOUNT_ID`, `KB_ID`, and `BUCKET_NAME` with your values from CDK outputs.

The `make sync-env` helper also requires `cloudformation:DescribeStacks` and `sts:GetCallerIdentity`.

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

## Deployment

```bash
make synth                    # synthesize CloudFormation templates
npx cdk deploy --all          # deploy all stacks
```

Stacks deployed:

- `ApplicationDev/KnowledgeBaseStack` — S3, Bedrock KB, S3 Vectors
- `ApplicationDev/ApiStack` — query Lambda, API Gateway (skipped when `selfHosted=true`)

CDK outputs the API URL, Knowledge Base ID, Data Source ID, and Document Bucket name after deploy.

## API

The query Lambda exposes an OpenAI-compatible REST API. The full OpenAPI spec is available at [`openapi.json`](openapi.json) (auto-generated on every commit via pre-commit hook).

| Method   | Path                          | Description                          |
| -------- | ----------------------------- | ------------------------------------ |
| `GET`    | `/health`                     | Health check                         |
| `GET`    | `/v1/models`                  | List available models                |
| `GET`    | `/v1/models/{model_id}`       | Get model details                    |
| `POST`   | `/v1/documents`               | Get a presigned S3 upload URL        |
| `GET`    | `/v1/documents`               | List uploaded documents              |
| `DELETE` | `/v1/documents/{document_id}` | Delete a document                    |
| `POST`   | `/v1/chat/completions`        | RAG chat completion (streaming/sync) |
| `GET`    | `/v1/kb/status`               | Get KB ingestion job status          |
| `POST`   | `/v1/kb/sync`                 | Trigger KB ingestion                 |

When running locally, Swagger UI is available at `http://localhost:8080/docs`.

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

## ToDo

- Create tests (pytest, jest, cdk snapshots)
- Authenticate the user (AWS Cognito + JWT Tokens)
- Session level KBs (metadata filtering)
- S3 CORS
- Store chat sessions in DynamoDB (currently stored in browser LocalStorage)
- Conversation history management (summarization)
- Multimodal support (images, audio)
