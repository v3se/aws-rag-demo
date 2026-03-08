import { bedrock, s3vectors } from '@cdklabs/generative-ai-cdk-constructs';
import {
  Stack,
  Duration,
  CfnOutput,
  aws_s3 as s3,
  aws_lambda as lambda,
  aws_iam as iam,
  RemovalPolicy,
} from 'aws-cdk-lib';
import { LambdaDestination } from 'aws-cdk-lib/aws-s3-notifications';
import { Construct } from 'constructs';
import { CustomStackProps } from '../../config';

export class KnowledgeBaseStack extends Stack {
  public readonly knowledgeBase: bedrock.VectorKnowledgeBase;
  public readonly model: bedrock.BedrockFoundationModel;
  public readonly docBucket: s3.Bucket;
  public readonly dataSourceId: string;
  constructor(scope: Construct, id: string, props: CustomStackProps) {
    super(scope, id, props);

    this.model = bedrock.BedrockFoundationModel.TITAN_EMBED_TEXT_V2_1024;

    const vectorBucket = new s3vectors.VectorBucket(this, 'VectorBucket', {
      autoDeleteObjects: true,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const vectorIndex = new s3vectors.VectorIndex(this, 'VectorIndex', {
      vectorBucket: vectorBucket,
      dimension: this.model.vectorDimensions!,
      nonFilterableMetadataKeys: ['AMAZON_BEDROCK_TEXT'],
    });

    this.knowledgeBase = new bedrock.VectorKnowledgeBase(
      this,
      'KnowledgeBase',
      {
        embeddingsModel: this.model,
        vectorStore: vectorIndex,
        instruction:
          'Use this knowledge base to answer questions about the documentation.',
      }
    );

    // The CDK construct grants read/write but not delete on the vector index.
    // Bedrock needs DeleteVectors to clean up vectors when documents are removed
    // from S3 during ingestion — without it the ingestion job fails with 403.
    vectorIndex.grant(this.knowledgeBase.role, 's3vectors:DeleteVectors');

    this.docBucket = new s3.Bucket(this, 'DocBucket', {
      versioned: true,
      autoDeleteObjects: true,
      removalPolicy: RemovalPolicy.DESTROY,
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
        },
      ],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.POST],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
          exposedHeaders: ['ETag'],
        },
      ],
    });

    const dataSource = new bedrock.S3DataSource(this, 'DataSource', {
      bucket: this.docBucket,
      knowledgeBase: this.knowledgeBase,
      dataSourceName: 'docs',
      chunkingStrategy: bedrock.ChunkingStrategy.fixedSize({
        maxTokens: 500,
        overlapPercentage: 20,
      }),
      // RETAIN prevents Bedrock from trying to purge vectors on deletion,
      // which fails when the vector store is being destroyed in the same stack.
      dataDeletionPolicy: bedrock.DataDeletionPolicy.RETAIN,
    });

    this.dataSourceId = dataSource.dataSourceId;

    const kbSyncFunction = new lambda.Function(this, 'KbSyncFunction', {
      runtime: lambda.Runtime.PYTHON_3_13,
      code: lambda.Code.fromAsset('src/lib/lambdas/kb-sync'),
      handler: 'handler.handler',
      timeout: Duration.seconds(30),
      environment: {
        KNOWLEDGE_BASE_ID: this.knowledgeBase.knowledgeBaseId,
        DATA_SOURCE_ID: dataSource.dataSourceId,
      },
    });

    kbSyncFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['bedrock:StartIngestionJob'],
        resources: [this.knowledgeBase.knowledgeBaseArn],
      })
    );

    this.docBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new LambdaDestination(kbSyncFunction)
    );

    this.docBucket.addEventNotification(
      s3.EventType.OBJECT_REMOVED,
      new LambdaDestination(kbSyncFunction)
    );

    new CfnOutput(this, 'KnowledgeBaseId', {
      value: this.knowledgeBase.knowledgeBaseId,
    });
    new CfnOutput(this, 'DataSourceId', { value: dataSource.dataSourceId });
    new CfnOutput(this, 'DocumentBucket', { value: this.docBucket.bucketName });
  }
}
