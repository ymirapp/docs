# Publishing the Ymir API with Fumadocs

Research date: 2026-12-13. **Keep the public OpenAPI document in this repository and write one MDX page per resource.** Expand the endpoint details into ordinary Markdown when Fumadocs compiles the page. That lets us write the explanation once, publish a downloadable spec and give readers and agents the same reference.

## The stock renderer leaves details out of search and Markdown

I tested a small OpenAPI document with two operations tagged `Deployments`: `GET /deployments/{deployment}` and `POST /deployments/{deployment}/start`. The fixture included a path parameter, a nullable `failed_message` response field, a JSON example and `202` and `409` responses. It was a subset for comparing renderers, not a complete API contract.

| Approach | Server-rendered HTML | Processed Markdown and MCP `get_page` | Search for `failed_message` |
| --- | --- | --- | --- |
| Generate MDX with `per: 'tag'` | Both operations | Only the page heading in this fixture | No results |
| Embed `OpenAPIPage` in handwritten MDX | Both operations and the prose between them | Prose and JSX tags without the schemas | No results |
| Expand the spec into ordinary Markdown at compile time | Both operations and prose | Paths, table, status codes and JSON example | Linked to `#get-a-deployment` |
| Keep the stock UI and supply custom Markdown and search data | Both operations and prose | Same details as the compile-time version | Linked to `#get-a-deployment` |

The [generator](https://github.com/fuma-nama/fumadocs/blob/e361630998dec17c037b01213bc9a84d87b62c47/packages/openapi/src/utils/pages/to-text.ts#L157-L210) writes a React layout that renders the schema. It does not write the schema as Markdown. Its [search records](https://github.com/fuma-nama/fumadocs/blob/e361630998dec17c037b01213bc9a84d87b62c47/packages/openapi/src/utils/pages/to-static-data.ts#L18-L69) contain operation titles and descriptions. `includeDescription: true` did not add the fields or examples. The virtual-page alternative [requires a separate text renderer](https://www.fumadocs.dev/docs/next/integrations/openapi#generate-pages). Returning the whole spec for each page would repeat unrelated operations in the full export.

Ymir's [source](../lib/source.ts) uses `getText('processed')` for Markdown and `createFromSource` for search. The [MCP route](../app/api/mcp/route.ts) shares those two outputs. In the compile-time test, a search for `409` also linked to the correct second heading, `#start-a-deployment`.

## Keep the prose in MDX and the HTTP details in OpenAPI

Use a stable operation ID to choose where the details go. For example, the following marker is a proposed Ymir convention, not a built-in Fumadocs component:

```mdx
## Start a deployment

Start the deployment after uploading the build. A `202` response means Ymir accepted the request. Check the deployment status to find out when it finishes.

<Operation id="startDeployment" />
```

I tested two ways to expand the marker's content. A remark plugin alongside [Ymir's existing plugins](../source.config.ts) can resolve the ID, parse a Markdown fragment and use [Fumadocs `embedSource`](https://github.com/fuma-nama/fumadocs/blob/450744fbd34c9b21469044305f52c0788c2be15b/packages/core/src/mdx-plugins/stringifier.ts#L91-L130) to keep the source positions used by search and exports. Alternatively, a script can generate fragments outside `content/docs` for [built-in `<include>`](https://www.fumadocs.dev/docs/mdx/include) to read. Both worked. I prefer the plugin because it needs no generated files or separate generation step. Replacing the JSX tag's source string alone with `replaceSource` did not work in the compiled collection.

Start with methods, paths, parameters, response codes and explicit examples. Fail the build for missing or duplicate operation IDs and check that every published operation appears on a page. Keep the MDX headings and URLs stable. Use `/api-reference/` rather than `/api/` for these pages because [the Markdown proxy](../proxy.ts) skips `/api/`.

## The OpenAPI UI is an option if we want interactive schemas

The [official integration](https://www.fumadocs.dev/docs/next/integrations/openapi) supports virtual pages or generated MDX. [Use `per: 'tag'`](https://www.fumadocs.dev/docs/next/integrations/openapi/generate-files) for one page per resource. `groupBy: 'tag'` just puts separate pages in folders. The [component accepts selected path and method pairs](https://github.com/fuma-nama/fumadocs/blob/e361630998dec17c037b01213bc9a84d87b62c47/packages/openapi/src/utils/pages/builder.ts#L223-L252). By default it [ships the whole document](https://www.fumadocs.dev/docs/next/integrations/openapi/server#loading-documents-once), so the spec should contain only public operations and sanitized examples.

The UI offers [custom layouts and example tabs](https://www.fumadocs.dev/docs/next/integrations/openapi/api-page). The [default sample generators](https://github.com/fuma-nama/fumadocs/blob/e361630998dec17c037b01213bc9a84d87b62c47/packages/openapi/src/requests/generators/all.ts#L11-L21) include cURL. PHP SDK samples need explicit examples. I disabled the [request playground](https://github.com/fuma-nama/fumadocs/blob/e361630998dec17c037b01213bc9a84d87b62c47/packages/openapi/src/ui/operation/index.tsx#L234-L278) with `playground: { enabled: false }`. The reference still showed the methods, paths, examples and schemas without asking readers to enter tokens.

The extra work is keeping two renderers aligned. I tested a wrapper with [an `asMarkdown()` override](https://github.com/fuma-nama/fumadocs/blob/450744fbd34c9b21469044305f52c0788c2be15b/packages/core/src/server.ts#L10-L83) and separate search records. That restored the missing details, but the stock HTML still repeated the `parameters-path` and `response-body` heading IDs across operations. Deep links would need unique targets. Consider this approach if nested schemas make static tables hard to read.

## What the experiment covered

I ran the [published OpenAPI 12.6.14 generator and UI](https://registry.npmjs.org/fumadocs-openapi/-/fumadocs-openapi-12.6.14.tgz) in isolation against the [installed versions](../package.json) of Fumadocs Core and Base UI (16.19.4) and MDX (15.6.3). The Node test compiled the sample with Ymir's MDX configuration, rendered React HTML and called the page and full-text renderers, search and the registered MCP handlers in process. It did not run a Next.js build, test browser interactions, exercise the HTTP transport or call the live Ymir API.

Before committing to a renderer, try a complete deployment response with nested steps and shared `$ref` schemas, plus a validation error. Check that the page is readable on a phone and that the same fields appear in `.md`, `llms-full.txt`, search and MCP. The experiment did not test a general OpenAPI-to-Markdown converter.
