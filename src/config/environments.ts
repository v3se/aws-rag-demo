import { StackProps } from 'aws-cdk-lib';

/**
 * Custom stack properties that contain common props for
 * all stacks
 */

export interface CustomStackProps extends StackProps {
  readonly environment: EnvironmentName;
}

/**
 * Environment configuration for CDK deployments.
 *
 * This is the single source of truth for all environment-specific settings.
 * Add new environments here as needed.
 */

export interface EnvironmentConfig {
  /** AWS Account ID */
  readonly account: string;
  /** AWS Region */
  readonly region: string;
  /** ARN of the GitHub Actions OIDC role for deployments */
  readonly githubRoleArn: string;
  /** Email address for CloudWatch alarms and notifications */
  readonly alertEmail: string;
}

export type EnvironmentName = 'dev' | 'staging' | 'prod';

/**
 * All environment configurations.
 *
 * In a real multi-account setup, each environment would have:
 * - Separate AWS account for isolation
 * - Environment-specific IAM roles
 * - Different alert recipients
 */
export const environments: Record<EnvironmentName, EnvironmentConfig> = {
  dev: {
    account: '649206900216',
    region: 'eu-north-1',
    githubRoleArn: 'arn:aws:iam::649206900216:role/GithubActionsOIDC',
    alertEmail: 'robertvesterinen@gmail.com',
  },
  staging: {
    account: '649206900216', // TODO: Use separate account for staging
    region: 'eu-north-1',
    githubRoleArn: 'arn:aws:iam::649206900216:role/GithubActionsOIDC',
    alertEmail: 'robertvesterinen@gmail.com',
  },
  prod: {
    account: '649206900216', // TODO: Use separate account for production
    region: 'eu-north-1',
    githubRoleArn: 'arn:aws:iam::649206900216:role/GithubActionsOIDC',
    alertEmail: 'robertvesterinen@gmail.com',
  },
};

/**
 * Get configuration for a specific environment.
 * Throws if environment doesn't exist.
 */
export function getEnvironment(name: EnvironmentName): EnvironmentConfig {
  const config = environments[name];
  if (!config) {
    throw new Error(
      `Unknown environment: ${name}. Valid environments: ${Object.keys(environments).join(', ')}`
    );
  }
  return config;
}

/**
 * Get the CDK Environment object (account + region) for a given environment.
 */
export function getCdkEnvironment(name: EnvironmentName) {
  const config = getEnvironment(name);
  return {
    account: config.account,
    region: config.region,
  };
}
