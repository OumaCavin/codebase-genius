# Deploying to Cloudflare Workers

Codebase Genius is deployed to Cloudflare Workers. The worker serves the single page interface
from Workers Static Assets and runs the analysis API on the same hostname, so there is no second
origin to configure and no API key to manage.

The public hostname is:

```
https://codebase-genius.cavin-otieno012.workers.dev
```

## What gets deployed

| Path | Purpose |
| --- | --- |
| `worker/wrangler.toml` | Worker name, compatibility date, assets binding, durable object and variables |
| `worker/src/index.js` | Request router and API endpoints |
| `worker/src/platforms.js` | Repository adapters for GitHub, GitLab, Bitbucket and Gitee |
| `worker/src/analysis.js` | Repository metrics, structure and stack detection |
| `worker/src/documentation.js` | Markdown and HTML report generation |
| `worker/src/diagrams.js` | Mermaid diagram sources |
| `worker/src/workflow-store.js` | Durable object that stores the analysis workflows |
| `worker/public/` | The single page interface |

The worker name in `wrangler.toml` determines the hostname. The `<workers-subdomain>` part comes
from the Cloudflare account.

## Deploy from the command line

### 1. Install the dependencies

```bash
cd worker
npm install
```

### 2. Create an API token

In the Cloudflare dashboard open **My Profile → API Tokens → Create Token** and use the
**Edit Cloudflare Workers** template. The token needs:

- Account → Workers Scripts → Edit
- Account → Workers KV Storage → Edit (only if you add KV bindings later)
- Account → Account Settings → Read

### 3. Export the credentials

```bash
export CLOUDFLARE_ACCOUNT_ID="your-account-id"
export CLOUDFLARE_API_TOKEN="your-api-token"
```

### 4. Deploy

```bash
npm run deploy
```

### 5. Verify

```bash
curl -s https://codebase-genius.cavin-otieno012.workers.dev/health
```

```json
{
  "success": true,
  "status": "healthy",
  "service": "codebase-genius-api",
  "version": "2.1.0",
  "mode": "native"
}
```

## Deploy from GitHub Actions

The deployment runs automatically on every push to `main` once the repository secrets are in
place.

### Required secrets

Open **Settings → Secrets and variables → Actions → New repository secret** and add:

| Secret | Description |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | The API token created above |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account identifier |

The account identifier is shown in the Cloudflare dashboard next to the account name, or it can be
read with `wrangler whoami`.

### Pipeline

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) defines three jobs:

1. `verify` - compiles the Python sources, runs the repository policy checks, verifies the
   architecture diagrams are in sync, runs the Python and Worker test suites and builds the
   Worker bundle.
2. `deploy` - deploys the Worker, then polls the health endpoint until the deployment answers
   before the job is marked successful.
3. `release` - publishes a GitHub release when a commit starting with `feat:` reaches `main`.

### Running the pipeline by hand

```bash
gh workflow run ci.yml --ref main
```

## Configuration

### Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_BASE_URL` | empty | When set, analysis requests are forwarded to the Python backend instead of the built-in analyzer |

### Durable objects

The generated documentation is kept in a SQLite backed durable object named `WorkflowStore`.
Worker isolates are ephemeral and are not shared between requests, so the durable object is what
makes the `/api/status/{id}` and `/api/download/{id}` endpoints reliable. The class is declared in
`worker/wrangler.toml` and is provisioned automatically when the worker is deployed.

### Rate limits

The platform APIs are rate limited per IP address and Cloudflare shares its egress addresses, so
the worker caches the platform responses in the edge cache for ten minutes and retries a rate
limited request before giving up. Adding a `GITHUB_TOKEN` secret raises the limit further and
allows private repositories.

Edit the value in `worker/wrangler.toml` or override it per deployment:

```bash
CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npx wrangler deploy --var API_BASE_URL:https://api.example.com
```

### Optional secrets

| Secret | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | Raises the GitHub API rate limit and allows private repositories |

## Local development

```bash
cd worker
npm install
npm run dev
```

The local server runs on <http://127.0.0.1:8787> and behaves like the deployed worker.

Run the test suite with:

```bash
npm test
```

## Troubleshooting

### The deployment reports a permissions error

The API token needs the **Workers Scripts: Edit** permission for the account that owns the
worker. Regenerate the token with the **Edit Cloudflare Workers** template.

### The health check fails after a deployment

Cloudflare takes a few seconds to propagate a new deployment. The pipeline already retries for
about a minute. Check the deployment with:

```bash
npx wrangler deployments list
npx wrangler tail
```

### The worker returns "Repository not found"

Private repositories need a `GITHUB_TOKEN` secret, and the repository must be reachable from the
Cloudflare edge. Public repositories work without any configuration.

### The analysis returns an empty report

The repository was reachable but contained no source files. Check that the URL points at the
repository root and not at a subdirectory.

## Related documentation

- [README](../README.md)
- [Deployment pipeline diagram](architecture/deployment-pipeline.mmd)
- [System architecture diagram](architecture/system-architecture.mmd)