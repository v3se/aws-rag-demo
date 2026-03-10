# Makefile for CDK stack management
# aws-rag-demo CDK application

.PHONY: help destroy-env destroy-app destroy-all list-stacks list-cdk-stacks synth clean-cdk-assets local-api local-api-docker local-frontend test-sync install-dev sync-env compose-up compose-down compose-logs
KEY ?= anonymous/test-uuid/test.pdf

# Configuration
REGION ?= eu-north-1
ENV ?= dev

# Fetch latest CloudFormation outputs and update env.json
sync-env:
	@python3 scripts/sync_env.py --env $(ENV) --region $(REGION)

# Default target
help:
	@echo "CDK Stack Management Commands"
	@echo "=============================="
	@echo ""
	@echo "  make list-stacks       - List deployed CloudFormation stacks"
	@echo "  make list-cdk-stacks   - List stacks defined in CDK app"
	@echo "  make synth             - Synthesize CDK stacks locally"
	@echo ""
	@echo "Local Development:"
	@echo "  make sync-env          - Fetch latest AWS stack outputs and update env.json"
	@echo "  make install-dev       - Install Python dev dependencies (SAM CLI etc.)"
	@echo "  make local-api         - Run query lambda locally via uvicorn (http://localhost:8080)"
	@echo "  make local-api-docker  - Run query lambda locally via Docker + LWA (http://localhost:8080)"
	@echo "  make local-frontend    - Run React frontend locally (http://localhost:5173)"
	@echo "  make test-sync KEY=x   - Simulate S3 upload event for kb-sync lambda"
	@echo ""
	@echo "Docker Compose:"
	@echo "  make compose-up        - Start backend + frontend via Docker Compose"
	@echo "  make compose-down      - Stop and remove containers"
	@echo "  make compose-logs      - Tail container logs"
	@echo ""
	@echo "Destroy Commands:"
	@echo "  make destroy-env ENV=dev   - Destroy stacks for a specific environment"
	@echo "  make destroy-app           - Destroy all Application stacks (all envs)"
	@echo "  make destroy-all           - Destroy ALL stacks including Pipeline"
	@echo "  make clean-cdk-assets      - Remove CDK staging bucket contents"
	@echo ""
	@echo "Options:"
	@echo "  PROFILE=<name>         - Use specific AWS profile"
	@echo "  REGION=<region>        - Override region (default: eu-north-1)"
	@echo ""
	@echo "Examples:"
	@echo "  make destroy-env ENV=dev"
	@echo "  make destroy-env ENV=prod PROFILE=my-profile"
	@echo "  make list-stacks PROFILE=my-profile"

# Install Python development dependencies (SAM CLI etc.)
install-dev:
	pipx install aws-sam-cli --python python3.13

# Run query lambda locally via uvicorn — fast iteration, no Docker needed.
# Requires env.json — copy env.json.example and fill in your values.
local-api:
	@cd src/lib/lambdas/query/app && uv sync --dev --quiet && cd - > /dev/null
	@python3 scripts/run_local.py

# Run query lambda locally via Docker — mirrors the container environment.
# Overrides the Lambda base image entrypoint to run uvicorn directly.
local-api-docker:
	docker build -t queryhandler-local src/lib/lambdas/query/app
	docker run --rm -p 8080:8080 \
		--entrypoint python \
		-e PYTHONPATH=/var/task \
		--env-file <(python3 -c "import json; d=json.load(open('env.json')); [print(f'{k}={v}') for k,v in list(d.values())[0].items()]") \
		-e AWS_ACCESS_KEY_ID=$${AWS_ACCESS_KEY_ID} \
		-e AWS_SECRET_ACCESS_KEY=$${AWS_SECRET_ACCESS_KEY} \
		-e AWS_SESSION_TOKEN=$${AWS_SESSION_TOKEN} \
		queryhandler-local \
		-m uvicorn app.main:app --host 0.0.0.0 --port 8080

# Run React frontend locally — requires frontend/.env.local with VITE_API_URL
local-frontend:
	cd frontend && npm install && npm run dev

