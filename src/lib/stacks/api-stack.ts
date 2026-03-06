import path from 'path';
import { PythonFunction } from '@aws-cdk/aws-lambda-python-alpha';
import { bedrock } from '@cdklabs/generative-ai-cdk-constructs';
import {
  DockerImage,
  Duration,
  Stack,
  CfnOutput,
  aws_logs as logs,
} from 'aws-cdk-lib';
import { LambdaRestApi } from 'aws-cdk-lib/aws-apigateway';
import {
  Runtime,
  Tracing,
  DockerImageFunction,
  DockerImageCode,
} from 'aws-cdk-lib/aws-lambda';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { CustomStackProps } from '../../config';

/**
 * Props for the ApiStack.
 */
export interface ApiStackProps extends CustomStackProps {
  /** The Bedrock Knowledge Base ID for RAG queries */
  readonly knowledgeBase: bedrock.VectorKnowledgeBase;
  /** The Bedrock Model that the Lambda needs access to */
  readonly model: bedrock.BedrockFoundationModel;
  /** The S3 bucket where documents are stored */
  readonly document_bucket: Bucket;
}

export class ApiStack extends Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const queryLambdaLogGroup = new logs.LogGroup(this, 'QueryLambdaLogGroup', {
      retention: logs.RetentionDays.ONE_WEEK,
    });

    const queryHandlerLambda = new DockerImageFunction(this, 'QueryHandler', {
      code: DockerImageCode.fromImageAsset('src/lib/lambdas/query/app'),
      logGroup: queryLambdaLogGroup,
      timeout: Duration.seconds(60),
      tracing: Tracing.ACTIVE,
      memorySize: 256,
      environment: {
        POWERTOOLS_SERVICE_NAME: 'rag-query',
        KNOWLEDGE_BASE_ID: props.knowledgeBase.knowledgeBaseId,
        DOCUMENT_BUCKET: props.document_bucket.bucketName,
        MODEL_ARN: `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/eu.anthropic.claude-haiku-4-5-20251001-v1:0`,
      },
    });

    props.knowledgeBase.grantRetrieve(queryHandlerLambda);
    props.document_bucket.grantReadWrite(queryHandlerLambda);
    props.model.grantInvoke(queryHandlerLambda);

    const api = new LambdaRestApi(this, 'QueryApi', {
      handler: queryHandlerLambda,
    });

    new CfnOutput(this, 'ApiUrl', { value: api.url });
  }
}
