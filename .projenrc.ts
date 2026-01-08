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

const project = new awscdk.AwsCdkTypeScriptApp({
  cdkVersion: '2.1.0',
  defaultReleaseBranch: 'main',
  name: 'aws-rag-demo',
  projenrcTs: true,
  ...cdkConfigOptions,
  deps: ['cdk-nag', 'cdk-pipelines-github'], /* Runtime dependencies of this module. */
  devDeps: ['husky', 'projen'], /* Build dependencies for this module. */
  tsconfig: {
    compilerOptions: {
      strict: true,
      noImplicitAny: true,
      noUncheckedIndexedAccess: true,
      noPropertyAccessFromIndexSignature: true,
    },
  },
  dependabot: true,
  description: 'An AWS CDK project to demonstrate RAG architecture on AWS',
  packageName: 'aws-rag-demo',
  authorEmail: 'robertvesterinen@pm.me',
  authorName: 'Robert Vesterinen',
  authorUrl: 'https://github.com/v3se',
});

// Setup husky automatically after install
project.package.setScript('postinstall', 'npx husky init && echo "npm run eslint" > .husky/pre-commit');

project.synth();