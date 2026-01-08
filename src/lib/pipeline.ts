import { App, Stage, StageProps, Environment } from 'aws-cdk-lib';
import { ShellStep } from 'aws-cdk-lib/pipelines';
import { GitHubWorkflow, AwsCredentials } from 'cdk-pipelines-github';
import { Construct } from 'constructs';
import { NetworkStack } from './stacks/network-stack';

class ApplicationStage extends Stage {
  constructor(scope: Construct, id: string, props?: StageProps) {
    super(scope, id, props);
    new NetworkStack(this, 'NetworkStack');
  }
}

/**
 * Configuration for the CDK deployment pipeline
 */
interface PipelineConfig {
  /** ARN of the IAM role for GitHub OIDC authentication */
  oidcRoleArn: string;

  /** AWS environments to deploy to */
  environments: {
    /** Development environment configuration */
    dev: Environment;
    /** Production environment configuration (optional) */
    prod?: Environment;
  };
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

  // Add dev stage
  pipeline.addStage(
    new ApplicationStage(app, 'Dev', {
      env: config.environments.dev,
    })
  );

  // Add prod stage if configured
  if (config.environments.prod) {
    pipeline.addStage(
      new ApplicationStage(app, 'Prod', {
        env: config.environments.prod,
      })
    );
  }

  return pipeline;
}
