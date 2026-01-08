import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { NetworkStack } from '../src/lib/stacks/network-stack';

test('NetworkStack creates VPC', () => {
  const app = new App();
  const stack = new NetworkStack(app, 'TestNetworkStack');

  const template = Template.fromStack(stack);
  template.hasResourceProperties('AWS::EC2::VPC', {});
});
