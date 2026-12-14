import { accepted, array, body, boolean, error, integer, keyed, object, ref, response, string, subscription, validation, validationOrError } from './common.mjs';

const environments = '/projects/{project}/environments';
const environment = `${environments}/{environment}`;
const member = error('You must belong to the project’s team.');
const created = {
  id: 31, name: 'staging', full_name: 'ymir-field-notes-staging',
  public_store_domain_name: 'ymir-field-notes-staging-assets-1791466800.s3.us-east-1.amazonaws.com',
  vanity_domain_name: 'sunny-field-000000000000.ymirsites.com',
  gateway: null, content_delivery_network: null,
};
const staging = {
  ...created,
  gateway: { id: 24, name: created.full_name, type: 'http', domain_name: 'example.execute-api.us-east-1.amazonaws.com' },
  content_delivery_network: { id: 26, domain_name: 'dexample.cloudfront.net', status: 'available' },
};

// Empty maps from the API serialize as [] rather than {}.
const mapOrEmpty = { type: ['object', 'array'], maxItems: 0 };
const series = { ...mapOrEmpty, additionalProperties: { type: 'number' } };
const cost = { type: 'number', description: 'Estimated cost in USD for the selected period.' };
const requests = { ...series, description: 'Request counts by timestamp.' };

export const schemas = {
  Environment: object({
    id: integer,
    name: { ...string, description: 'Use this name in environment URLs.' },
    full_name: { ...string, description: 'Name Ymir uses as a prefix for AWS resources.' },
    public_store_domain_name: { ...string, description: 'S3 bucket domain for assets and uploads.' },
    vanity_domain_name: { ...string, description: 'Domain name Ymir assigns to the environment.' },
    gateway: {
      ...object({ id: integer, name: string, type: { ...string, enum: ['http', 'rest'] }, domain_name: string }),
      type: ['object', 'null'], description: 'API Gateway details, or null if the environment has no gateway.',
    },
    content_delivery_network: {
      ...object({ id: integer, domain_name: { type: ['string', 'null'] }, status: ref('ProvisionedResourceStatus') }),
      type: ['object', 'null'], description: 'CloudFront distribution. Its domain name can be null while setup is pending.',
    },
  }, ['id', 'name', 'full_name', 'public_store_domain_name', 'vanity_domain_name']),
  EnvironmentFunctionMetrics: {
    ...object({
      avg_duration: { ...series, description: 'Average duration in milliseconds per invocation.' },
      duration: { ...series, description: 'Total duration in milliseconds per interval.' },
      errors: { ...series, description: 'Failed invocations per interval.' },
      invocations: { ...series, description: 'Invocations per interval.' },
      cost_duration: cost,
      cost_invocations: cost,
    }),
    ...mapOrEmpty, description: 'An empty array means the Lambda function is unavailable.',
  },
  EnvironmentMetrics: {
    ...object({
      cdn: {
        ...object({
          bandwidth: { ...series, description: 'Bytes downloaded per interval.' },
          requests, cost_bandwidth: cost, cost_requests: cost,
        }),
        ...mapOrEmpty, description: 'CloudFront metrics, or an empty array before the distribution has an ID.',
      },
      gateway: {
        ...object({ requests, cost_requests: cost }), ...mapOrEmpty,
        description: 'HTTP API metrics. An empty array means a REST API or a gateway without an ID.',
      },
      console: ref('EnvironmentFunctionMetrics'),
      website: ref('EnvironmentFunctionMetrics'),
      queues: {
        ...keyed(ref('EnvironmentFunctionMetrics')), minItems: 1,
        description: 'Lambda metrics keyed by queue function name. Ymir returns an array if the names run consecutively from 0.',
      },
    }, []),
    ...mapOrEmpty,
  },
};

