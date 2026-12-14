import { accepted, array, body, boolean, error, integer, object, ref, response, string, subscription, validation } from './common.mjs';

const types = ['A', 'AAAA', 'CAA', 'CNAME', 'MX', 'NAPTR', 'NS', 'PTR', 'SOA', 'SPF', 'SRV', 'TXT'];
const typePattern = types.join('|').replace(/[A-Z]/g, letter => `[${letter}${letter.toLowerCase()}]`);

export const schemas = {
  DnsRecord: object({
    id: integer,
    name: { ...string, description: 'Full record name in lowercase.' },
    type: { ...string, enum: types },
    value: { ...string, description: 'All values for this name and type, separated by commas.' },
    alias: { type: ['boolean', 'integer'], enum: [false, true, 0, 1], description: 'Whether this is a Route 53 alias. Stored records can use 0 for false and 1 for true.' },
    internal: { ...boolean, description: 'Ymir uses this record internally, for example to validate a certificate.' },
  }),
  DnsValidationRecord: object({
    name: { ...string, description: 'Full name of the CNAME record to publish.' },
    type: { ...string, enum: ['cname'] },
    value: { ...string, description: 'Target of the CNAME record.' },
  }),
};

const record = {
  id: 23, name: 'shop.example.com', type: 'MX', value: '10 mail.example.com,20 mail2.example.com',
  alias: false, internal: false,
};

export const paths = {
  '/zones/{zone}/records': {
    get: {
      operationId: 'getDnsRecords', summary: 'List DNS records',
      responses: {
        200: response('Returns the records Ymir stores for this zone, including internal records.', array(ref('DnsRecord')), [{ ...record, alias: 0 }]),
        403: error('You must belong to the DNS zone’s team.'),
      },
    },
    put: {
      operationId: 'changeDnsRecord', summary: 'Create or update a DNS record',
      requestBody: body({ ...object({
        name: {
          ...string, maxLength: 63, pattern: '^(@|[a-zA-Z0-9_][a-zA-Z0-9_.-]*)$',
          description: 'Use @ for the zone root, a relative name such as www or the full name without a trailing dot. Maximum 63 characters.',
        },
        type: { ...string, pattern: `^(${typePattern})$`, description: `Record type, case-insensitive. Choose from ${types.join(', ')}.` },
        value: { ...string, minLength: 1, description: 'Send all values in one string. Every comma separates values, even in TXT records.' },
      }), additionalProperties: false }, { name: '@', type: 'MX', value: record.value }),
      responses: {
        200: response('Ymir replaced the values of the matching record and queued the Route 53 change.', ref('DnsRecord'), record),
        201: response('Ymir saved a new record and queued the Route 53 change.', ref('DnsRecord'), record),
        402: subscription,
        403: error('You need the dns:update permission.'),
        422: validation('Check the record name, type and value.', 'name', 'The name format is invalid.'),
      },
    },
  },
  '/zones/{zone}/import-records': {
    post: {
      operationId: 'importDnsRecords', summary: 'Import DNS records',
      requestBody: {
        ...body({ ...object({
          subdomains: {
            ...array(string), description: 'Relative or full names to look up. Omit this field or send an empty array to look up only the zone root.',
          },
        }, []), additionalProperties: false }, { subdomains: ['www', 'api.shop.example.com'] }),
        required: false,
      },
      responses: {
        202: accepted('Ymir queued the DNS lookups and import.'),
        402: subscription,
        403: error('You need the dns:update permission.'),
        422: validation('Supply subdomains as an array of strings.', 'subdomains', 'The subdomains must be an array.'),
      },
    },
  },
  '/zones/{zone}/records/{record}': {
    delete: {
      operationId: 'deleteDnsRecord', summary: 'Delete a DNS record',
      responses: {
        202: accepted('Ymir queued deletion of the record and all its values.'),
        402: subscription,
        403: error('You need the dns:delete permission.'),
        404: error('The zone or record was not found, or the record belongs to another zone.', "The DNS record doesn't belong to the DNS zone"),
      },
    },
  },
};
