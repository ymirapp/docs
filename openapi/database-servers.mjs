import {
  accepted, array, body, boolean, error, integer, networkExample, noBody, object, providerExample,
  ref, response, string, subscription, validation, validationOrError,
} from './common.mjs';

const server = '/database-servers/{database}';
const engine = { ...string, enum: ['mysql', 'postgresql'] };
const instanceType = { ...string, pattern: '^db\\..+$' };
const masterCredentials = object({
  username: { ...string, description: 'Master username for this database server.' },
  password: { ...string, format: 'password', description: 'Generated master password. Save it securely now.' },
});
const credentialsExample = { username: 'ymir', password: '<redacted>' };

export const schemas = {
  DatabaseServer: object({
    id: { ...integer, description: 'Use this ID as the database parameter in server, database and user URLs.' },
    name: string,
    endpoint: { type: ['string', 'null'], description: 'Hostname for database connections. Null until provisioning finishes.' },
    engine,
    locked: { ...boolean, description: 'Whether deletion protection is enabled for the server.' },
    publicly_accessible: { ...boolean, description: 'Whether clients can connect over the internet.' },
    region: string,
    status: ref('ProvisionedResourceStatus'),
    storage: { type: ['integer', 'null'], description: 'Maximum storage in GB. Null for Aurora serverless clusters.' },
    type: { ...string, description: 'RDS instance class or Aurora serverless cluster type.' },
    network: ref('Network'),
    provider: ref('CloudProvider'),
  }, ['id', 'name', 'endpoint', 'engine', 'locked', 'publicly_accessible', 'region', 'status', 'storage', 'type']),
};

export const serverExample = {
  id: 12, name: 'field-notes', endpoint: 'db.example.com', engine: 'mysql', locked: false,
  publicly_accessible: true, region: 'us-east-1', status: 'available', storage: 50, type: 'db.t4g.micro',
  network: { ...networkExample, provider: providerExample, bastion_host: null }, provider: providerExample,
};

export const serverErrors = {
  view: error('You must belong to the database server’s team.'),
  update: error('You need the database:update permission on the server’s team.'),
  delete: error('You need the database:delete permission on the server’s team.'),
  unavailable: error('Wait until the database server is available.', 'The database server is unavailable'),
  deleting: error('Ymir is already deleting the database server.', 'The database server is being deleted'),
  failed: error('The database server failed to provision.', 'The database server is in a failed state'),
  failedOrUnexpectedBody: validationOrError('The server failed or the request includes unexpected fields. Send no request body.', 'password', 'The password field is prohibited.'),
};

const update = {
  402: subscription,
  403: serverErrors.update,
  409: serverErrors.unavailable,
  410: serverErrors.deleting,
};

export const paths = {
  '/teams/{team}/database-servers': {
    get: {
      operationId: 'getTeamDatabaseServers', summary: 'List database servers',
      responses: {
        200: response('Returns the database servers across the team’s cloud providers.', array(ref('DatabaseServer')), [serverExample]),
        403: error('You must belong to the team.'),
      },
    },
  },
  [server]: {
    get: {
      operationId: 'getDatabaseServer', summary: 'Get a database server',
      responses: {
        200: response('Returns the server settings and status without the master credentials.', ref('DatabaseServer'), serverExample),
        403: serverErrors.view,
        410: serverErrors.deleting,
      },
    },
    put: {
      operationId: 'updateDatabaseServer', summary: 'Update a database server',
      requestBody: {
        ...body({ ...object({
          type: { ...instanceType, description: 'An instance class supported by the cloud provider. You can’t switch to Aurora.' },
          storage: { ...integer, maximum: 32768, description: 'Maximum storage in GB, from the current maximum up to 32768.' },
        }, []), additionalProperties: false }, { type: 'db.t4g.small', storage: 100 }),
        required: false,
      },
      responses: {
        202: accepted('Ymir queues an update only if the type or storage changed.'),
        ...update,
        422: validationOrError('Check the type and storage. You can’t update a failed or serverless database server.', 'storage', 'The storage may not be greater than 32768.'),
      },
    },
    delete: {
      operationId: 'deleteDatabaseServer', summary: 'Delete a database server',
      responses: {
        202: accepted('Ymir queued deletion of the server and all its databases without a final snapshot.'),
        402: subscription,
        403: serverErrors.delete,
        409: error('Unlock the server before deleting it.', 'Cannot delete a locked database server'),
        410: serverErrors.deleting,
        422: noBody,
      },
    },
  },
  '/networks/{network}/database-servers': {
    post: {
      operationId: 'createDatabaseServer', summary: 'Create a database server',
      requestBody: body({
        ...object({
          name: {
            ...string, maxLength: 64, pattern: '^(?:-?[A-Za-z0-9])+$',
            description: 'Unique for the provider in this region. Use up to 64 letters, digits and single hyphens. Don’t end with a hyphen.',
          },
          engine,
          type: { ...string, description: 'A supported instance class or the matching cluster type: aurora-mysql for MySQL or aurora-postgresql for PostgreSQL.' },
          publicly_accessible: { ...boolean, default: false, description: 'Set to true for public access. Omit for Aurora, which is always private.' },
          storage: { type: ['integer', 'null'], minimum: 25, maximum: 32768, default: 50, description: 'Maximum storage from 25 to 32768 GB. Omit for Aurora. Instances default to 50 GB if omitted or null.' },
        }, ['name', 'engine', 'type']),
        additionalProperties: false,
        oneOf: [
          { properties: { type: instanceType } },
          ...engine.enum.map(name => ({
            properties: { engine: { const: name }, type: { const: `aurora-${name}` }, storage: { type: 'null' } },
            not: { required: ['publicly_accessible'] },
          })),
        ],
      }, {
        name: 'field-notes', engine: 'mysql', type: 'db.t4g.micro', publicly_accessible: true, storage: 50,
      }),
      responses: {
        201: response('Returns the pending server and its master credentials.', object({
          ...schemas.DatabaseServer.properties, ...masterCredentials.properties,
        }), { ...serverExample, endpoint: null, status: 'pending', ...credentialsExample }),
        402: subscription,
        403: error('You need the database:create permission on the network’s team.'),
        410: error('Choose a network that isn’t being deleted.', 'The network is being deleted'),
        422: validation('Check the name, engine, compatible server type and instance settings.', 'type', 'The selected database type is invalid for the "mysql" engine.'),
      },
    },
  },
  [`${server}/lock`]: {
    post: {
      operationId: 'changeDatabaseServerLock', summary: 'Lock or unlock a database server',
      requestBody: body({ ...object({
        locked: { ...boolean, description: 'Use true to protect the server from deletion or false to unlock it.' },
      }), additionalProperties: false }, { locked: true }),
      responses: {
        202: accepted('Ymir accepted the change to deletion protection.'),
        400: error('Use a JSON boolean, not 0 or 1.', '"locked" must be a boolean'),
        ...update,
        422: validationOrError('The server failed or the locked field is missing or invalid.', 'locked', 'The locked field must be true or false.'),
      },
    },
  },
  [`${server}/rotate-password`]: {
    post: {
      operationId: 'rotateDatabaseServerPassword', summary: 'Rotate the master password',
      responses: {
        200: response('Returns the master username and new password.', masterCredentials, credentialsExample),
        ...update,
        422: serverErrors.failedOrUnexpectedBody,
      },
    },
  },
};