export const paths = {
  [environments]: {
    get: {
      operationId: 'getEnvironments', summary: 'List environments',
      responses: {
        200: response('Returns the project’s environments, or an empty array if there are none.', array(ref('Environment')), [staging]),
        403: member,
      },
    },
    post: {
      operationId: 'createEnvironment', summary: 'Create an environment',
      requestBody: body({ ...object({
        name: {
          ...string, maxLength: 12, pattern: '^(?:-?[a-zA-Z0-9])+$',
          description: 'Unique within the project. Use up to 12 letters, digits and single hyphens, with no trailing hyphen. Ymir stores the name in lowercase.',
        },
      }), additionalProperties: false }, { name: 'staging' }),
      responses: {
        201: response('Returns the new environment before its AWS resources are ready.', ref('Environment'), created),
        402: subscription,
        403: error('You need the environment:create permission on the project’s team.'),
        422: validation('Choose a valid name that the project doesn’t already use.', 'name', 'The given environment name already exists for this project.'),
      },
    },
  },
  [environment]: {
    get: {
      operationId: 'getEnvironment', summary: 'Get an environment',
      responses: {
        200: response('Returns the environment’s domain names and information about its gateway and CloudFront distribution.', ref('Environment'), staging),
        403: member,
      },
    },
    delete: {
      operationId: 'deleteEnvironment', summary: 'Delete an environment',
      requestBody: {
        ...body({ ...object({
          delete_resources: { ...boolean, default: false, description: 'Set to true to delete the environment’s AWS resources, including the S3 buckets and their contents.' },
        }, []), additionalProperties: false }, { delete_resources: false }),
        required: false,
      },
      responses: {
        202: accepted('Ymir queued deletion. The environment can remain listed until its resources are gone.'),
        402: subscription,
        403: error('You need the environment:delete permission on the project’s team.'),
        409: error('Deleting AWS resources requires a connected cloud provider.', 'Connect or reconnect the cloud provider before deleting the environment resources or delete the environment without its resources'),
        410: error('Ymir is already deleting the environment.'),
        422: validation('Send only the optional delete_resources boolean.', 'delete_resources', 'The delete resources field must be true or false.'),
      },
    },
  },
  [`${environment}/logs`]: {
    get: {
      operationId: 'getEnvironmentLogs', summary: 'Get environment logs',
      parameters: [
        {
          name: 'function', in: 'query', required: true, schema: string, example: 'website',
          description: 'Use website, console or the name of a queue function. The built-in functions take precedence if a queue has the same name.',
        },
        {
          name: 'since', in: 'query', required: true, schema: { ...integer, format: 'int64', minimum: 0 }, example: 1791466800000,
          description: 'Inclusive start time in milliseconds since the Unix epoch. Use 0 for all retained events.',
        },
        {
          name: 'limit', in: 'query', schema: { ...integer, minimum: 1, maximum: 10000 }, example: 20,
          description: 'Return at most this many of the newest matching events, from 1 to 10000. Omit to request all matches.',
        },
        {
          name: 'order', in: 'query', schema: { ...string, enum: ['asc', 'desc'], default: 'asc' }, example: 'desc',
          description: 'Order after applying the limit. Defaults to oldest first.',
        },
      ],
      responses: {
        200: response('Returns matching events, or an empty array if the log group is missing or no events match.', array(object({
          id: { ...string, description: 'CloudWatch event ID.' },
          timestamp: { ...integer, format: 'int64', description: 'Event time in milliseconds since the Unix epoch.' },
          message: string,
        })), [{ id: 'event-1', timestamp: 1791466800420, message: 'Page cache refreshed' }]),
        403: member,
        422: validationOrError('Invalid filters or a timeout. If you get “Too many log events requested”, increase since or lower the limit.', 'limit', 'The limit must be between 1 and 10000.'),
      },
    },
  },
  [`${environment}/metrics`]: {
    get: {
      operationId: 'getEnvironmentMetrics', summary: 'Get environment metrics',
      parameters: [{
        name: 'period', in: 'query', required: true, example: '1h',
        schema: { ...string, enum: ['1m', '5m', '30m', '1h', '8h', '1d', '3d', '7d', '1mo'] },
        description: 'Time range to query. The suffix m means minutes and mo means months.',
      }],
      responses: {
        200: response('Returns metrics for configured resources only, or an empty array if there are none. Each series maps ISO 8601 timestamps to numbers and is an empty array when there are no samples.', ref('EnvironmentMetrics'), {
          website: {
            avg_duration: { '2026-10-08T13:40:00+00:00': 100 },
            duration: { '2026-10-08T13:40:00+00:00': 1000 },
            errors: [], invocations: { '2026-10-08T13:40:00+00:00': 10 },
            cost_duration: 0.0000166667, cost_invocations: 0.000002,
          },
        }),
        403: member,
        422: validation('Choose a supported period.', 'period', 'The selected period is invalid.'),
      },
    },
  },
  [`${environment}/signed-uploads`]: {
    post: {
      operationId: 'getSignedUploads', summary: 'Sign file uploads',
      requestBody: {
        ...body({ ...object({
          uploads: array({ ...object({
            path: { ...string, minLength: 1, description: 'File path in the public bucket. Ymir removes leading slashes and adds the uploads/ prefix if missing.' },
          }), additionalProperties: false }),
        }, []), additionalProperties: false }, { uploads: [{ path: 'images/cover.jpg' }] }),
        required: false,
      },
      responses: {
        200: response('Returns one signed request per original path. Ymir returns an array if the paths run consecutively from 0, or an empty array if uploads is empty or omitted.', keyed(object({
          uri: { ...string, format: 'uri', description: 'Presigned S3 PUT URL, valid for up to two hours.' },
          headers: { type: 'object', additionalProperties: array(string), description: 'Header names mapped to lists of values to send with the file.' },
        })), {
          'images/cover.jpg': {
            uri: 'https://uploads.example.com/uploads/images/cover.jpg',
            headers: { Host: ['uploads.example.com'], 'x-amz-acl': ['public-read'] },
          },
        }),
        403: member,
        422: validation('Send only a nonempty string path for each upload.', 'uploads.0.path', 'The uploads.0.path field is required.'),
      },
    },
  },
  [`${environment}/variables`]: {
    get: {
      operationId: 'getEnvironmentVariables', summary: 'Get environment variables',
      responses: {
        200: response('Returns the website function’s variables keyed by name, or an empty array if there are none.', {
          ...mapOrEmpty, additionalProperties: string,
        }, { APP_ENV: 'staging', LOG_LEVEL: 'info' }),
        403: member,
        404: error('The project or environment doesn’t exist, or Ymir has no website function for this environment.', 'No cloud function found for the environment'),
        422: error('Ymir found the website function in the environment, but not in AWS.', "The lambda function doesn't exist on the cloud provider"),
      },
    },
    put: {
      operationId: 'changeEnvironmentVariables', summary: 'Change environment variables',
      requestBody: body(object({
        variables: {
          type: 'object', minProperties: 1, additionalProperties: string,
          description: 'At least one variable name and value. Send strings. Ymir trims surrounding whitespace and ignores reserved names.',
        },
        overwrite: { ...boolean, default: false, description: 'By default, Ymir merges your changes into each function’s variables. Set to true to replace the entire set, removing omitted variables.' },
      }, ['variables']), { variables: { LOG_LEVEL: 'info' }, overwrite: false }),
      responses: {
        202: accepted('Ymir queued the updates. This does not confirm that every function has been updated.'),
        402: subscription,
        403: error('You need the environment:update permission on the project’s team.'),
        422: validationOrError('Check the variables and overwrite flag. The environment must also have a website function in AWS.', 'variables', 'The variables field is required.'),
      },
    },
  },
  [`${environment}/invalidate-cache`]: {
    post: {
      operationId: 'invalidateEnvironmentCache', summary: 'Invalidate the environment cache',
      requestBody: {
        ...body({ ...object({
          paths: { ...array(string), default: ['*'], description: 'CloudFront paths. Ymir adds a leading slash if missing. Omit to invalidate all paths. An empty array invalidates nothing.' },
        }, []), additionalProperties: false }, { paths: ['/images/cover.jpg', '/posts/*'] }),
        required: false,
      },
      responses: {
        202: accepted('Ymir accepted the request. CloudFront can take time to invalidate the cached files.'),
        402: subscription,
        403: error('You need the deployment:create permission on the project’s team.'),
        422: validationOrError('Send paths as an array of strings. The environment must also have a CloudFront distribution in AWS.', 'paths', 'The paths must be an array.'),
      },
    },
  },
};
