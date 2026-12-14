import { accepted, array, body, boolean, error, integer, object, providerExample, ref, response, string, subscription, validationOrError } from './common.mjs';

export const schemas = {
  EmailIdentity: object({
    id: integer,
    name: { ...string, description: 'Domain name or email address in lowercase.' },
    type: { ...string, enum: ['domain', 'email'] },
    region: { ...string, description: 'AWS region where the identity is registered with SES.' },
    managed: { ...boolean, description: 'Whether Ymir manages DNS for this identity.' },
    verified: { ...boolean, description: 'Whether SES has verified the identity for sending email.' },
    dkim_authentication_records: {
      ...array(ref('DnsValidationRecord')),
      description: 'DKIM records for a domain. Empty for an email address or when records are unavailable.',
    },
    provider: ref('CloudProvider'),
  }, ['id', 'name', 'type', 'region', 'managed', 'verified', 'dkim_authentication_records']),
};

const identity = {
  id: 24, name: 'example.com', type: 'domain', region: 'us-east-1', managed: false, verified: false,
  dkim_authentication_records: ['<token-1>', '<token-2>', '<token-3>'].map(token => ({
    name: `${token}._domainkey.example.com`, type: 'cname', value: `${token}.dkim.amazonses.com`,
  })),
  provider: providerExample,
};

const invalidIdentity = validationOrError(
  'Check the region and identity. If both domain and email are valid but supplied together, Ymir returns only a message: Cannot submit a request with both domain and email',
  'domain', 'The domain already exists in the us-east-1 region.',
);

export const paths = {
  '/teams/{team}/email-identities': {
    get: {
      operationId: 'getTeamEmailIdentities', summary: 'List email identities',
      responses: {
        200: response('Returns the team’s email identities across all providers and regions.', array(ref('EmailIdentity')), [{
          ...identity, id: 25, name: 'alex@example.com', type: 'email', verified: true, dkim_authentication_records: [],
        }]),
        403: error('You must belong to the team.'),
      },
    },
  },
  '/email-identities/{identity}': {
    get: {
      operationId: 'getEmailIdentity', summary: 'Get an email identity',
      responses: {
        200: response('Returns the identity’s verification status and any DKIM records.', ref('EmailIdentity'), identity),
        403: error('You must belong to the email identity’s team.'),
      },
    },
    delete: {
      operationId: 'deleteEmailIdentity', summary: 'Delete an email identity',
      responses: {
        202: accepted('Ymir queued deletion of the SES identity, its configuration set and any DKIM records Ymir manages.'),
        402: subscription,
        403: error('You need the email:delete permission.'),
      },
    },
  },
  '/providers/{provider}/email-identities': {
    post: {
      operationId: 'createEmailIdentity', summary: 'Create an email identity',
      requestBody: body({
        ...object({
          domain: { ...string, maxLength: 58, description: 'Domain without a protocol, up to 58 characters. Required unless you provide an email address.' },
          email: { ...string, format: 'email', maxLength: 58, description: 'Email address, up to 58 characters. Required unless you provide a domain.' },
          region: { ...string, description: 'AWS region supported by the cloud provider.' },
        }, ['region']),
        oneOf: [{ required: ['domain'] }, { required: ['email'] }],
        additionalProperties: false,
      }, { domain: identity.name, region: identity.region }),
      responses: {
        201: response('Ymir saved the identity. Wait for SES verification before sending email.', ref('EmailIdentity'), identity),
        402: subscription,
        403: error('You need the email:create permission.'),
        422: invalidIdentity,
      },
    },
  },
};
