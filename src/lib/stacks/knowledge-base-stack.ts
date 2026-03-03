import { bedrock, s3vectors } from '@cdklabs/generative-ai-cdk-constructs';
import { Stack, Duration, aws_s3 as s3, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { CustomStackProps } from '../../config';

export class KnowledgeBaseStack extends Stack {
  public readonly knowledgeBase: bedrock.VectorKnowledgeBase;
  public readonly model: bedrock.BedrockFoundationModel;
  public readonly docBucket: s3.Bucket;
  constructor(scope: Construct, id: string, props: CustomStackProps) {
    super(scope, id, props);

    this.model = bedrock.BedrockFoundationModel.TITAN_EMBED_TEXT_V1;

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

    this.docBucket = new s3.Bucket(this, 'DocBucket', {
      versioned: true,
      autoDeleteObjects: true,
      removalPolicy: RemovalPolicy.DESTROY,
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
        },
      ],
    });

    new bedrock.S3DataSource(this, 'DataSource', {
      bucket: this.docBucket,
      knowledgeBase: this.knowledgeBase,
      dataSourceName: 'docs',
      chunkingStrategy: bedrock.ChunkingStrategy.fixedSize({
        maxTokens: 500,
        overlapPercentage: 20,
      }),
    });
  }
}