# Test kb-sync lambda locally by simulating an S3 upload event
# Usage: make test-sync KEY=anonymous/uuid/myfile.pdf
test-sync:
	@echo "Simulating S3 upload event for key: $(KEY)"
	set -a && source .env.local && set +a && \
	python3 -c "\
import sys; sys.path.insert(0, 'src/lib/lambdas/kb-sync'); \
from handler import handler; \
result = handler({'Records': [{'s3': {'object': {'key': '$(KEY)', 'sequencer': '0A1B2C3D4E5F678901'}}}]}, {}); \
print(result)"

# Start services via Docker Compose (requires .env file)
compose-up:
	docker compose up -d

# Stop and remove containers
compose-down:
	docker compose down

# Tail container logs
compose-logs:
	docker compose logs -f

# Build AWS CLI args based on options
AWS_ARGS :=
ifdef PROFILE
	AWS_ARGS += --profile $(PROFILE)
endif

CDK_ARGS :=
ifdef PROFILE
	CDK_ARGS += --profile $(PROFILE)
endif

# List stacks defined in CDK app
list-cdk-stacks:
	@echo "Stacks defined in CDK app:"
	@echo "--------------------------"
	@npx cdk list

# List deployed CloudFormation stacks
list-stacks:
	@echo "Listing CloudFormation stacks in $(REGION)..."
	aws cloudformation list-stacks \
		--region $(REGION) \
		--stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE \
		--query 'StackSummaries[?contains(StackName, `Application`) || contains(StackName, `Pipeline`)].{Name:StackName,Status:StackStatus,Created:CreationTime}' \
		--output table \
		$(AWS_ARGS)

# Synthesize CDK stacks locally
synth:
	npx cdk synth

# Helper: Get CloudFormation stack names from CDK list (transforms / to -)
# Usage: $(call get-cfn-stacks,FILTER)
# Example: $(call get-cfn-stacks,ApplicationDev) returns "ApplicationDev-ApiStack ApplicationDev-KnowledgeBaseStack"
define delete-stacks
	@STACKS=$$(npx cdk list 2>/dev/null | grep "$(1)" | sed 's|/|-|g' | sed 's| *(.*)||' | tac | tr '\n' ' ' || true); \
	echo "Stacks to destroy: $$STACKS"; \
	if [ -z "$$STACKS" ]; then echo "No stacks matching '$(1)' found"; exit 0; fi; \
	read -p "Are you sure you want to destroy these stacks? [y/N] " confirm && [ "$$confirm" = "y" ] || exit 1; \
	for stack in $$STACKS; do \
		echo "Deleting $$stack..."; \
		aws cloudformation delete-stack --stack-name $$stack --region $(REGION) $(AWS_ARGS); \
		aws cloudformation wait stack-delete-complete --stack-name $$stack --region $(REGION) $(AWS_ARGS); \
		echo "$$stack deleted."; \
	done
endef

# Destroy stacks by environment (pass ENV=dev, ENV=prod, etc.)
destroy-env:
ifndef ENV
	$(error ENV is required. Usage: make destroy-env ENV=dev)
endif
	$(call delete-stacks,Application$(shell echo $(ENV) | sed 's/.*/\u&/'))

# Destroy all Application stacks (all environments)
destroy-app:
	$(call delete-stacks,Application)

# Destroy ALL stacks including Pipeline
destroy-all:
	@echo "WARNING: This will destroy ALL stacks including the Pipeline!"
	@read -p "Are you sure? [y/N] " confirm && [ "$$confirm" = "y" ] || exit 1
	$(call delete-stacks,)

# Clean up CDK staging bucket (optional cleanup)
clean-cdk-assets:
	@echo "Listing CDK staging buckets..."
	@aws s3 ls $(AWS_ARGS) | grep cdk-hnb659fds-assets || echo "No CDK staging buckets found"
	@echo ""
	@echo "To empty and delete a staging bucket, run:"
	@echo "  aws s3 rm s3://cdk-hnb659fds-assets-ACCOUNT-REGION --recursive"
	@echo "  aws s3 rb s3://cdk-hnb659fds-assets-ACCOUNT-REGION"
