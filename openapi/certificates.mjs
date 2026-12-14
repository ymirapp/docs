import { accepted, array, body, boolean, error, integer, noBody, object, providerExample, ref, response, string, subscription, validation } from './common.mjs';

export const schemas = {
  Certificate: object({
    id: integer,
    in_use: { ...boolean, description: 'Whether AWS reported this certificate in use at the last refresh.' },
    region: string,
    status: { ...string, enum: ['pending', 'issued', 'failed', 'expired', 'deleted'] },
    domains: { ...array(ref('CertificateDomain')), description: 'Names on the certificate after Ymir combines duplicates and wildcard coverage.' },
    provider: ref('CloudProvider'),
  }, ['id', 'in_use', 'region', 'status']),
  CertificateDomain: object({
    domain_name: string,
    managed: { ...boolean, description: 'Whether Ymir manages DNS validation for this domain.' },
    validated: { ...boolean, description: 'Whether AWS has validated this domain.' },
    validation_record: {
      type: ['object', 'array'],
      oneOf: [ref('DnsValidationRecord'), { type: 'array', maxItems: 0 }],
      description: 'The name, type and value of the validation CNAME, or an empty array when no record is available.',
    },
  }),
};

const domain = { domain_name: 'example.com', managed: false, validated: false, validation_record: [] };
const pending = {
  id: 21, in_use: false, region: 'us-east-1', status: 'pending', domains: [domain], provider: providerExample,
};
const validationRecord = {
  name: '_<validation-name>.example.com', type: 'cname', value: '_<validation-value>.acm-validations.aws',
};

export const paths = {
  '/teams/{team}/certificates': {
    get: {
      operationId: 'getTeamCertificates', summary: 'List certificates',
      responses: {
        200: response('Returns the team’s certificates across all providers and regions.', array(ref('Certificate')), [{
          ...pending, status: 'issued', domains: [{ ...domain, validated: true, validation_record: validationRecord }],
        }]),
        403: error('You must belong to the team.'),
      },
    },
  },
  '/certificates/{certificate}': {
    get: {
      operationId: 'getCertificate', summary: 'Get a certificate',
      responses: {
        200: response('Returns the latest status and domain validation details Ymir has saved.', ref('Certificate'), {
          ...pending, domains: [{ ...domain, validation_record: validationRecord }],
        }),
        403: error('You must belong to the certificate’s team.'),
      },
    },
    delete: {
      operationId: 'deleteCertificate', summary: 'Delete a certificate',
      responses: {
        202: accepted('Ymir queued deletion of the certificate from AWS and Ymir.'),
        402: subscription,
        403: error('You need the certificate:delete permission.'),
        409: error('AWS still reports this certificate in use.', 'The certificate is currently in use'),
        422: noBody,
      },
    },
  },
  '/providers/{provider}/certificates': {
    post: {
      operationId: 'createCertificate', summary: 'Request a certificate',
      requestBody: body({ ...object({
        domains: {
          ...array({ ...string, maxLength: 63 }), minItems: 1,
          description: 'One or more domain names without a protocol, up to 63 characters each. Include both example.com and *.example.com to cover the root and its direct subdomains.',
        },
        region: { ...string, description: 'AWS region supported by the cloud provider.' },
      }), additionalProperties: false }, { domains: [domain.domain_name], region: pending.region }),
      responses: {
        201: response('Ymir saved the pending certificate and queued the request to AWS.', ref('Certificate'), pending),
        402: subscription,
        403: error('You need the certificate:create permission.'),
        422: validation('Check the domain names and region.', 'region', "The given region isn't supported by the cloud provider."),
      },
    },
  },
};
