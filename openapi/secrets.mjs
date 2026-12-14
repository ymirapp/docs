import { accepted, array, body, error, integer, noBody, object, ref, response, string, subscription, validation } from './common.mjs';

const secret = { id: 31, name: 'MAIL_PASSWORD', updated_at: '2026-10-08T13:40:00.000000Z' };
const write = { 402: subscription, 403: error('You need the environment:update permission.') };

export const schemas = {
  Secret: object({ id: integer, name: string, updated_at: { ...string, format: 'date-time' } }),
};

export const paths = {
  '/projects/{project}/environments/{environment}/secrets': {
    get: {
      operationId: 'getSecrets', summary: 'List secrets',
      responses: {
        200: response('Returns secret metadata without the values.', array(ref('Secret')), [secret]),
        403: error('You must belong to the project’s team.'),
      },
    },
    put: {
      operationId: 'changeSecret', summary: 'Create or update a secret',
      requestBody: body({
        ...object({
          name: { ...string, description: 'Uppercase name. The YMIR_ prefix and AWS environment variable names are reserved.' },
          value: { ...string, writeOnly: true, minLength: 1, description: 'Ymir trims leading and trailing whitespace.' },
        }),
        additionalProperties: false,
      }, { name: secret.name, value: '<redacted>' }),
      responses: {
        200: response('Ymir updated the existing secret.', ref('Secret'), secret),
        201: response('Ymir created a new secret.', ref('Secret'), secret),
        ...write,
        422: validation('Check the name and value.', 'value', 'The value field is required.'),
      },
    },
  },
  '/secrets/{secret}': {
    delete: {
      operationId: 'deleteSecret', summary: 'Delete a secret',
      responses: { 202: accepted('Ymir deleted the saved secret.'), ...write, 422: noBody },
    },
  },
};
