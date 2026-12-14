import { body, integer, object, ref, response, string, userExample, validation } from './common.mjs';

const email = { ...string, format: 'email' };

export const schemas = {
  User: object({ id: integer, name: string, email }),
};

export const paths = {
  '/token': {
    post: {
      operationId: 'createAccessToken',
      summary: 'Create an access token',
      security: [],
      requestBody: body({
        ...object({
          email,
          password: { ...string, minLength: 1, format: 'password', writeOnly: true },
          host: { ...string, minLength: 1, description: 'A name for this token, usually the hostname of the client.' },
          authentication_code: {
            type: ['string', 'null'],
            writeOnly: true,
            description: 'The current code from your authenticator app. Required if you use two-factor authentication.',
          },
        }, ['email', 'password', 'host']),
        additionalProperties: false,
      }, { email: userExample.email, password: '<redacted>', host: 'work-laptop' }),
      responses: {
        201: response('Returns the new token in plain text.', object({ access_token: string }), { access_token: '<redacted>' }),
        422: validation('A field is invalid or missing. Login failures appear under email and two-factor failures under authentication_code.', 'email', 'These credentials do not match our records.'),
      },
    },
  },
  '/user': {
    get: {
      operationId: 'getAuthenticatedUser',
      summary: 'Get the authenticated user',
      responses: {
        200: response('Returns the user who owns the access token.', ref('User'), userExample),
      },
    },
  },
};
