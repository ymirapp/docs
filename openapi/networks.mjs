import {
  accepted, array, body, boolean, error, integer, networkExample, noBody, object, providerExample,
  ref, response, string, subscription, validation,
} from './common.mjs';

export const schemas = {
  ProvisionedResourceStatus: {
    ...string, enum: ['pending', 'provisioning', 'available', 'failed', 'deleting', 'delete_failed'],
  },
  Network: object({
    id: integer,
    name: string,
    region: string,
    status: ref('ProvisionedResourceStatus'),
    has_nat_gateway: { ...boolean, description: 'Whether the network is configured with a NAT gateway. Check status for provisioning progress.' },
    provider: ref('CloudProvider'),
    bastion_host: {
      oneOf: [ref('BastionHost'), { type: 'null' }],
      description: 'Includes the SSH private key when a host exists. Null if the network has no bastion host.',
    },
  }, ['id', 'name', 'region', 'status', 'has_nat_gateway']),
};

export const network = { ...networkExample, provider: providerExample, bastion_host: null };
export const deletingNetwork = error('Ymir is already deleting this network.', 'The network is being deleted');
export const networkUpdateErrors = {
  402: subscription,
  403: error('You need the network:update permission.'),
  410: deletingNetwork,
  422: noBody,
};

export const paths = {
  '/teams/{team}/networks': {
    get: {
      operationId: 'getTeamNetworks', summary: 'List networks',
      responses: {
        200: response('Returns the networks across the team’s cloud provider connections.', array(ref('Network')), [network]),
        403: error('You must belong to the team.'),
      },
    },
  },
  '/networks/{network}': {
    get: {
      operationId: 'getNetwork', summary: 'Get a network',
      responses: {
        200: response('Returns the network and its current status.', ref('Network'), network),
        403: error('You must belong to the network’s team.'),
        410: deletingNetwork,
      },
    },
    delete: {
      operationId: 'deleteNetwork', summary: 'Delete a network',
      responses: {
        202: accepted('Ymir queued deletion of the network, including its NAT gateway and bastion host.'),
        402: subscription,
        403: error('You need the network:delete permission.'),
        409: error('The network still has a database server or cache cluster.', 'Cannot delete a network with a database server'),
        410: deletingNetwork,
        422: noBody,
      },
    },
  },
  '/providers/{provider}/networks': {
    post: {
      operationId: 'createNetwork', summary: 'Create a network',
      requestBody: body({ ...object({
        name: {
          ...string, maxLength: 128, pattern: '^(?:-?[A-Za-z0-9])+$',
          description: 'Unique for the provider in this region. Use up to 128 letters, digits and single hyphens. Don’t end with a hyphen.',
        },
        region: { ...string, description: 'AWS region code returned by GET /providers/{provider}/regions.' },
      }), additionalProperties: false }, { name: network.name, region: network.region }),
      responses: {
        201: response('Returns the pending network. Ymir provisions it in the background.', ref('Network'), { ...network, status: 'pending' }),
        402: subscription,
        403: error('You need the network:create permission.'),
        422: validation('Check the network name and region. Send only these two fields.', 'name', 'The name already exists in the us-east-1 region.'),
      },
    },
  },
  '/networks/{network}/nat': {
    post: {
      operationId: 'addNatGateway', summary: 'Add a NAT gateway',
      responses: {
        202: accepted('Ymir queued the addition of a NAT gateway.'),
        ...networkUpdateErrors,
        409: error('The network already has a NAT gateway.', 'Network already has a NAT gateway'),
      },
    },
    delete: {
      operationId: 'removeNatGateway', summary: 'Remove a NAT gateway',
      responses: {
        202: accepted('Ymir queued the removal of the NAT gateway.'),
        ...networkUpdateErrors,
        409: error('The network has no NAT gateway to remove.', "Network doesn't have a NAT gateway"),
      },
    },
  },
};
