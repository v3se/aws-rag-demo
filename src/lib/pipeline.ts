import { App, Stage, StageProps } from 'aws-cdk-lib';
import { ShellStep } from 'aws-cdk-lib/pipelines';
import {
  GitHubWorkflow,
  AwsCredentials,
  StackCapabilities,
} from 'cdk-pipelines-github';
import { Construct } from 'constructs';
import { EnvironmentName, getEnvironment } from '../config';
import { ApiStack } from './stacks/api-stack';
import { KnowledgeBaseStack } from './stacks/knowledge-base-stack';

interface CustomStageProps extends StageProps {
  readonly environment: EnvironmentName;
}

class ApplicationStage extends Stage {
  constructor(scope: Construct, id: string, props: CustomStageProps) {
    super(scope, id, props);

    /*
     * In self-hosted mode we only deploy the knowledge base stack,
     * since the API stack requires API Gateway which isn't supported in localstack.
     * In non-self-hosted mode we deploy both stacks.
     */

    const selfHosted = this.node.tryGetContext('selfHosted') === 'true';

    const kbStack = new KnowledgeBaseStack(this, 'KnowledgeBaseStack', {
      environment: props.environment,
    });

    if (!selfHosted) {
      new ApiStack(this, 'ApiStack', {
        environment: props.environment,
        knowledgeBase: kbStack.knowledgeBase,
        model: kbStack.model,
        document_bucket: kbStack.docBucket,
        dataSourceId: kbStack.dataSourceId,
      });
    }
  }
}

/**
 * Configuration for the CDK deployment pipeline
 */
interface PipelineConfig {
  /** ARN of the IAM role for GitHub OIDC authentication */
  oidcRoleArn: string;

  /** Environments to deploy to (in order) */
  deployEnvironments: EnvironmentName[];
}

/** Capitalizes first letter: 'dev' → 'Dev' */
function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Creates a GitHub Actions workflow pipeline for CDK deployment.
 *
 * The pipeline triggers on pushes to main branch and includes:
 * - Dependency installation
 * - Full build (compile, test, synth, lint)
 * - AWS authentication via OIDC
 *
 * @param app - The CDK App instance
 * @param config - Configuration for the pipeline
 * @returns Configured GitHubWorkflow pipeline
 */

export function createPipeline(
  app: App,
  config: PipelineConfig
): GitHubWorkflow {
  const pipeline = new GitHubWorkflow(app, 'Pipeline', {
    synth: new ShellStep('Synth', {
      installCommands: ['npx projen install:ci'],
      commands: ['npx projen build'],
    }),
    workflowTriggers: {
      push: {
        branches: ['main'],
        paths: [
          'src/**',
          'package.json',
          'yarn.lock',
          '.projenrc.ts',
          'cdk.json',
        ],
      },
      workflowDispatch: {},
    },
    awsCreds: AwsCredentials.fromOpenIdConnect({
      gitHubActionRoleArn: config.oidcRoleArn,
    }),
  });

  // Add stages for each configured environment
  for (const envName of config.deployEnvironments) {
    const envConfig = getEnvironment(envName);

    pipeline.addStageWithGitHubOptions(
      new ApplicationStage(app, `Application${capitalize(envName)}`, {
        env: {
          account: envConfig.account,
          region: envConfig.region,
        },
        environment: envName,
      }),
      {
        stackCapabilities: [StackCapabilities.NAMED_IAM],
      }
    );
  }

  return pipeline;
}
