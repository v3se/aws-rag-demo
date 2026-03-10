import { awscdk, javascript } from 'projen';

const project = new awscdk.AwsCdkTypeScriptApp({
  release: true,
  majorVersion: 1,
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
    selfHosted: 'true',
  },
  deps: [
    'cdk-nag',
    'cdk-pipelines-github',
    '@cdklabs/generative-ai-cdk-constructs',
    '@aws-cdk/aws-lambda-python-alpha',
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
  'npx husky init && printf "npm run eslint\\nsrc/lib/lambdas/query/app/.venv/bin/python scripts/export_openapi.py\\ngit add openapi.json\\n" > .husky/pre-commit'
);

// VS Code extension recommendations
project.vscode?.extensions.addRecommendations(
  'esbenp.prettier-vscode', // TypeScript/JS formatter
  'charliermarsh.ruff' // Python formatter & linter
);

// VS Code formatter settings
project.vscode?.settings.addSettings({
  // TypeScript/JavaScript - use Prettier
  '[typescript]': {
    'editor.defaultFormatter': 'esbenp.prettier-vscode',
    'editor.formatOnSave': true,
  },
  '[javascript]': {
    'editor.defaultFormatter': 'esbenp.prettier-vscode',
    'editor.formatOnSave': true,
  },
  // Python - use Ruff (fast, modern formatter for Lambda code)
  '[python]': {
    'editor.defaultFormatter': 'charliermarsh.ruff',
    'editor.formatOnSave': true,
    'editor.codeActionsOnSave': {
      'source.organizeImports': 'explicit',
    },
  },
});

project.gitignore.addPatterns(
  '.env.local',
  'env.json',
  '.env',
  'frontend/.env.local',
  '**/__pycache__',
  '**/*.pyc'
);

project.synth();
