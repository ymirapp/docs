import { accepted, array, body, boolean, error, integer, keyed, object, providerExample, ref, response, string, subscription, validation } from './common.mjs';

const project = { id: 42, name: 'field-notes', region: 'us-east-1', provider: providerExample };
const projectFields = { id: integer, name: string, region: string, provider: ref('CloudProvider') };
const slug = { ...string, pattern: '^(?:-?[a-zA-Z0-9])+$' };
const member = error('You must belong to the project’s team.');
const settings = { type: ['object', 'array', 'null'], maxItems: 0 };
export const nonEmptyEnvironments = { type: ['object', 'array'], minProperties: 1, minItems: 1 };
const hasEnvironments = object({ environments: nonEmptyEnvironments });

export const configurationFields = {
  id: { ...integer, description: 'Must match the project ID in the URL.' },
  name: { ...string, description: 'Must match the project name.' },
  type: { ...string, enum: ['bedrock', 'laravel', 'radicle', 'wordpress'] },
  environments: {
    type: ['object', 'array', 'null'], additionalProperties: settings, items: settings,
    description: 'Settings keyed by environment name. For names numbered consecutively from 0, you can send an array in that order. Use null or an empty object for an environment’s defaults.',
  },
};

export const schemas = {
  Project: object(projectFields, ['id', 'name', 'region']),
  ProjectDetails: object({
    ...projectFields,
    repository_uri: { type: ['string', 'null'], description: 'Amazon ECR repository for container images, or null if the project has no repository.' },
  }, ['id', 'name', 'region', 'repository_uri']),
};

export const paths = {
  '/teams/{team}/projects': {
    get: {
      operationId: 'getTeamProjects', summary: 'List team projects',
      responses: {
        200: response('Returns the team’s projects across all cloud providers, or an empty array if it has none.', array(ref('Project')), [project]),
        403: error('You must belong to this team.'),
      },
    },
  },
  '/projects/{project}': {
    get: {
      operationId: 'getProject', summary: 'Get a project',
      responses: {
        200: response('Returns the project and its container image repository URI.', ref('ProjectDetails'), {
          ...project, repository_uri: 'registry.example.com/field-notes',
        }),
        403: member,
      },
    },
    delete: {
      operationId: 'deleteProject', summary: 'Delete a project',
      requestBody: {
        ...body({ ...object({
          delete_resources: { ...boolean, default: false, description: 'Set to true to also delete the environments’ AWS resources and the project’s container image repository.' },
        }, []), additionalProperties: false }, { delete_resources: false }),
        required: false,
      },
      responses: {
        202: accepted('Ymir queued deletion of all environments and the project. The project can remain listed until its environments are gone.'),
        402: subscription,
        403: error('You need the project:delete permission on the project’s team.'),
        409: error('Deleting AWS resources requires a connected cloud provider.', 'Connect or reconnect the cloud provider before deleting the project resources or delete the project without its resources'),
        422: validation('Send only the optional delete_resources boolean.', 'delete_resources', 'The delete resources field must be true or false.'),
      },
    },
  },
  '/providers/{provider}/projects': {
    post: {
      operationId: 'createProject', summary: 'Create a project',
      requestBody: body({ ...object({
        name: { ...slug, maxLength: 25, description: 'Unique within the team and region. Use up to 25 letters, digits and single hyphens, with no trailing hyphen. Ymir stores the name in lowercase.' },
        region: { ...string, description: 'AWS region code returned by GET /providers/{provider}/regions.' },
        environments: {
          ...array({ ...slug, maxLength: 12 }), maxItems: 2, default: ['staging', 'production'],
          description: 'Up to two names of at most 12 characters each. Use the same characters as the project name. Send an empty array to create none.',
        },
      }, ['name', 'region']), additionalProperties: false }, { name: 'field-notes', region: 'us-east-1', environments: ['staging'] }),
      responses: {
        201: response('Returns the project. Ymir provisions each requested environment in the background.', ref('Project'), project),
        402: subscription,
        403: error('You need the project:create permission on the cloud provider’s team.'),
        422: validation('Check the project name, region and initial environment names.', 'name', 'The name already exists in the us-east-1 region.'),
      },
    },
  },
  '/projects/{project}/validate-configuration': {
    post: {
      operationId: 'validateConfiguration', summary: 'Validate a project configuration',
      requestBody: body({
        ...object({
          configuration: {
            ...object(configurationFields, []),
            if: hasEnvironments,
            then: { required: ['id', 'name', 'type'] },
            minProperties: 1, description: 'Contents of ymir.yml as JSON. Checking an environment requires id, name, type and its entry in environments.',
          },
          environments: {
            ...array({ type: ['string', 'number', 'boolean'] }),
            description: 'Names to check, in order. Ymir converts scalar names to strings. Omit this list or send an empty array to check all configured environments.',
          },
        }, ['configuration']),
        if: object({ environments: { type: 'array', minItems: 1 } }),
        then: object({ configuration: hasEnvironments }),
      }, {
        configuration: {
          id: 42, name: 'field-notes', type: 'wordpress',
          environments: { staging: { deployment: 'image', php: '8.3' } },
        },
        environments: ['staging'],
      }),
      responses: {
        200: response('Returns warnings keyed by environment name. If the names are consecutive numbers starting at 0, Ymir returns an array in that order. An empty array means no environments were selected.', keyed(object({ warnings: array(string) })), {
          staging: { warnings: ['The "php" option is ignored when the "deployment" option is set to "image"'] },
        }),
        403: member,
        422: validation('Check the configuration and selection. Each selected environment must exist in both the project and the configuration.', 'configuration', '"id" required in the project configuration'),
      },
    },
  },
};
