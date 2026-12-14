import { accepted, error, integer, object, ref, response, string, subscription } from './common.mjs';
import { network, networkUpdateErrors } from './networks.mjs';

export const schemas = {
  BastionHost: object({
    id: { ...integer, description: 'Bastion host ID, distinct from the network ID.' },
    endpoint: { type: ['string', 'null'], description: 'Public DNS name of the EC2 instance, or null before the instance exists.' },
    region: string,
    status: ref('ProvisionedResourceStatus'),
    key_name: { ...string, description: 'Name of the EC2 key pair.' },
    private_key: { ...string, description: 'SSH private key. Keep it secret and out of logs.' },
    public_key: { ...string, description: 'Matching public key in OpenSSH format.' },
  }),
};

const host = {
  id: 9, endpoint: 'bastion.example.com', region: network.region, status: 'available',
  key_name: `ymir-${network.name}`, private_key: '<redacted>', public_key: '<redacted>',
};

export const paths = {
  '/bastion-hosts/{bastionHost}': {
    get: {
      operationId: 'getBastionHost', summary: 'Get a bastion host',
      responses: {
        200: response('Returns the bastion host, including its SSH keys.', ref('BastionHost'), host),
        402: subscription,
        403: error('You must belong to the network’s team.'),
      },
    },
  },
  '/networks/{network}/bastion-host': {
    post: {
      operationId: 'addBastionHost', summary: 'Add a bastion host',
      responses: {
        201: response('Returns the pending host and its SSH keys. Ymir provisions the instance in the background.', ref('BastionHost'), {
          ...host, endpoint: null, status: 'pending',
        }),
        ...networkUpdateErrors,
        409: error('The network already has a bastion host.', 'Network already has a bastion host'),
      },
    },
    delete: {
      operationId: 'removeBastionHost', summary: 'Remove a bastion host',
      responses: {
        202: accepted('Ymir queued deletion of the EC2 instance and key pair.'),
        ...networkUpdateErrors,
        409: error('The network has no bastion host to remove.', "Network doesn't have a bastion host"),
      },
    },
  },
};
