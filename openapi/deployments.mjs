import { accepted, array, body, error, integer, keyed, noBody, object, ref, response, string, subscription, userExample, validation, validationOrError } from './common.mjs';
import { configurationFields, nonEmptyEnvironments } from './projects.mjs';

const environment = '/projects/{project}/environments/{environment}';
const deployment = '/deployments/{deployment}';
const configuration = { id: 42, name: 'field-notes', type: 'wordpress', environments: { staging: [] } };
const assetsHash = { type: ['string', 'null'], pattern: '^[a-fA-F0-9]{64}$', description: 'SHA-256 digest of the assets, if supplied.' };
const timestamp = { type: ['string', 'null'], format: 'date-time' };

export const schemas = {
  Deployment: object({
    id: { ...integer, description: 'Use this ID in deployment URLs.' },
    uuid: { ...string, format: 'uuid', description: 'UUID of the build.' },
    type: { ...string, enum: ['deployment', 'redeployment', 'rollback'] },
    status: { ...string, enum: ['pending', 'running', 'cancelling', 'cancelled', 'finished', 'failed', 'timed_out'] },
    configuration: { type: 'object', description: 'Processed project configuration. Ymir keeps only the target environment and applies defaults.' },
    assets_hash: assetsHash,
    unmanaged_domains: { ...array(string), description: 'Before Ymir assigns a certificate, this lists all configured domains. After assignment, it lists only domains the certificate covers that have no DNS zone in Ymir.' },
    failed_message: { type: ['string', 'null'], description: 'Reason for failure, when available.' },
    created_at: { ...string, format: 'date-time' },
    initiator: { oneOf: [ref('User'), { type: 'null' }], description: 'User who created the deployment.' },
    steps: { ...array(ref('DeploymentStep')), description: 'Tasks in execution order.' },
  }),
  DeploymentStep: object({
    id: integer,
    status: { ...string, enum: ['pending', 'running', 'finished', 'failed', 'cancelled'] },
    task: { ...string, description: 'Name of the deployment task.' },
    started_at: timestamp,
    finished_at: timestamp,
  }),
};

const pending = {
  id: 1842, status: 'pending', failed_message: null, steps: [],
  uuid: '89e30764-01d1-4690-9d12-451bb20b7fd8', type: 'deployment',
  configuration, assets_hash: null, unmanaged_domains: [],
  created_at: '2026-10-08T13:40:00.000000Z',
  initiator: userExample,
};
const failed = {
  ...pending, status: 'failed', failed_message: 'The deployment command failed.',
  steps: [
    { id: 9141, status: 'finished', task: 'UpdateFunctionsTask', started_at: '2026-10-08T13:42:00.000000Z', finished_at: '2026-10-08T13:42:31.000000Z' },
    { id: 9142, status: 'failed', task: 'ExecuteDeploymentCommandsTask', started_at: '2026-10-08T13:42:31.000000Z', finished_at: null },
  ],
};
const read = { 402: subscription, 403: error('You must belong to the project’s team.') };
const owner = { 402: subscription, 403: error('Only the user who created the deployment can do this.') };
const create = {
  402: subscription,
  403: error('You need the deployment:create permission.'),
  409: error('A deployment is running or the AWS account needs to reconnect.', 'A deployment is already running for this environment'),
};

