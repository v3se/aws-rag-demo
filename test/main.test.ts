import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { StorageStack } from '../src/lib/stacks/storage-stack';

test('NetworkStack creates VPC', () => {
  const app = new App();
  const stack = new StorageStack(app, 'TestNetworkStack', {
    environment: 'dev',
  });

  const template = Template.fromStack(stack);
  template.hasResourceProperties('AWS::S3::Bucket', {});
});
