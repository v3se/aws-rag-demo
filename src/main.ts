import { App, Aspects, RemovalPolicy } from 'aws-cdk-lib';
import { AwsSolutionsChecks } from 'cdk-nag';
import { getEnvironment } from './config';
import { ApplyRemovalPolicyAspect } from './lib/custom-aspects';
import { createPipeline } from './lib/pipeline';

const app = new App();

Aspects.of(app).add(new ApplyRemovalPolicyAspect(RemovalPolicy.DESTROY));

// Get typed environment configurations
const devConfig = getEnvironment('dev');

createPipeline(app, {
  oidcRoleArn: devConfig.githubRoleArn,
  deployEnvironments: ['dev'],
});

// Aspect to run cdk-nag checks
Aspects.of(app).add(new AwsSolutionsChecks());

app.synth();
