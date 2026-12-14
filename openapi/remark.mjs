import { STATUS_CODES } from 'node:http';
import { embedSource } from 'fumadocs-core/mdx-plugins/stringifier';
import { spec } from './index.mjs';

const operations = new Map();
for (const [path, methods] of Object.entries(spec.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    if (operations.has(op.operationId)) throw new Error(`Duplicate operation ID: ${op.operationId}`);
    operations.set(op.operationId, { ...op, method: method.toUpperCase(), path });
  }
}

const code = text => `\`${text}\``;
const fence = (meta, text) => `\`\`\`${meta}\n${text}\n\`\`\``;
const json = value => value.content['application/json'];
const escape = text => text.replace(/[<>{}]/g, '\\$&');

function resolve(schema) {
  if (!schema.$ref) return schema;
  const target = spec.components.schemas[schema.$ref.split('/').at(-1)];
  if (!target) throw new Error(`Unknown schema: ${schema.$ref}`);
  return target;
}

function typeName(schema) {
  const { type, items, oneOf, anyOf } = resolve(schema);
  if (type === 'array' && items) return `array of ${typeName(items)}`;
  if (type) return [type].flat().join(' or ');
  return (oneOf ?? anyOf).map(typeName).join(' or ');
}

function field(name, schema, required) {
  const { description, enum: values, format } = resolve(schema);
  const label = [typeName(schema), format, required ? 'required' : 'optional'].filter(Boolean).join(' · ');
  const details = [escape(schema.description ?? description ?? ''), values?.map(code).join(', ')].filter(Boolean);
  return `- ${code(name)} *${label}* ${details.join(' ')}`.trimEnd();
}

function fields(schema, prefix = '') {
  const target = resolve(schema);
  if (target.type === 'array' && target.items) return fields(target.items, prefix && `${prefix}[].`);
  if (!target.properties && (target.oneOf || target.anyOf)) {
    return (target.oneOf ?? target.anyOf).flatMap(variant => fields(variant, prefix));
  }
  const result = [];
  for (const [name, property] of Object.entries(target.properties ?? {})) {
    const key = prefix + name;
    result.push(field(key, property, target.required?.includes(name)));
    result.push(...fields(property, resolve(property).type === 'array' ? key : `${key}.`));
  }
  if (typeof target.additionalProperties === 'object') {
    const value = target.additionalProperties;
    const description = value.description ?? resolve(value).description ?? 'Value for each key.';
    result.push(`- ${code(`${prefix}*`)} *${typeName(value)}* ${escape(description)}`);
    result.push(...fields(value, `${prefix}*.`));
  }
  return result;
}

function request({ method, path, parameters, requestBody, security }) {
  const url = new URL(spec.servers[0].url + path.replace(/\{(\w+)\}/g, (_, key) => parameters.find(p => p.name === key).example));
  for (const parameter of parameters) {
    if (parameter.in === 'query' && parameter.example !== undefined) url.searchParams.set(parameter.name, parameter.example);
  }
  const parts = [`curl ${method === 'GET' ? '' : `-X ${method} `}'${url}'`];
  if (!security) parts.push('-H "Authorization: Bearer $YMIR_API_TOKEN"');
  parts.push('-H "Accept: application/json"');
  if (requestBody) {
    const payload = JSON.stringify(json(requestBody).example, null, 2).replaceAll("'", "'\\''");
    parts.push('-H "Content-Type: application/json"', `-d '${payload}'`);
  }
  // These GETs can save the user's active team or provision an upload bucket or registry.
  const copy = method === 'GET' && !['/teams/active', '/deployments/{deployment}/artifact', '/deployments/{deployment}/image'].includes(path);
  return fence(`bash title="Example request · cURL"${copy ? ' copy' : ''}`, parts.join(' \\\n  '));
}

function example(status, response) {
  return fence(`json title="${status} ${STATUS_CODES[status]}"`, JSON.stringify(json(response).example, null, 2));
}

