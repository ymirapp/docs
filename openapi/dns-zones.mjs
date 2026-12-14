import { accepted, array, body, error, integer, object, providerExample, ref, response, string, subscription, validation } from './common.mjs';

export const schemas = {
  DnsZone: object({
    id: integer,
    domain_name: { ...string, description: 'Domain or subdomain the zone manages.' },
    name_servers: { ...array(string), description: 'Route 53 name servers for delegation. Empty if the hosted zone is unavailable.' },
    provider: ref('CloudProvider'),
  }, ['id', 'domain_name', 'name_servers']),
};

const zone = {
  id: 22, domain_name: 'shop.example.com',
  name_servers: ['ns-1.example.net.', 'ns-2.example.net.', 'ns-3.example.org.', 'ns-4.example.org.'],
  provider: providerExample,
};

export const paths = {
  '/teams/{team}/zones': {
    get: {
      operationId: 'getTeamDnsZones', summary: 'List DNS zones',
      responses: {
        200: response('Returns the team’s DNS zones across all cloud providers.', array(ref('DnsZone')), [zone]),
        403: error('You must belong to the team.'),
      },
    },
  },
  '/zones/{zone}': {
    get: {
      operationId: 'getDnsZone', summary: 'Get a DNS zone',
      responses: {
        200: response('Returns the zone and its name servers.', ref('DnsZone'), zone),
        403: error('You must belong to the DNS zone’s team.'),
      },
    },
    delete: {
      operationId: 'deleteDnsZone', summary: 'Delete a DNS zone',
      responses: {
        202: accepted('Ymir queued deletion of the Route 53 hosted zone and its records.'),
        402: subscription,
        403: error('You need the dns:delete permission.'),
      },
    },
  },
  '/providers/{provider}/zones': {
    post: {
      operationId: 'createDnsZone', summary: 'Create a DNS zone',
      requestBody: body({ ...object({
        domain_name: {
          ...string, maxLength: 63, not: { enum: ['example.com', 'test.com'] },
          description: 'A domain or subdomain without a protocol, up to 63 characters. It must be unique on the team. Ymir rejects example.com and test.com.',
        },
      }), additionalProperties: false }, { domain_name: zone.domain_name }),
      responses: {
        201: response('Returns the new DNS zone. Creating it does not change delegation.', ref('DnsZone'), zone),
        402: subscription,
        403: error('You need the dns:create permission.'),
        422: validation('Check the domain name and whether this team already has a zone for it.', 'domain_name', 'The given DNS zone domain name needs to be unique to a team.'),
      },
    },
  },
};
