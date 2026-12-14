// Compare the actual downloads, search results and heading links after `next build`.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const artifact = path => readFile(`.next/server/app/${path}`, 'utf8');
const spec = JSON.parse(await artifact('openapi.json.body'));
const { pages } = JSON.parse(await readFile('content/docs/api-reference/meta.json', 'utf8'));
const full = await artifact('llms-full.txt.body');
const sections = new Map();
const require = createRequire(import.meta.url);
const { routeModule } = require('../.next/server/app/api/search/route.js');
await routeModule.ensureUserland();

async function search(query) {
  const response = await routeModule.userland.GET(new Request(`https://docs.ymirapp.com/api/search?query=${encodeURIComponent(query)}`));
  return response.json();
}

for (const slug of pages) {
  const html = await artifact(`api-reference/${slug}.html`);
  const markdown = await artifact(`llms.mdx/api-reference/${slug}/content.md.body`);
  assert.doesNotMatch(markdown, /<(?:Operation|ApiExample)|title="[^"]+" copy/);
  assert.ok(full.includes(markdown.trim()), `${slug} in llms-full.txt`);
  if (slug === 'overview') continue;

  for (const section of markdown.split(/^## /m).slice(1)) {
    const [, method, path] = section.match(/^\*\*(\w+)\*\* `([^`]+)`$/m);
    const op = spec.paths[path][method.toLowerCase()];
    const [, heading, id] = section.match(/^(.+) \[#([^\]]+)\]/);
    assert.equal(heading, op.summary);
    assert.ok(html.includes(`<h2 id="${id}"`) && html.includes(`value="#${id}"`), `${heading} link and picker`);
    const results = await search(heading);
    assert.ok(results.some(item => item.type === 'heading' && item.url === `/api-reference/${slug}#${id}`), `${heading} search result`);
    assert.ok(!sections.has(op.operationId), `duplicate ${op.operationId}`);
    sections.set(op.operationId, section);

    assert.equal(section.includes('Authorization: Bearer $YMIR_API_TOKEN'), path !== '/token', heading);
    for (const param of op.parameters) {
      assert.ok(param.schema && param.example !== undefined && section.includes(`\`${param.name}\``), `${heading} ${param.name}`);
    }
    if (op.requestBody) {
      const body = section.match(/-d '([\s\S]+?)'\n```/)[1].replaceAll("'\\''", "'");
      assert.deepEqual(JSON.parse(body), op.requestBody.content['application/json'].example, `${heading} body`);
    }
    const examples = [...section.matchAll(/```json title="(\d+) [^"]+"\n([\s\S]*?)\n```/g)];
    for (const [code, response] of Object.entries(op.responses)) {
      assert.ok(section.includes(`- \`${code}\` `), `${heading} ${code}`);
      const { example } = response.content['application/json'];
      if (code.startsWith('2')) assert.notEqual(example, undefined, `${heading} ${code} example`);
      if (example === undefined) continue;
      const sample = examples.find(match => match[1] === code);
      assert.deepEqual(JSON.parse(sample[2]), example, `${heading} ${code} example`);
    }
  }
}

assert.equal(sections.size, Object.values(spec.paths).flatMap(Object.values).length, 'all operations documented');
assert.match(sections.get('getNetwork'), /bastion_host\.key_name/);
assert.match(sections.get('getNetwork'), /`provider\.team` \*object · required\*/);
assert.ok(spec.paths['/networks/{network}'].get.responses[200].content['application/json'].example.provider.team?.owner.id);
assert.match(sections.get('getEnvironmentMetrics'), /`queues\.\*` \*object or array\* An empty array means the Lambda function is unavailable\./);
assert.match(sections.get('getEnvironmentMetrics'), /`queues\.\*\.invocations`/);
assert.match(sections.get('validateConfiguration'), /`\*\.warnings` \*array of string · required\*/);
assert.match(sections.get('getEnvironmentLogs'), /logs\?function=website&since=\d+&limit=20&order=desc/);
assert.match(sections.get('getSignedAssets'), /`\*\.headers\.\*` \*array of string\*/);
assert.match(sections.get('createDeployment'), /`configuration\.environments` \*object or array · required\*/);
assert.match(sections.get('updateCache'), /`errors` \*object · optional\*/);

const validate = spec.paths['/projects/{project}/validate-configuration'].post;
const deploy = spec.paths['/projects/{project}/environments/{environment}/deployments'].post;
for (const schema of [
  validate.requestBody.content['application/json'].schema.properties.configuration.properties.environments,
  deploy.requestBody.content['application/json'].schema.properties.configuration.properties.environments,
  validate.responses[200].content['application/json'].schema,
]) {
  assert.ok(schema.type.includes('array') && schema.maxItems === undefined, 'numeric environment names can produce a nonempty array');
  assert.deepEqual(schema.items, schema.additionalProperties, 'numeric and named environments have the same entries');
}

const results = await search('steps[].finished_at');
assert.ok(results.some(item => item.url === '/api-reference/deployments#get-a-deployment' && item.content.includes('steps[].finished_at')));
console.log(`API reference OK: ${sections.size} operations on ${Object.keys(spec.paths).length} paths`);
