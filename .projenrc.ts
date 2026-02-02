import { awscdk, javascript } from 'projen';

const project = new awscdk.AwsCdkTypeScriptApp({
  release: true,
  cdkVersion: '2.233.0',
  defaultReleaseBranch: 'main',
  name: 'aws-rag-demo',
  entrypoint: 'src/main.ts',
  projenrcTs: true,
  cdkVersionPinning: true,
  context: {
    'cli-telemetry': false,
    // CDK feature flags
    '@aws-cdk/aws-ec2:restrictDefaultSecurityGroup': true,
    '@aws-cdk/aws-lambda-nodejs:useLatestRuntimeVersion': true,
    '@aws-cdk/cognito:logUserPoolClientSecretValues': true,
    '@aws-cdk/core:checkSecretUsage': true,
    '@aws-cdk/aws-iam:minimizePolicies': true,
    '@aws‑cdk/aws‑lambda:useCdkManagedLogGroup': true,
    // Cached AZs for local synth without AWS credentials
    // Update these when changing regions or accounts
    'availability-zones:account=649206900216:region=eu-north-1': [
      'eu-north-1a',
      'eu-north-1b',
    ],
  },
  deps: [
    'cdk-nag',
    'cdk-pipelines-github',
    '@cdklabs/generative-ai-cdk-constructs',
  ] /* Runtime dependencies of this module. */,
  devDeps: [
    'husky',
    'projen',
    'prettier',
  ] /* Build dependencies for this module. */,
  prettier: true,
  prettierOptions: {
    settings: {
      semi: true,
      singleQuote: true,
      trailingComma: javascript.TrailingComma.ES5,
    },
  },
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
  vscode: true,
});

// Setup husky automatically after install
project.package.setScript(
  'postinstall',
  'npx husky init && echo "npm run eslint" > .husky/pre-commit'
);

project.synth();
