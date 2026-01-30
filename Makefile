# Makefile for CDK stack management
# aws-rag-demo CDK application
#
# Stack deployed via GitHub Actions to CloudFormation:
#   - Dev-NetworkStack (eu-north-1)

.PHONY: help destroy-dev destroy-all list-stacks synth clean-cdk-assets

# Configuration
REGION ?= eu-north-1
STACK_NAME := Dev-NetworkStack

# Default target
help:
	@echo "CDK Stack Management Commands"
	@echo "=============================="
	@echo ""
	@echo "  make list-stacks       - List deployed CloudFormation stacks"
	@echo "  make synth             - Synthesize CDK stacks locally"
	@echo ""
	@echo "Destroy Commands:"
	@echo "  make destroy-dev       - Destroy Dev-NetworkStack"
	@echo "  make destroy-all       - Destroy all application stacks"
	@echo "  make clean-cdk-assets  - Remove CDK staging bucket contents"
	@echo ""
	@echo "Options:"
	@echo "  PROFILE=<name>         - Use specific AWS profile"
	@echo "  REGION=<region>        - Override region (default: eu-north-1)"
	@echo ""
	@echo "Examples:"
	@echo "  make destroy-dev PROFILE=my-profile"
	@echo "  make list-stacks PROFILE=my-profile"

# Build AWS CLI args based on options
AWS_ARGS :=
ifdef PROFILE
	AWS_ARGS += --profile $(PROFILE)
endif

# List deployed CloudFormation stacks
list-stacks:
	@echo "Listing CloudFormation stacks in $(REGION)..."
	aws cloudformation list-stacks \
		--region $(REGION) \
		--stack-status-filter CREATE_COMPLETE UPDATE_COMPLETE \
		--query 'StackSummaries[?contains(StackName, `Dev-`) || contains(StackName, `Prod-`)].{Name:StackName,Status:StackStatus,Created:CreationTime}' \
		--output table \
		$(AWS_ARGS)

# Synthesize CDK stacks locally
synth:
	npx cdk synth

# Destroy Dev-NetworkStack via CloudFormation
destroy-dev:
	@echo "Destroying $(STACK_NAME) in $(REGION)..."
	@echo "This will delete all resources in the stack."
	@read -p "Are you sure? [y/N] " confirm && [ "$$confirm" = "y" ] || exit 1
	aws cloudformation delete-stack \
		--stack-name $(STACK_NAME) \
		--region $(REGION) \
		$(AWS_ARGS)
	@echo "Waiting for stack deletion to complete..."
	aws cloudformation wait stack-delete-complete \
		--stack-name $(STACK_NAME) \
		--region $(REGION) \
		$(AWS_ARGS)
	@echo "Stack $(STACK_NAME) deleted successfully."

# Destroy all application stacks
destroy-all: destroy-dev
	@echo "All application stacks destroyed."

# Clean up CDK staging bucket (optional cleanup)
clean-cdk-assets:
	@echo "Listing CDK staging buckets..."
	@aws s3 ls $(AWS_ARGS) | grep cdk-hnb659fds-assets || echo "No CDK staging buckets found"
	@echo ""
	@echo "To empty and delete a staging bucket, run:"
	@echo "  aws s3 rm s3://cdk-hnb659fds-assets-ACCOUNT-REGION --recursive"
	@echo "  aws s3 rb s3://cdk-hnb659fds-assets-ACCOUNT-REGION"
