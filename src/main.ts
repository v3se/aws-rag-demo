import { App, Stack, StackProps, Aspects } from 'aws-cdk-lib';
import { NetworkStack } from './lib/network-stack';
import { AwsSolutionsChecks } from 'cdk-nag';

// for development, use account/region from cdk cli
const devEnv = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

const app = new App();

new NetworkStack(app, 'aws-rag-demo-dev', { env: devEnv });

Aspects.of(app).add(new AwsSolutionsChecks());

app.synth();