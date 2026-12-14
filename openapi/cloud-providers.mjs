import { accepted, array, body, error, integer, object, providerExample, ref, response, string, validation } from './common.mjs';

const name = { ...string, minLength: 1, maxLength: 255, description: 'A name for the connection, up to 255 characters.' };
const status = { ...string, enum: ['pending', 'connected', 'disconnected'] };
const method = {
  type: ['string', 'null'],
  enum: ['assume_role', 'access_key', null],
  description: 'How Ymir authenticates with AWS, or null if the connection has no credentials.',
};
const provider = object({
  id: integer,
  name: string,
  status,
  authentication: object({ method }),
  team: ref('Team'),
});
const assumeRole = object({
  ymir_account_id: { ...string, description: 'The AWS account ID to trust in the IAM role’s trust policy.' },
  external_id: { ...string, description: 'The external ID to require in the trust policy for this connection.' },
  role_name: { ...string, description: 'The exact name to give the IAM role in your AWS account.' },
});

export const schemas = {
  CloudProvider: provider,
  CloudProviderDetails: object({
    ...provider.properties,
    authentication: object({ method, assume_role: assumeRole }, ['method']),
  }),
  PendingCloudProvider: object({
    ...provider.properties,
    status: { ...string, enum: ['pending'] },
    authentication: object({ method: { type: 'null' }, assume_role: assumeRole }),
  }),
};

const credentials = {
  ...object({
    role_arn: {
      ...string,
      description: 'Use your AWS account ID and the exact role name Ymir returned for this connection, without a path.',
      pattern: '^arn:aws:iam::[0-9]{12}:role/ymir-cloud-provider-[0-9]+$',
    },
    key: { ...string, minLength: 1, writeOnly: true, description: 'The access key ID of an IAM user.' },
    secret: { ...string, minLength: 1, writeOnly: true, format: 'password', description: 'The matching secret access key.' },
  }, []),
  description: 'Send the IAM role ARN or both the access key ID and secret access key. Don’t send the external ID.',
  additionalProperties: false,
  oneOf: [
    { required: ['role_arn'], maxProperties: 1 },
    { required: ['key', 'secret'], maxProperties: 2 },
  ],
};

const setup = { ymir_account_id: '000000000000', external_id: '<redacted>', role_name: 'ymir-cloud-provider-5' };
const membership = error('You must belong to the team that owns the connection.');

export const paths = {
  '/teams/{team}/providers': {
    get: {
      operationId: 'getTeamCloudProviders',
      summary: 'List cloud provider connections',
      parameters: [{
        name: 'status',
        in: 'query',
        schema: status,
        description: 'Return only connections with this status. Omit it to list all connections.',
        example: 'connected',
      }],
      responses: {
        200: response('Returns the team’s connections without IAM role setup details.', array(ref('CloudProvider')), [providerExample]),
        403: error('You must belong to the team.'),
        422: validation('Use a single supported status.', 'status', 'The selected status is invalid.'),
      },
    },
    post: {
      operationId: 'createCloudProvider',
      summary: 'Create a cloud provider connection',
      requestBody: body({ ...object({ name }), additionalProperties: false }, { name: providerExample.name }),
      responses: {
        201: response('Returns the pending connection and its IAM role setup details.', ref('PendingCloudProvider'), {
          ...providerExample,
          status: 'pending',
          authentication: { method: null, assume_role: setup },
        }),
        403: error('You need provider:create on the team.'),
        422: validation('Send only a connection name of up to 255 characters.', 'name', 'The name field is required.'),
      },
    },
  },
  '/providers/{provider}': {
    get: {
      operationId: 'getCloudProvider',
      summary: 'Get a cloud provider connection',
      responses: {
        200: response('Returns the connection and, if you can update it, its IAM role setup details.', ref('CloudProviderDetails'), {
          ...providerExample,
          authentication: { ...providerExample.authentication, assume_role: setup },
        }),
        403: membership,
      },
    },
    patch: {
      operationId: 'updateCloudProvider',
      summary: 'Update a cloud provider connection',
      requestBody: body({
        ...object({ name, credentials }, []),
        minProperties: 1,
        additionalProperties: false,
      }, { credentials: { role_arn: 'arn:aws:iam::123456789012:role/ymir-cloud-provider-5' } }),
      responses: {
        200: response('Returns the updated connection without the credentials or IAM role setup details.', ref('CloudProvider'), providerExample),
        403: error('You need provider:create for a pending connection or provider:update for a connected or disconnected one.'),
        422: validation('Check the name and credentials. Ymir didn’t save the changes.', 'credentials.role_arn', 'AWS denied access to the proposed cloud provider role'),
        503: error('Ymir couldn’t validate the IAM role. No changes were saved. Try again later.', 'Unable to validate the cloud provider role right now'),
      },
    },
    delete: {
      operationId: 'deleteCloudProvider',
      summary: 'Delete a cloud provider connection',
      responses: {
        202: accepted('Ymir removed the connection. AWS resources and IAM credentials are unchanged.'),
        403: error('You need provider:delete. For a pending connection, provider:create also works.'),
      },
    },
  },
  '/providers/{provider}/regions': {
    get: {
      operationId: 'getCloudProviderRegions',
      summary: 'List supported regions',
      responses: {
        200: response('Maps AWS region codes to display names.', { type: 'object', additionalProperties: string }, {
          'eu-west-1': 'Europe (Ireland)',
          'us-east-1': 'US East (N. Virginia)',
        }),
        403: membership,
      },
    },
  },
  '/providers/{provider}/caches/types': {
    get: {
      operationId: 'getCacheTypes',
      summary: 'List cache types',
      responses: {
        200: response('Maps cache types to node sizes and estimated prices.', {
          type: 'object',
          additionalProperties: object({
            cpu: { ...integer, description: 'Number of vCPUs.' },
            ram: { type: 'number', description: 'Memory in GiB.' },
            price: { ...object({ redis: integer, valkey: integer }), description: 'Estimated monthly cost in US dollars for each engine.' },
          }),
        }, {
          'cache.t4g.micro': { cpu: 2, ram: 0.5, price: { redis: 12, valkey: 9 } },
          'cache.t4g.small': { cpu: 2, ram: 1.37, price: { redis: 24, valkey: 18 } },
        }),
        403: membership,
      },
    },
  },
  '/providers/{provider}/database-servers/types': {
    get: {
      operationId: 'getDatabaseServerTypes',
      summary: 'List database server types',
      responses: {
        200: response('Maps Aurora cluster types and RDS instance classes to descriptions.', { type: 'object', additionalProperties: string }, {
          'aurora-mysql': 'Aurora serverless MySQL cluster',
          'aurora-postgresql': 'Aurora serverless PostgreSQL cluster',
          'db.t4g.micro': '2 vCPU, 1GiB RAM (~$12/month)',
        }),
        403: membership,
      },
    },
  },
};
