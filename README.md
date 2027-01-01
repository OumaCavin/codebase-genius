# Codebase Genius

<div align="center">

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=for-the-badge&logo=javascript&logoColor=white)](https://developer.mozilla.org/docs/Web/JavaScript)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Streamlit](https://img.shields.io/badge/Streamlit-FF4B4B?style=for-the-badge&logo=streamlit&logoColor=white)](https://streamlit.io/)
[![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/features/actions)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Mermaid](https://img.shields.io/badge/Mermaid-Documentation-2E86AB?style=for-the-badge&logo=mermaid&logoColor=white)](https://mermaid.js.org/)
[![License](https://img.shields.io/badge/License-MIT-2E7D32?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Code style](https://img.shields.io/badge/code_style-conventional_commits-1F4E79?style=for-the-badge&logo=git&logoColor=white)](https://www.conventionalcommits.org/)

</div>

<div align="center">

**Live application:** <https://codebase-genius.cavin-otieno012.workers.dev/>

</div>

---

## About

**Codebase Genius** turns any public GitHub, GitLab, Bitbucket or Gitee repository into a
complete documentation package. A coordinated team of agents maps the repository, analyses the
code, derives architecture insights and renders a publishable report in Markdown and HTML.

The platform ships in two parts:

| Component | Stack | Where it runs |
| --- | --- | --- |
| **Web interface and analysis API** | Cloudflare Workers, JavaScript, Workers Static Assets | `codebase-genius.cavin-otieno012.workers.dev` |
| **Multi-agent pipeline** | Python, FastAPI, Streamlit | Streamlit Cloud, Vercel or Docker |

The edge worker runs the analyzer natively, so the public deployment works with no API keys and
no external service dependencies. The Python pipeline is the heavier implementation used for
local runs and container deployments.

## Screenshots

The deployed interface, captured from the live application.

### Landing page

![Codebase Genius landing page](docs/screenshots/01-landing-page.png)

### Analyzer

![Repository analyzer form](docs/screenshots/02-analyzer-form.png)

### Analysis report

![Analysis overview with repository metrics](docs/screenshots/03-analysis-overview.png)

### Directory structure

![Directory structure panel](docs/screenshots/04-report-structure.png)

### Language breakdown

![Language breakdown panel](docs/screenshots/05-report-languages.png)

### Stack detection

![Dependencies and frameworks panel](docs/screenshots/06-report-stack.png)

### Generated documentation

![Generated Markdown documentation](docs/screenshots/07-report-documentation.png)

### Architecture diagrams

![Rendered Mermaid architecture diagrams](docs/screenshots/08-architecture-diagrams.png)

### API reference and responsive layout

![API reference section](docs/screenshots/09-api-reference.png)

![Mobile layout](docs/screenshots/10-mobile-landing-page.png)

## Architecture

```mermaid
flowchart TB
    User(["Developer"])

    subgraph Edge["Cloudflare Edge"]
        Worker["Cloudflare Worker<br/>API and UI"]
        Assets["Static Assets<br/>HTML CSS JS"]
    end

    subgraph Analysis["Analysis Engine"]
        Mapper["Repository Mapper<br/>tree and metadata"]
        Analyzer["Code Analyzer<br/>code context graph"]
        DocGenie["DocGenie<br/>documentation"]
        Supervisor["Supervisor<br/>orchestration"]
    end

    subgraph Sources["Repository Sources"]
        GitHub["GitHub API"]
        GitLab["GitLab API"]
        Bitbucket["Bitbucket API"]
        Gitee["Gitee API"]
    end

    subgraph Delivery["Delivery"]
        CI["GitHub Actions CI"]
        Registry["Container Registry"]
    end

    User -->|"repository URL"| Worker
    User -->|"browser"| Assets
    Worker --> Supervisor
    Supervisor --> Mapper
    Supervisor --> Analyzer
    Supervisor --> DocGenie
    Mapper --> GitHub
    Mapper --> GitLab
    Mapper --> Bitbucket
    Mapper --> Gitee
    Analyzer -->|"entities and relationships"| DocGenie
    DocGenie -->|"markdown and html"| Worker
    CI -->|"wrangler deploy"| Worker
    CI --> Registry

    classDef edge fill:#E8F1F6,stroke:#1F4E79,stroke-width:2px,color:#1F4E79
    classDef agent fill:#F5F7FA,stroke:#2E86AB,stroke-width:1px,color:#334155
    classDef source fill:#FFFFFF,stroke:#64748B,stroke-width:1px,color:#334155
    classDef deliver fill:#FFFFFF,stroke:#2E7D32,stroke-width:1px,color:#334155

    class Worker,Assets edge
    class Mapper,Analyzer,DocGenie,Supervisor agent
    class GitHub,GitLab,Bitbucket,Gitee source
    class CI,Registry deliver
```

### Standalone diagram files

Every diagram is also published as a standalone [Mermaid](https://mermaid.js.org/) file. These
files contain pure Mermaid syntax with no Markdown wrappers, no code fences and no headers, which
is what GitHub renders correctly.

| Diagram | File |
| --- | --- |
| System architecture | [`docs/architecture/system-architecture.mmd`](docs/architecture/system-architecture.mmd) |
| Analysis pipeline | [`docs/architecture/analysis-pipeline.mmd`](docs/architecture/analysis-pipeline.mmd) |
| Request lifecycle | [`docs/architecture/request-lifecycle.mmd`](docs/architecture/request-lifecycle.mmd) |
| Agent orchestration | [`docs/architecture/agent-orchestration.mmd`](docs/architecture/agent-orchestration.mmd) |
| CI/CD deployment pipeline | [`docs/architecture/deployment-pipeline.mmd`](docs/architecture/deployment-pipeline.mmd) |
| User interface structure | [`docs/architecture/interface-structure.mmd`](docs/architecture/interface-structure.mmd) |

The diagrams are generated from a single source of truth in
[`worker/src/diagrams.js`](worker/src/diagrams.js) and the CI pipeline fails when the published
files drift out of date.

## Features

### Multi-agent analysis

- **Repository Mapper Agent** - resolves the platform, fetches the file tree and the repository metadata
- **Code Analyzer Agent** - builds a code context graph of entities, relationships and complexity
- **DocGenie Agent** - renders the Markdown and HTML documentation from the graph
- **Supervisor Agent** - sequences the workflow and recovers from failures

### Multi-platform support

- GitHub, GitLab, Bitbucket and Gitee
- Public and private repositories when a token is configured
- Any branch, with an automatic fallback to the default branch

### Multi-format output

- **Markdown** for the repository, pull requests and documentation sites
- **HTML** for standalone publishing with the project theme applied

### Production ready delivery

- Cloudflare Workers deployment with edge static assets
- GitHub Actions pipeline with verification, deployment and a live smoke test
- Docker and Docker Compose images for self-hosted deployments
- Streamlit Cloud frontend for the Python pipeline

## Quick start

### Run the edge application locally

```bash
cd worker
npm install
npm run dev
```

Open <http://127.0.0.1:8787>.

### Run the Python pipeline locally

```bash
pip install -r requirements.txt
python -m uvicorn api.index:app --reload
```

The API is served on <http://127.0.0.1:8000> and the interactive documentation is available at
<http://127.0.0.1:8000/docs>.

### Run the Streamlit frontend locally

```bash
pip install -r requirements.txt
python streamlit_app.py
```

Open <http://127.0.0.1:8501>.

## API

Base URL: `https://codebase-genius.cavin-otieno012.workers.dev`

| Endpoint | Method | Description |
| --- | --- | --- |
| `/health` | GET | Service health check |
| `/api/config` | GET | Supported platforms, formats and modes |
| `/api/analyze` | POST | Run an analysis and return the full report |
| `/api/status/{workflow_id}` | GET | Read the progress of a workflow |
| `/api/workflows` | GET | List the known workflows |
| `/api/workflows/{workflow_id}` | DELETE | Remove a workflow |
| `/api/download/{workflow_id}` | GET | Download the documentation package |
| `/api/architecture` | GET | Return the Mermaid diagram sources |

### Example

```bash
curl -X POST "https://codebase-genius.cavin-otieno012.workers.dev/api/analyze" \
  -H "Content-Type: application/json" \
  -d '{
    "repository_url": "https://github.com/pallets/click",
    "branch": "main",
    "depth": "standard"
  }'
```

The response contains the repository metadata, the computed metrics, the language breakdown, the
detected frameworks, the directory tree and the generated Markdown and HTML documentation.

### Python API

The FastAPI service exposes the same contract plus workflow management and archive downloads.

| Endpoint | Method | Description |
| --- | --- | --- |
| `/` | GET | Service banner and agent availability |
| `/health` | GET | Detailed health check |
| `/api/analyze` | POST | Start a repository analysis |
| `/api/status/{workflow_id}` | GET | Get workflow status |
| `/api/workflows` | GET | List all workflows |
| `/api/download/{workflow_id}` | GET | Download the documentation archive |
| `/api/config` | GET | API configuration |

## Deployment

### Cloudflare Workers

The worker is configured in [`worker/wrangler.toml`](worker/wrangler.toml). The worker name
determines the public hostname.

```bash
cd worker
export CLOUDFLARE_ACCOUNT_ID="your-account-id"
export CLOUDFLARE_API_TOKEN="your-api-token"
npm run deploy
```

### GitHub Actions

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request:

1. **Verify** - compiles the Python sources, runs the repository policy checks, verifies the
   diagram files are in sync, runs the Python and Worker test suites and builds the Worker bundle.
2. **Deploy** - deploys the Worker to Cloudflare and waits for the deployment to answer the
   health check before reporting success.
3. **Release** - publishes a GitHub release when a `feat:` commit reaches `main`.

Required repository secrets:

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Authorises the Worker deployment |
| `CLOUDFLARE_ACCOUNT_ID` | Selects the Cloudflare account |

### Docker

```bash
docker compose up --build
```

## Project structure

```
codebase-genius/
├── api/                     FastAPI routes and serverless entry point
├── agents/                  The multi-agent suite
│   ├── loader.py            Imports agents from hyphenated directories
│   ├── repository-mapper/   Repository mapping agent
│   ├── code-analyzer/       Code analysis agent
│   ├── docgenie-agent/      Documentation generation agent
│   └── supervisor-agent/    Workflow orchestration agent
├── worker/                  Cloudflare Worker deployment
│   ├── public/              The single page interface
│   ├── src/                 Worker, analyzer and diagram modules
│   ├── test/                Worker unit tests
│   └── wrangler.toml        Deployment configuration
├── scripts/                 Repository policy checks
├── tests/                   Python test suite
├── docs/
│   ├── architecture/         Standalone Mermaid diagrams
│   └── screenshots/          Application screenshots
├── streamlit_app.py         Streamlit frontend
└── requirements.txt         Python dependencies
```

## Repository conventions

Every commit follows the Conventional Commits format and is authored by the repository owner.

```
<type>(<scope>): <description>
```

Types: `feat`, `fix`, `docs`, `chore`, `build`, `ci`, `refactor`, `test`, `perf`, `style`,
`revert`.

```bash
git config user.name "OumaCavin"
git config user.email "cavin.otieno012@gmail.com"
```

The policy is enforced automatically:

```bash
python scripts/check_repository_policy.py
```

The check verifies the commit authorship and message format, rejects any file that contains
non-English text and rejects the retired purple accent colours.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes with a Conventional Commit message
4. Push the branch
5. Open a pull request

Run the same checks the CI pipeline runs before opening a pull request:

```bash
python scripts/check_repository_policy.py
python -m pytest
cd worker && npm test && npm run check:diagrams
```

## Support

- [GitHub Issues](https://github.com/OumaCavin/codebase-genius/issues)
- [GitHub Discussions](https://github.com/OumaCavin/codebase-genius/discussions)
- Email: [cavin.otieno012@gmail.com](mailto:cavin.otieno012@gmail.com)

## License

Released under the [MIT License](LICENSE).

---

<div align="center">

**Made with care by Cavin Otieno**

[Live application](https://codebase-genius.cavin-otieno012.workers.dev/) ·
[Star on GitHub](https://github.com/OumaCavin/codebase-genius) ·
[Architecture diagrams](docs/architecture/system-architecture.mmd)

</div>