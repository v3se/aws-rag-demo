import { bedrock } from '@cdklabs/generative-ai-cdk-constructs';
import {
  Duration,
  Stack,
  CfnOutput,
  aws_logs as logs,
  aws_iam as iam,
} from 'aws-cdk-lib';
import {
  RestApi,
  LambdaIntegration,
  CfnMethod,
} from 'aws-cdk-lib/aws-apigateway';
import {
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
  /** The Bedrock data source ID (needed to list ingestion jobs) */
  readonly dataSourceId: string;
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
        DATA_SOURCE_ID: props.dataSourceId,
        DOCUMENT_BUCKET: props.document_bucket.bucketName,
        // Set PROMPT_TEMPLATE to override the RAG system prompt without
        // redeploying. Must contain $search_results$. Defaults to the
        // value in rag_service.py when unset or empty.
        MODEL_ARN: `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/eu.anthropic.claude-haiku-4-5-20251001-v1:0`,
        // LWA: tell the adapter to use streaming mode
        AWS_LWA_INVOKE_MODE: 'RESPONSE_STREAM',
        AWS_LWA_PORT: '8080',
        // Comma-separated list of allowed origins for CORS
        CORS_ALLOW_ORIGINS: '*',
      },
    });

    props.knowledgeBase.grantRetrieve(queryHandlerLambda);
    props.document_bucket.grantReadWrite(queryHandlerLambda);
    props.model.grantInvoke(queryHandlerLambda);

    queryHandlerLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'bedrock:ListIngestionJobs',
          'bedrock:GetIngestionJob',
          'bedrock:StartIngestionJob',
        ],
        resources: [props.knowledgeBase.knowledgeBaseArn],
      })
    );

    // converse_stream requires separate IAM actions from InvokeModel*
    queryHandlerLambda.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['bedrock:Converse', 'bedrock:ConverseStream'],
        resources: ['*'],
      })
    );

    // Grant API Gateway permission to invoke with response streaming
    queryHandlerLambda.addPermission('ApiGatewayStreamInvoke', {
      principal: new iam.ServicePrincipal('apigateway.amazonaws.com'),
      action: 'lambda:InvokeFunction',
    });

    const api = new RestApi(this, 'QueryApi');
    const integration = new LambdaIntegration(queryHandlerLambda, {
      proxy: true,
    });

    // Proxy all requests to the FastAPI app running in the container
    const rootMethod = api.root.addMethod('ANY', integration);
    const proxyResource = api.root.addProxy({
      anyMethod: true,
      defaultIntegration: integration,
    });

    // Configure streaming on both root and proxy methods via CDK escape hatch.
    // API Gateway streaming requires a different invocation URI and responseTransferMode=STREAM.
    const streamingUri = `arn:aws:apigateway:${this.region}:lambda:path/2021-11-15/functions/${queryHandlerLambda.functionArn}/response-streaming-invocations`;

    for (const method of [rootMethod, proxyResource.anyMethod!]) {
      const cfnMethod = method.node.defaultChild as CfnMethod;
      cfnMethod.addPropertyOverride(
        'Integration.ResponseTransferMode',
        'STREAM'
      );
      cfnMethod.addPropertyOverride('Integration.Uri', streamingUri);
    }

    new CfnOutput(this, 'ApiUrl', { value: api.url });
  }
}
