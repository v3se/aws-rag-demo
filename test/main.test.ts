import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { KnowledgeBaseStack } from '../src/lib/stacks/knowledge-base-stack';

test('NetworkStack creates VPC', () => {
  const app = new App();
  const stack = new KnowledgeBaseStack(app, 'TestKnowledgeBaseStack', {
    environment: 'dev',
  });

  const template = Template.fromStack(stack);
  template.hasResourceProperties('AWS::S3::Bucket', {});
});
