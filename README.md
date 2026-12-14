<p align="center">
    <a href="https://ymirapp.com" target="_blank" align="center">
        <img src="https://cdn-std.droplr.net/files/acc_680806/69fc3k" width="280">
    </a>
</p>

# Ymir documentation

Documentation for the [Ymir][1] platform.

## Contributing

Requires Node.js 22 or newer.

To install the project:

```console
$ npm install
```

To run the documentation locally at http://localhost:3000:

```console
$ npm run dev
```

To check your changes:

```console
$ npm run types:check
$ npm run lint
$ npm run build
```

## Updating the API reference

The modules in `openapi/` define the downloadable `/openapi.json` document and supply the HTTP details and synthetic examples for `content/docs/api-reference/`. Check changes against the platform’s `routes/api.php`, requests, resources and API tests. The docs build doesn’t read the platform repository.

On the resource page, use the operation’s `summary` as an `##` heading, write one paragraph explaining the operation, then add `<Operation id="getDeployment" />` with its `operationId`. Keep existing heading links stable. `npm run build` checks that each operation appears once and reaches search and Markdown.

## Links

 * [Documentation][2]

[1]: https://ymirapp.com
[2]: https://docs.ymirapp.com
