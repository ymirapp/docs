import { body, error, integer, object, ref, response, string, subscription, validation } from './common.mjs';

const payload = { php: 'artisan --version' };
const invocation = { id: 37, payload, status: 'pending', result: null };

export const schemas = {
  Invocation: object({
    id: integer,
    payload: { type: ['object', 'array'], description: 'Input sent to the console function.' },
    status: { ...string, enum: ['pending', 'running', 'finished', 'failed'] },
    result: {
      type: ['object', 'array', 'null'], description: 'Function response, or null when no result is available.',
      properties: {
        exitCode: { ...integer, description: 'Exit code of the console command.' },
        output: { ...string, description: 'Standard output from the command.' },
      },
    },
  }),
};

export const paths = {
  '/projects/{project}/environments/{environment}/invocations': {
    post: {
      operationId: 'createInvocation', summary: 'Create an invocation',
      requestBody: body(object({
        payload: {
          type: ['object', 'array'], minProperties: 1, minItems: 1,
          description: 'Non-empty input for the console function. The CLI uses the php key for PHP commands.',
        },
      }), { payload }),
      responses: {
        201: response('Returns the invocation. Save its ID to check the result.', ref('Invocation'), invocation),
        402: subscription,
        403: error('You need the invocation:create permission.'),
        409: error('Deploy the environment successfully first.', 'The environment has no active deployments'),
        422: validation('Supply a non-empty payload.', 'payload', 'The payload field is required.'),
      },
    },
  },
  '/invocations/{invocation}': {
    get: {
      operationId: 'getInvocation', summary: 'Get an invocation',
      responses: {
        200: response('Returns the latest status and any result.', ref('Invocation'), {
          ...invocation, status: 'finished', result: { exitCode: 0, output: 'Laravel Framework 12.0.0\n' },
        }),
        403: error('Only the user who created the invocation can view it.'),
      },
    },
  },
};
