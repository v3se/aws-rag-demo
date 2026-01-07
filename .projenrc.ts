import { awscdk } from 'projen';

const cdkConfigOptions: awscdk.CdkConfigOptions = {
  app: 'npx ts-node --prefer-ts-exts bin/aws-rag-demo.ts',
  featureFlags: {
    flags: {
      '@aws-cdk/aws-ec2:restrictDefaultSecurityGroup': true,
      '@aws-cdk/aws-lambda-nodejs:useLatestRuntimeVersion': true,
      '@aws-cdk/cognito:logUserPoolClientSecretValues': true,
      '@aws-cdk/core:checkSecretUsage': true,
      '@aws-cdk/aws-iam:minimizePolicies': true,
      '@aws‑cdk/aws‑lambda:useCdkManagedLogGroup': true,
    },
  },
  context: {
    'cli-telemetry': false,
  },
};

awscdk.CdkFeatureFlags

const project = new awscdk.AwsCdkTypeScriptApp({
  cdkVersion: '2.1.0',
  defaultReleaseBranch: 'main',
  name: 'aws-rag-demo',
  projenrcTs: true,
  ...cdkConfigOptions,
  deps: ['cdk-nag'],           /* Runtime dependencies of this module. */
  // description: undefined,  /* The description is just a string that helps people understand the purpose of the package. */
  // devDeps: [],             /* Build dependencies for this module. */
  // packageName: undefined,  /* The "name" in package.json. */
});

project.synth();