export const paths = {
  [deployment]: {
    get: {
      operationId: 'getDeployment', summary: 'Get a deployment',
      responses: { 200: response('Returns the deployment and its steps.', ref('Deployment'), failed), ...read },
    },
  },
  [`${environment}/deployments`]: {
    get: {
      operationId: 'getDeployments', summary: 'List deployments',
      responses: { 200: response('Returns an array, newest first. An empty array means no deployments.', array(ref('Deployment')), [failed]), ...read },
    },
    post: {
      operationId: 'createDeployment', summary: 'Create a deployment',
      requestBody: body(object({
        configuration: object({
          ...configurationFields,
          environments: {
            ...configurationFields.environments, ...nonEmptyEnvironments,
            description: 'Include the environment in the URL as a key. For names numbered consecutively from 0, you can use array indexes instead. Ymir ignores other environments.',
          },
        }),
        assets_hash: assetsHash,
      }, ['configuration']), { configuration }),
      responses: {
        201: response('Save the pending deployment ID for uploads and start.', ref('Deployment'), pending),
        ...create,
        422: validation('Check errors for the field to correct. For assets_hash, send 64 hexadecimal characters or omit it.', 'assets_hash', 'The assets hash format is invalid.'),
      },
    },
  },
  [`${deployment}/artifact`]: {
    get: {
      operationId: 'getDeploymentArtifact', summary: 'Get a ZIP upload URL',
      responses: {
        200: response('PUT the build archive to the signed URL without your Ymir API token.', object({ upload_url: { ...string, format: 'uri' } }), {
          upload_url: `https://uploads.example.com/field-notes-${pending.uuid}.zip?signature=redacted`,
        }),
        ...owner,
      },
    },
  },
  [`${deployment}/image`]: {
    get: {
      operationId: 'getDeploymentContainerImage', summary: 'Get an image destination',
      responses: {
        200: response('Returns the image URI and a temporary registry token.', object({
          image_uri: { ...string, description: 'Push the image to this URI, including the deployment UUID as its tag.' },
          authorization_token: { ...string, description: 'Base64-encoded username:password for the Amazon ECR registry host in image_uri.' },
        }), {
          image_uri: `registry.example.com/field-notes:${pending.uuid}`, authorization_token: '<redacted>',
        }),
        ...owner,
      },
    },
  },
  [`${deployment}/signed-assets`]: {
    post: {
      operationId: 'getSignedAssets', summary: 'Sign asset uploads',
      requestBody: body({ ...object({
        assets: {
          ...array({ ...object({ path: string, hash: string }), additionalProperties: false }), minItems: 1,
          description: 'Each item needs a relative path and a content hash. The CLI uses MD5.',
        },
      }), additionalProperties: false }, { assets: [{ path: 'css/site.css', hash: '54057d455843b28483ef16497c404f43' }] }),
      responses: {
        200: response('Returns instructions keyed by asset path. Ymir returns an array if the paths run consecutively from 0.', {
          ...keyed(object({
            command: { ...string, enum: ['store', 'copy'], description: 'For store, send the file contents as the request body. For copy, send no body.' },
            uri: { ...string, format: 'uri', description: 'Send a PUT request to this signed URL for either command.' },
            headers: { type: 'object', additionalProperties: array(string), description: 'Include these headers on the PUT request. Omit your Ymir API token.' },
          })),
          minItems: 1,
        }, {
          'css/site.css': {
            command: 'store', uri: `https://uploads.example.com/assets/${pending.uuid}/css/site.css?signature=redacted`,
            headers: { Host: ['uploads.example.com'], 'x-amz-acl': ['public-read'] },
          },
        }),
        ...owner,
        422: validation('Provide a path and hash for every asset.', 'assets', 'The assets field is required.'),
      },
    },
  },
  [`${deployment}/start`]: {
    post: {
      operationId: 'startDeployment', summary: 'Start a deployment',
      responses: {
        202: accepted('Ymir queued the deployment. Check its status for the result.'),
        ...owner,
        409: error('The deployment is no longer pending. Check its status before retrying.', 'The deployment is already running'),
        422: noBody,
      },
    },
  },
  [`${deployment}/cancel`]: {
    post: {
      operationId: 'cancelDeployment', summary: 'Cancel a deployment',
      responses: {
        202: accepted('Ymir accepted the cancellation request.'),
        ...owner,
        409: error('Only pending or running deployments can be cancelled.', "The deployment isn't running"),
        422: noBody,
      },
    },
  },
  [`${environment}/redeployments`]: {
    post: {
      operationId: 'createRedeployment', summary: 'Create a redeployment',
      responses: {
        201: response('Returns a pending redeployment.', ref('Deployment'), { ...pending, type: 'redeployment', failed_message: '' }),
        ...create,
        409: error('No previous deployment, a deployment is running, or the AWS account is disconnected.', 'The "staging" environment has never been deployed'),
        422: noBody,
      },
    },
  },
  [`${environment}/rollbacks`]: {
    post: {
      operationId: 'createRollback', summary: 'Create a rollback',
      requestBody: body({ ...object({ deployment: { ...integer, description: 'ID of the finished deployment to restore.' } }), additionalProperties: false }, { deployment: 1820 }),
      responses: {
        201: response('Returns a pending rollback.', ref('Deployment'), { ...pending, type: 'rollback', failed_message: '' }),
        ...create,
        403: error('You need deployment:create and the target must belong to this environment.'),
        422: validationOrError('Select a finished deployment by its numeric ID.', null, 'The deployment ID 1820 cannot be rolled back'),
        500: error('If copying the functions fails, Ymir discards the incomplete rollback. Check the deployment list before retrying.'),
      },
    },
  },
};
