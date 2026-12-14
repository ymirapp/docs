import { accepted, array, body, integer, object, ref, response, string, subscription, validationOrError } from './common.mjs';
import { serverErrors, serverExample } from './database-servers.mjs';

const user = { id: 7, username: 'notes_app', created_at: '2026-10-08T13:30:00.000000Z' };
const password = { ...string, format: 'password', description: 'Generated password for this database user. Save it securely now.' };
const credentials = { username: user.username, password: '<redacted>' };
const unavailable = { 409: serverErrors.unavailable, 410: serverErrors.deleting };

export const schemas = {
  DatabaseUser: object({
    id: { ...integer, description: 'Database user ID, not a Ymir team member ID.' },
    username: string,
    created_at: { ...string, format: 'date-time' },
    database_server: ref('DatabaseServer'),
  }, ['id', 'username', 'created_at']),
};

export const paths = {
  '/database-servers/{database}/users': {
    get: {
      operationId: 'getDatabaseUsers', summary: 'List database users',
      responses: {
        200: response('Returns users managed by Ymir, without passwords.', array(ref('DatabaseUser')), [user]),
        403: serverErrors.view,
        ...unavailable,
        422: serverErrors.failed,
      },
    },
    post: {
      operationId: 'createDatabaseUser', summary: 'Create a database user',
      requestBody: body({ ...object({
        username: {
          ...string, pattern: '^[A-Za-z0-9_-]+$', maxLength: 32,
          description: 'Use up to 32 letters, digits, underscores and hyphens. Choose a unique name on this server, distinct from the master username.',
        },
        databases: {
          ...array(string),
          description: 'Database names to grant access to on a public server. Omitting this field or sending an empty array grants access to all MySQL databases or all currently listed PostgreSQL databases.',
        },
      }, ['username']), additionalProperties: false }, { username: user.username, databases: ['field_notes'] }),
      responses: {
        201: response('Returns the database user and generated password. On public servers, Ymir queues account creation and grants.', object({
          ...schemas.DatabaseUser.properties, password,
        }), { ...user, database_server: serverExample, password: credentials.password }),
        402: subscription,
        403: serverErrors.update,
        ...unavailable,
        422: validationOrError('Check the server status, username and list of database names. The username must be unique on this server.', 'username', 'The given username already exists on the database server.'),
      },
    },
  },
  '/database-servers/{database}/users/{user}/rotate-password': {
    post: {
      operationId: 'rotateDatabaseUserPassword', summary: 'Rotate a database user’s password',
      responses: {
        200: response('Returns the username and new password. On a private server, only the password stored by Ymir changes.', object({ username: string, password }), credentials),
        402: subscription,
        403: serverErrors.update,
        ...unavailable,
        422: serverErrors.failedOrUnexpectedBody,
      },
    },
  },
  '/database-servers/{database}/users/{user}': {
    delete: {
      operationId: 'deleteDatabaseUser', summary: 'Delete a database user',
      responses: {
        202: accepted('Ymir queued removal of the user. On a private server, this removes only the Ymir record.'),
        402: subscription,
        403: serverErrors.delete,
        ...unavailable,
        422: validationOrError('The server failed or the request includes unexpected fields. Send no request body.', 'username', 'The username field is prohibited.'),
      },
    },
  },
};