function element(name, children, attributes = {}) {
  return {
    type: 'mdxJsxFlowElement', name, children,
    attributes: Object.entries(attributes).map(([name, value]) => ({ type: 'mdxJsxAttribute', name, value })),
  };
}

// Embed ordinary Markdown once for search, MCP and exports. The layout wrappers have no
// source positions, so only the HTML page gets the columns, disclosures and example controls.
export function remarkOperations() {
  return (root, file) => {
    const output = [];
    for (const node of root.children) {
      if (node.type !== 'mdxJsxFlowElement' || !['Operation', 'ApiExample'].includes(node.name)) {
        output.push(node);
        continue;
      }
      const id = node.attributes.find(attr => attr.name === 'id')?.value;
      const op = operations.get(id);
      if (!op) file.fail(`Unknown operation: ${id}`, node);
      if (node.name === 'ApiExample') {
        const status = node.attributes.find(attr => attr.name === 'status')?.value;
        const text = status ? example(status, op.responses[status]) : request(op);
        const nodes = this.parse(text).children;
        embedSource(file, node, text, nodes);
        output.push(...nodes);
        continue;
      }
      const intro = output.pop();
      const heading = output.at(-1);
      if (intro?.type !== 'paragraph' || heading?.depth !== 2 || heading.children[0].value !== op.summary) {
        file.fail(`Expected “## ${op.summary}” and a paragraph before ${id}`, node);
      }
      const responses = Object.entries(op.responses);
      const examples = responses.filter(([, res]) => json(res).example !== undefined);
      const blocks = [`**${op.method}** ${code(op.path)}`];
      for (const location of ['path', 'query']) {
        const params = op.parameters.filter(p => p.in === location);
        if (params.length) {
          blocks.push(location === 'path' ? '**Path parameters**' : '**Query parameters**',
            params.map(p => field(p.name, { ...p.schema, description: p.description }, p.required)).join('\n'));
        }
      }
      if (op.requestBody) {
        blocks.push(op.requestBody.required ? '**JSON body**' : '**Optional JSON body**', fields(json(op.requestBody).schema).join('\n'));
      }
      blocks.push('**Responses**', responses.map(([status, res]) => `- ${code(status)} ${escape(res.description)}`).join('\n'));
      const groups = new Map();
      for (const [status, res] of responses) {
        const list = fields(json(res).schema).join('\n');
        if (!list) continue;
        if (!groups.has(list)) groups.set(list, []);
        groups.get(list).push(status);
      }
      blocks.push('**Response fields**');
      for (const [list, statuses] of groups) blocks.push(statuses.map(code).join(', '), list);
      blocks.push(request(op), ...examples.map(([status, res]) => example(status, res)));
      const text = blocks.join('\n\n');
      const nodes = this.parse(text).children;
      embedSource(file, node, text, nodes);
      const [route, ...details] = nodes.filter(n => n.type !== 'code');
      // Break at path segments on phones without putting invisible characters into copied URLs.
      const segments = op.path.split(/(?=\/)/).flatMap(value => [element('wbr', []), { type: 'text', value }]);
      route.children.pop();
      route.children.push(element('code', segments.slice(1)));
      const [title, ...lists] = details.splice(-1 - 2 * groups.size);
      details.push(element('details', [element('summary', title.children), ...lists]));
      const [curl, ...samples] = nodes.filter(n => n.type === 'code');
      const responsesByStatus = samples.map((sample, index) => element('div', [sample], {
        'data-status': examples[index][0], 'data-lines': String(sample.value.split('\n').length),
      }));
      output.push(element('section', [
        route,
        element('div', [intro], { className: 'api-intro' }),
        element('div', [curl, element('ResponseExamples', responsesByStatus, { title: op.summary })], { className: 'api-samples' }),
        element('div', details, { className: 'api-details' }),
      ], { className: 'api-operation', 'data-method': op.method }));
    }
    root.children = output;
  };
}
