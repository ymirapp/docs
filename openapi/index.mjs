import { array, error, integer, object, string } from './common.mjs';
import * as account from './account.mjs';
import * as bastionHosts from './bastion-hosts.mjs';
import * as caches from './caches.mjs';
import * as certificates from './certificates.mjs';
import * as providers from './cloud-providers.mjs';
import * as databases from './databases.mjs';
import * as databaseServers from './database-servers.mjs';
import * as databaseUsers from './database-users.mjs';
import * as deployments from './deployments.mjs';
import * as records from './dns-records.mjs';
import * as zones from './dns-zones.mjs';
import * as identities from './email-identities.mjs';
import * as environments from './environments.mjs';
import * as invocations from './invocations.mjs';
import * as networks from './networks.mjs';
import * as projects from './projects.mjs';
import * as secrets from './secrets.mjs';
import * as teams from './teams.mjs';

const resources = {
  Account: account, Teams: teams, 'Cloud providers': providers,
  Projects: projects, Environments: environments, Deployments: deployments,
  Invocations: invocations, Secrets: secrets, Networks: networks, 'Bastion hosts': bastionHosts,
  Caches: caches, 'Database servers': databaseServers, Databases: databases, 'Database users': databaseUsers,
  'DNS zones': zones, 'DNS records': records, Certificates: certificates, 'Email identities': identities,
};

const id = (example, description) => ({ schema: integer, example, description });
const parameters = {
  team: id(3, 'Team ID.'),
  provider: id(5, 'Cloud provider connection ID.'),
  project: id(42, 'Project ID from ymir.yml.'),
  environment: { schema: { ...string, pattern: '^[a-z0-9-]+$' }, example: 'staging', description: 'Environment name, such as staging or production.' },
  deployment: id(1842, 'Numeric deployment ID, not the UUID.'),
  invocation: id(37, 'Invocation ID.'),
  secret: id(31, 'Secret ID, not the name.'),
  network: id(8, 'Network ID.'),
  bastionHost: id(9, 'Bastion host ID.'),
  cache: id(11, 'Cache cluster ID.'),
  database: id(12, 'Database server ID.'),
  name: { schema: { ...string, pattern: '^[A-Za-z0-9_-]+$' }, example: 'field_notes', description: 'Name of the database on this server.' },
  user: id(7, 'Database user ID.'),
  certificate: id(21, 'Certificate ID.'),
  zone: id(22, 'DNS zone ID.'),
  record: id(23, 'Record ID within the zone.'),
  identity: id(24, 'Email identity ID.'),
};

const validationFields = {
  message: string,
  errors: { type: 'object', additionalProperties: array(string), description: 'Validation messages keyed by field name.' },
};
const schemas = {
  Error: object({ message: string }),
  ValidationError: object(validationFields),
  UnprocessableEntity: object(validationFields, ['message']),
};
const paths = {};
for (const [tag, resource] of Object.entries(resources)) {
  for (const [name, schema] of Object.entries(resource.schemas ?? {})) {
    if (schemas[name]) throw new Error(`Duplicate schema: ${name}`);
    schemas[name] = schema;
  }
  for (const [path, methods] of Object.entries(resource.paths)) {
    const params = Array.from(path.matchAll(/\{(\w+)\}/g), ([, name]) => ({
      name, in: 'path', required: true, ...parameters[name],
    }));
    paths[path] ??= {};
    for (const [method, operation] of Object.entries(methods)) {
      if (paths[path][method]) throw new Error(`Duplicate operation: ${method} ${path}`);
      paths[path][method] = {
        ...operation,
        tags: [tag],
        parameters: [...params, ...operation.parameters ?? []],
        responses: {
          ...(!operation.security && { 401: error('The API token is missing or invalid.') }),
          ...(params.length && { 404: error('The requested resource was not found.') }),
          429: error('Rate limit reached. Wait before retrying.'),
          ...operation.responses,
        },
      };
    }
  }
}

export const spec = {
  openapi: '3.1.0',
  info: { title: 'Ymir HTTP API', version: '1.0.0', description: 'Manage Ymir resources and deployments. All examples use synthetic data.' },
  servers: [{ url: 'https://ymirapp.com/api' }],
  security: [{ bearerAuth: [] }],
  paths,
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } }, schemas },
};
