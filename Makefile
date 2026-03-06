# Makefile for CDK stack management
# aws-rag-demo CDK application

.PHONY: help destroy-env destroy-app destroy-all list-stacks list-cdk-stacks synth clean-cdk-assets local-api test-sync
KEY ?= anonymous/test-uuid/test.pdf

# Configuration
REGION ?= eu-north-1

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
	@echo "  make local-api         - Run query lambda locally via SAM (http://localhost:8080)"
	@echo "  make test-sync KEY=x   - Simulate S3 upload event for kb-sync lambda"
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

# Run query lambda locally via SAM — requires make synth first and env.json
# Requires env.json — copy env.json.example and fill in your values
local-api:
	sam local start-api \
		--template cdk.out/assembly-ApplicationDev/ApplicationDevApiStack344B9091.template.json \
		--env-vars env.json \
		--port 8080 \
		$(AWS_ARGS)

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
