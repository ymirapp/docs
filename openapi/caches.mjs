import {
  accepted, array, body, error, integer, noBody, object, providerExample, ref, response, string, subscription, validation, validationOrError,
} from './common.mjs';
import { deletingNetwork, network } from './networks.mjs';

const engine = { ...string, enum: ['redis', 'valkey'] };
const type = { ...string, description: 'ElastiCache node type. Use a key from GET /providers/{provider}/caches/types.' };

export const schemas = {
  Cache: object({
    id: integer,
    name: string,
    engine,
    type,
    region: string,
    status: ref('ProvisionedResourceStatus'),
    endpoint: { type: ['string', 'null'], description: 'Private hostname of the primary node. Null until the cluster is available.' },
    provider: ref('CloudProvider'),
    network: ref('Network'),
  }, ['id', 'name', 'engine', 'type', 'region', 'status', 'endpoint']),
};

const settings = { name: 'field-notes', engine: 'valkey', type: 'cache.t4g.micro' };
const pending = {
  id: 11, ...settings, region: network.region, status: 'pending', endpoint: null,
  provider: providerExample, network,
};
const available = {
  ...pending, status: 'available', endpoint: 'cache.example.com', network: { ...network, has_nat_gateway: true },
};
const deleting = error('Ymir is already deleting this cache.', 'The cache is being deleted');

export const paths = {
  '/teams/{team}/caches': {
    get: {
      operationId: 'getTeamCaches', summary: 'List caches',
      responses: {
        200: response('Returns the cache clusters across the team’s cloud provider connections.', array(ref('Cache')), [available]),
        403: error('You must belong to the team.'),
      },
    },
  },
  '/caches/{cache}': {
    get: {
      operationId: 'getCache', summary: 'Get a cache',
      responses: {
        200: response('Returns the cache cluster and its current status.', ref('Cache'), available),
        403: error('You must belong to the team that owns the cache’s network.'),
        410: deleting,
      },
    },
    put: {
      operationId: 'updateCache', summary: 'Update a cache',
      requestBody: body(object({ type }), { type: 'cache.t4g.small' }),
      responses: {
        202: accepted('Ymir queues a change only if the requested type differs from the current type.'),
        402: subscription,
        403: error('You need the cache:update permission.'),
        409: error('The cache must be available before you can update it.', 'The cache is unavailable'),
        410: deleting,
        422: validationOrError('A missing or invalid type returns field errors. A failed cache returns only a message.', null, 'The cache is in a failed state'),
      },
    },
    delete: {
      operationId: 'deleteCache', summary: 'Delete a cache',
      responses: {
        202: accepted('Ymir queued deletion of the cache cluster.'),
        402: subscription,
        403: error('You need the cache:delete permission.'),
        410: deleting,
        422: noBody,
      },
    },
  },
  '/networks/{network}/caches': {
    post: {
      operationId: 'createCache', summary: 'Create a cache',
      requestBody: body({ ...object({
        name: {
          ...string, maxLength: 40, pattern: '^(?:-?[A-Za-z0-9])+$',
          description: 'Unique across the provider’s networks in this region. Use up to 40 letters, digits and single hyphens. Don’t end with a hyphen.',
        },
        engine,
        type,
      }), additionalProperties: false }, settings),
      responses: {
        201: response('Returns the pending cache. Ymir also queues a NAT gateway if the network lacks one.', ref('Cache'), pending),
        402: subscription,
        403: error('You need the cache:create permission.'),
        410: deletingNetwork,
        422: validation('Check the cache name, engine and type. Send only these three fields.', 'engine', 'The selected engine is invalid.'),
      },
    },
  },
};
