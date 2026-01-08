import { App, Aspects } from 'aws-cdk-lib';
import { AwsSolutionsChecks } from 'cdk-nag';
import { getEnvironment, getCdkEnvironment } from './config';
import { createPipeline } from './lib/pipeline';

const app = new App();

// Get typed environment configurations
const devConfig = getEnvironment('dev');

createPipeline(app, {
  oidcRoleArn: devConfig.githubRoleArn,
  environments: {
    dev: getCdkEnvironment('dev'),
  },
});

// Aspect to run cdk-nag checks
Aspects.of(app).add(new AwsSolutionsChecks());

app.synth();
