import { accepted, array, body, error, object, response, string, subscription, validationOrError } from './common.mjs';
import { serverErrors } from './database-servers.mjs';

export const paths = {
  '/database-servers/{database}/databases': {
    get: {
      operationId: 'getDatabases', summary: 'List databases',
      responses: {
        200: response('Returns database names, excluding system databases.', array(string), ['ymir', 'field_notes']),
        403: serverErrors.view,
        409: serverErrors.unavailable,
        410: serverErrors.deleting,
        422: error('The server is private or failed to provision.', 'Cannot perform database operations on a private database'),
      },
    },
    post: {
      operationId: 'createDatabase', summary: 'Create a database',
      requestBody: body({ ...object({
        name: {
          ...string, pattern: '^[A-Za-z0-9_-]+$', maxLength: 255,
          description: 'Use letters, digits, underscores and hyphens. The API accepts up to 255 characters, but the engine can impose a shorter limit.',
        },
      }), additionalProperties: false }, { name: 'field_notes' }),
      responses: {
        202: accepted('Ymir queued creation. If the database already exists, Ymir leaves it unchanged.'),
        402: subscription,
        403: serverErrors.update,
        410: serverErrors.deleting,
        422: validationOrError('The server is private or failed, or the database name is invalid.', 'name', 'The name format is invalid.'),
      },
    },
  },
  '/database-servers/{database}/databases/{name}': {
    delete: {
      operationId: 'deleteDatabase', summary: 'Delete a database',
      responses: {
        202: accepted('Ymir queued deletion. If the database doesn’t exist, the task makes no changes.'),
        402: subscription,
        403: serverErrors.delete,
        409: serverErrors.unavailable,
        410: serverErrors.deleting,
        422: validationOrError('The server must be public and available. Send the name in the URL, not in the body.', 'name', 'The name field is prohibited.'),
      },
    },
  },
};
