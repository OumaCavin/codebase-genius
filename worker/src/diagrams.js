/**
 * Architecture diagrams.
 *
 * The Mermaid sources live here so that the running application and the
 * documentation always show exactly the same architecture. The standalone
 * `.mmd` files under `docs/architecture/` are generated from this module by
 * `npm run export:diagrams`.
 *
 * The palette matches the product theme: deep navy and teal blue, never
 * purple.
 */

export const DIAGRAM_THEME = {
  navy: "#1F4E79",
  teal: "#2E86AB",
  slate: "#334155",
  muted: "#64748B",
  border: "#D8DEE6",
  surface: "#F5F7FA",
  success: "#2E7D32",
  warning: "#B26A00",
};

/** The system architecture of the platform. */
export const SYSTEM_ARCHITECTURE = `flowchart TB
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
    class CI,Registry deliver`;

/** The end to end analysis pipeline. */
export const ANALYSIS_PIPELINE = `sequenceDiagram
    autonumber
    actor User as Developer
    participant UI as Web Interface
    participant API as Worker API
    participant Repo as Repository Host
    participant Mapper as Repository Mapper
    participant Analyzer as Code Analyzer
    participant Doc as DocGenie

    User->>UI: Submit repository URL
    UI->>API: POST /api/analyze
    API->>Repo: Fetch metadata and file tree
    Repo-->>API: Repository payload
    API->>Mapper: Map repository structure
    Mapper-->>API: File tree and statistics
    API->>Analyzer: Build code context graph
    Analyzer-->>API: Entities and relationships
    API->>Doc: Generate documentation
    Doc-->>API: Markdown and HTML
    API-->>UI: Analysis result and downloads
    UI-->>User: Rendered report with download buttons`;

/** How a request travels through the platform. */
export const REQUEST_LIFECYCLE = `flowchart LR
    Request(["API request"]) --> Validate{"Valid request?"}
    Validate -->|"no"| Error["400 Bad Request"]
    Validate -->|"yes"| Platform{"Known platform?"}
    Platform -->|"no"| Error
    Platform -->|"yes"| Fetch["Fetch repository tree"]
    Fetch -->|"network error"| Fail["502 Upstream Error"]
    Fetch -->|"ok"| Metrics["Compute metrics"]
    Metrics --> Insights["Derive insights"]
    Insights --> Render["Render markdown and HTML"]
    Render --> Cache["Store workflow in cache"]
    Cache --> Response(["200 OK with report"])

    classDef ok fill:#E8F1F6,stroke:#2E7D32,stroke-width:1px,color:#1F4E79
    classDef warn fill:#FFF6E5,stroke:#B26A00,stroke-width:1px,color:#7A4A00
    classDef bad fill:#FDECEC,stroke:#C62828,stroke-width:1px,color:#8B1A1A

    class Response,Render,Cache,Metrics,Insights ok
    class Validate,Platform warn
    class Error,Fail bad`;

/** The multi agent orchestration model. */
export const AGENT_ORCHESTRATION = `flowchart TB
    Start(["Analyze request"]) --> Supervisor["Supervisor Agent<br/>task queue and recovery"]
    Supervisor --> Mapper["Repository Mapper Agent"]
    Mapper -->|"file tree"| Supervisor
    Supervisor --> Analyzer["Code Analyzer Agent"]
    Analyzer -->|"code context graph"| Supervisor
    Supervisor --> DocGenie["DocGenie Agent"]
    DocGenie -->|"markdown html and diagrams"| Supervisor
    Supervisor --> Package["Documentation package"]
    Package --> Store[("Temporary storage")]
    Store --> Download(["Download endpoint"])`;

/** The continuous integration and delivery pipeline. */
export const DEPLOYMENT_PIPELINE = `flowchart LR
    Push(["Push to main"]) --> Verify["Verify job<br/>lint and unit tests"]
    Verify --> Build["Build job<br/>docker image"]
    Build --> DeployWorkers["Deploy job<br/>wrangler deploy"]
    Build --> DeployRegistry["Push image<br/>GHCR"]
    DeployWorkers --> Smoke["Smoke test<br/>health endpoint"]
    Smoke --> Release["Publish release"]
    DeployRegistry --> Release
    Release --> Live(["Live on workers.dev"])

    classDef stage fill:#F5F7FA,stroke:#2E86AB,stroke-width:1px,color:#1F4E79
    classDef good fill:#E8F5E9,stroke:#2E7D32,stroke-width:1px,color:#1B5E20
    classDef entry fill:#E8F1F6,stroke:#1F4E79,stroke-width:2px,color:#1F4E79

    class Push entry
    class Verify,Build stage
    class DeployWorkers,DeployRegistry,Smoke,Release,Live good`;

/** The user interface structure. */
export const INTERFACE_STRUCTURE = `flowchart TB
    Page["Application shell"]
    Page --> Header["Header<br/>brand navigation status"]
    Page --> Hero["Hero<br/>value proposition"]
    Page --> Form["Repository form<br/>url branch depth formats"]
    Page --> Results["Results workspace"]
    Page --> Diagrams["Architecture diagrams"]
    Page --> Footer["Footer<br/>links and licence"]

    Results --> Tabs["Tabbed report"]
    Tabs --> Overview["Overview metrics"]
    Tabs --> Structure["Directory structure"]
    Tabs --> Languages["Language breakdown"]
    Tabs --> Stack["Dependencies and frameworks"]
    Tabs --> Report["Generated documentation"]

    Form --> Validate["Client side validation"]
    Validate -->|"invalid"| Inline["Inline error message"]
    Validate -->|"valid"| Progress["Progress and status"]
    Progress --> Tabs`;

/** Every diagram exposed by the application and the documentation. */
export const ARCHITECTURE_DIAGRAMS = [
  { id: "system-architecture", title: "System Architecture", source: SYSTEM_ARCHITECTURE },
  { id: "analysis-pipeline", title: "Analysis Pipeline", source: ANALYSIS_PIPELINE },
  { id: "request-lifecycle", title: "Request Lifecycle", source: REQUEST_LIFECYCLE },
  { id: "agent-orchestration", title: "Agent Orchestration", source: AGENT_ORCHESTRATION },
  { id: "deployment-pipeline", title: "CI/CD Deployment Pipeline", source: DEPLOYMENT_PIPELINE },
  { id: "interface-structure", title: "User Interface Structure", source: INTERFACE_STRUCTURE },
];