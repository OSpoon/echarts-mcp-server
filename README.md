# @spoonly/echarts-mcp-server

Generate 800 × 600 PNG charts through the Model Context Protocol (MCP).
Supports `bar`, `line`, `pie`, `scatter`, `funnel`, `tree`, `treemap`,
`sunburst`, `radar`, `heatmap`, `candlestick`, `boxplot`, `gauge`, `sankey`, and
`graph`, plus multi-series and combo cartesian charts (`stack`, `smooth`,
`areaStyle`, dual Y axis), with `light`, `dark`, `vintage`, and `macarons`
themes.

## Quick start

Requires Node.js 22 or newer with npm/npx. Run the published package directly:

```sh
# stdio: usually launched by your MCP client.
npx -y @spoonly/echarts-mcp-server --stdio

# Streamable HTTP at http://127.0.0.1:8081/mcp.
npx -y @spoonly/echarts-mcp-server
```

No repository checkout or pnpm installation is needed. On first use, npx downloads
this package and its runtime dependencies. Rendering uses node-canvas; if a prebuilt
binary is unavailable, see the native build prerequisites in the
[node-canvas v3 documentation](https://github.com/Automattic/node-canvas/blob/v3.2.5/Readme.md#compiling).

## MCP client configuration

For an MCP client that supports `mcpServers`, add this stdio server configuration:

```json
{
  "mcpServers": {
    "echarts": {
      "command": "npx",
      "args": ["-y", "@spoonly/echarts-mcp-server", "--stdio"],
      "env": {
        "STORAGE_MODE": "local",
        "STORAGE_LOCAL_DIR": "/absolute/path/to/charts"
      }
    }
  }
}
```

Replace `STORAGE_LOCAL_DIR` with your desired image directory. `--stdio` is required
for clients that launch the process; without it, the server starts in HTTP mode.
The `-y` option avoids an installation confirmation prompt during client startup.

For an HTTP client, run `npx -y @spoonly/echarts-mcp-server` and configure the client
to use the Streamable HTTP endpoint `http://127.0.0.1:8081/mcp`.
HTTP listens on the loopback interface. `SERVER_PORT` defaults to `8081`.
Each HTTP POST uses its own MCP server and transport; no session ID is needed.
GET and DELETE on `/mcp` return 405. GET `/` is a health check.

The CLI loads `.env` from its working directory; existing environment variables
take precedence over values in that file. For MCP clients, pass configuration
through the `env` object so it does not depend on the client's working directory.
Diagnostics go to stderr so stdio stdout contains only MCP messages.

## get-chart

```json
{
  "title": "Fruit sales",
  "type": "bar",
  "seriesName": "Sales",
  "data": [["Apple", 100], ["Banana", 200], ["Cherry", 300]],
  "xAxisName": "Fruit",
  "yAxisName": "Sales (USD)",
  "theme": "light"
}
```

`title` and `type` are required, together with either `data` (single-series) or
`series` (multi-series cartesian). Axis names, `yAxisRightName`, `indicators`,
`seriesName`, and `theme` are optional; the default theme is `light`.

- Bar, line, and scatter accept two-element rows of strings or finite numbers.
  Values within each dimension must have the same type.
  They also accept a `series` array for grouped, stacked, smoothed, area, and
  dual-Y-axis combo charts (e.g. `bar` + `line`):
  ```json
  {
    "title": "Revenue vs Margin",
    "type": "bar",
    "yAxisName": "Revenue",
    "yAxisRightName": "Margin %",
    "series": [
      { "name": "Revenue", "type": "bar", "data": [["Q1", 100], ["Q2", 140]] },
      { "name": "Margin", "type": "line", "data": [["Q1", 20], ["Q2", 25]], "yAxisIndex": 1, "smooth": true }
    ]
  }
  ```
- Pie, funnel, and gauge accept `[name, value]` rows, with a string or finite
  numeric name and a finite numeric value.
- Tree, treemap, and sunburst accept nodes with a string `name`, finite numeric
  `value`, and optional recursive `children`, for example:
  `[{"name":"A","value":100,"children":[{"name":"A1","value":40}]}]`.
- Radar requires `indicators` (`[{"name":"Speed","max":100}]`) and `data` items
  `[{"name":"Plan A","value":[80]}]`.
- Heatmap accepts `[x, y, value]` rows.
- Candlestick accepts `[category, open, close, lowest, highest]` rows.
- Boxplot accepts `[category, min, Q1, median, Q3, max]` rows.
- Sankey accepts `{ "nodes": [{ "name": "A" }], "links": [{ "source": "A", "target": "B", "value": 10 }] }`.
- Graph accepts `{ "nodes": [{ "name": "A", "value": 10, "category": 0, "symbolSize": 30 }], "links": [{ "source": "A", "target": "B", "value": 5 }], "categories": [{ "name": "Group" }] }`.

Success returns one MCP text item containing a local absolute path or S3 URL.
Open the returned file or URL to view the PNG.
Generation and storage failures return a tool result with `isError: true`.
Local paths refer to the server's filesystem; remote clients need shared file
access or S3 storage to retrieve the image.

## Storage

By default, `STORAGE_MODE=local` writes PNGs into `tmp/`. Relative
`STORAGE_LOCAL_DIR` paths resolve against the process working directory, both
when running source and built code. Images are retained until you remove them.

Set `STORAGE_MODE=s3` for AWS S3 or an S3-compatible provider such as BOS, COS,
OSS, or MinIO. Set `S3_BUCKET` and `S3_REGION` (or `AWS_REGION`), plus
`S3_ENDPOINT` for a custom provider. `S3_FORCE_PATH_STYLE=true` enables path-style
requests. Credentials use the AWS SDK default chain, including
`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and optional `AWS_SESSION_TOKEN`.

| Setting | Behavior |
| --- | --- |
| `STORAGE_URL_MODE=public` | Default. Requires `S3_PUBLIC_BASE_URL` and publicly readable objects. |
| `STORAGE_URL_MODE=signed` | Returns a temporary signed GET URL; no public base URL is needed. |
| `STORAGE_URL_EXPIRES_IN` | Signed URL lifetime in seconds: 1–604800, default 3600. |

Objects are uploaded as `image/png` under `charts/`. Public mode does not modify
bucket access policies or object ACLs. S3 URL settings are ignored in local mode.
See [.env.example](./.env.example) for all settings. Never commit credentials.

## Library

```ts
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from '@spoonly/echarts-mcp-server'

const server = createServer()
await server.connect(new StdioServerTransport())
```

Importing the library does not start a listener or load `.env`.

## Development

The following commands are for contributors working from a repository checkout.
Use pnpm 12.8.1 as pinned in `package.json`. `pnpm install` downloads the pinned
development runtime, Node.js 24.22.1, without changing your global Node.js version.
The first installation requires network access.

```sh
pnpm install --frozen-lockfile
# Create local configuration without overwriting an existing .env.
cp -n .env.example .env
pnpm build

# Run the source server.
pnpm start
pnpm start:stdio

# Run the build locally.
node dist/cli.mjs
node dist/cli.mjs --stdio
```

### Debug with MCP Inspector

```sh
# HTTP: run each command in a separate terminal.
pnpm start
pnpm inspect

# stdio: Inspector launches the source server automatically.
pnpm inspect:stdio
```

Inspector is a locked development dependency installed by `pnpm install`.
Open the browser URL it prints (web UI port 6274 by default), select the configured
server, connect, then run `get-chart` in Tools. `pnpm inspect` connects to
`http://127.0.0.1:8081/mcp`; if you change `SERVER_PORT`, update the server URL in
Inspector to match. `pnpm inspect:stdio` needs no separate `pnpm start` process.

### Checks

```sh
pnpm dev
pnpm lint
pnpm knip
pnpm test --run
pnpm typecheck
pnpm build
```

`pnpm dev` rebuilds on changes. Tests cover all chart types and themes, input
validation, local storage, mocked S3 operations, and real HTTP/stdio MCP clients.
API snapshots track the public library export.

## License

The starter and new project code use [MIT](./LICENSE.md).
Code adapted from Apache ECharts MCP retains its Apache-2.0 notices; see
[LICENSE-APACHE](./LICENSE-APACHE) and [NOTICE](./NOTICE).
The package declares `(MIT AND Apache-2.0)` because both sets of terms apply to
the included portions; this is not a choice between licenses.
