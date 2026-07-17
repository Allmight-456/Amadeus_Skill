# 2. High-Level Architecture

## Architecture decision

Use a **local-first control plane with an MCP interface and harness adapters**.

The product has two distinct planes:

- **Experience plane:** captures opted-in sessions, errors, actions, patches, tests, and feedback.
- **Skill control plane:** distills, evaluates, indexes, approves, serves, and retires procedural memory.

MCP is used for portable agent-facing operations. It is not the sole capture mechanism. Passive capture comes from a session gateway or harness adapter; MCP provides retrieval and explicit lifecycle actions.

## System context

```mermaid
flowchart LR
    U[Developer] --> UI[Dashboard]
    U --> H[Codex or other harness]

    H <--> MCP[Amadeus MCP Server]
    H --> AD[Harness Adapter / Session Gateway]

    AD --> EC[Experience Collector]
    MCP --> RC[Retrieval Controller]
    MCP --> EC

    EC --> ES[(Episodic Store)]
    EC --> ART[(Trace and Artifact Store)]

    ES --> CD[Candidate Detector]
    ART --> CD
    CD --> DE[GPT-5.6 Distillation Engine]

    DE --> CR[(Candidate Registry)]
    CR --> HR[Human Review]
    HR --> ER[Evaluation Runner]

    ER --> SB[Isolated Sandboxes]
    SB --> H
    ER --> GR[Deterministic and GPT Graders]

    GR --> LE[Lifecycle Engine]
    LE --> SR[(Active Skill Registry)]
    SR --> IX[(Hybrid Retrieval Index)]
    IX --> RC

    SR --> UI
    ER --> UI
    ART --> UI
    LE --> UI
```

## Main components

### 1. Harness adapter and session gateway

Responsibilities:

- Start and stop an opted-in capture session.
- Normalize harness-specific events.
- Capture task intent, messages, tool calls, tool outputs, errors, file changes, tests, human corrections, and terminal results.
- Generate stable run, task, repository, and environment identifiers.
- Redact secrets before persistence.
- Expose the current session to the dashboard.

The MVP needs one complete Codex adapter. Other harnesses use the same normalized event schema.

### 2. MCP server

Agent-facing tools:

- `search_procedures`: retrieve relevant active skills for the current task or error.
- `explain_retrieval`: show why candidates matched and why others were excluded.
- `mark_resolution`: explicitly identify the task as resolved and attach success evidence.
- `record_feedback`: capture a human correction or rejection.
- `get_skill`: load the selected skill package or reference.
- `report_outcome`: report success, failure, or partial completion after using a skill.

MCP is the explicit control surface. The adapter remains the primary source of passive telemetry.

### 3. Experience collector

Creates a sanitized trajectory with:

- task goal;
- initial environment snapshot;
- observations and errors;
- ordered tool events;
- patch or changed artifacts;
- tests and acceptance evidence;
- human feedback;
- final outcome;
- token, latency, and tool metrics.

### 4. Candidate detector

Runs after a session checkpoint or session end.

It answers:

- Was the outcome verified?
- Is the resolution likely reusable?
- Does a similar active skill already exist?
- Is this a refinement, a new skill, or merely task-specific history?
- Has a similar failure appeared more than once?
- Is the learning a stable procedure, a repository fact, or a one-off patch?

### 5. Distillation engine

Uses GPT-5.6 to generate:

- skill intent and scope;
- activation conditions;
- anti-triggers;
- goals and constraints;
- termination and success conditions;
- compact instructions;
- script recommendations for deterministic actions;
- references for detailed knowledge;
- compatibility metadata;
- positive, negative, and regression cases;
- provenance links;
- a confidence and risk summary.

### 6. Human review

A reviewer sees source evidence and can:

- edit the description;
- narrow the scope;
- remove no-ops;
- convert rigid steps into goals or scripts;
- add negative cases;
- approve for evaluation;
- merge with an existing skill;
- reject as non-reusable.

### 7. Evaluation runner

Creates isolated matched trials:

- skill disabled;
- candidate skill enabled;
- repeated trials;
- target harnesses;
- deterministic verifier;
- semantic rubric grader where needed;
- token, latency, file-diff, tool, and safety telemetry.

### 8. Lifecycle engine

Possible decisions:

- keep as candidate;
- request revision;
- promote to active;
- graduate capability evals into regressions;
- rollback a version;
- deprecate;
- mark for retirement;
- retire with reversible history.

### 9. Skill registry and retrieval index

The registry is the source of truth for versions, state, evidence, compatibility, and metrics. The exported folders are packages, not the search database.

### 10. Dashboard

The UI is both the operational surface and the hackathon demo.

## Capture and distillation sequence

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant CLI as Coding Harness
    participant Adapter as Session Adapter
    participant MCP as MCP Server
    participant Store as Experience Store
    participant Detect as Candidate Detector
    participant LLM as GPT-5.6 Distiller
    participant Review as Review UI
    participant Eval as Eval Runner
    participant Registry as Skill Registry

    Dev->>CLI: Start opted-in captured task
    CLI->>Adapter: Stream normalized events
    CLI->>MCP: search_procedures(task, environment)
    MCP-->>CLI: Relevant skill metadata or abstain
    Adapter->>Store: Persist sanitized trajectory

    CLI->>Adapter: Error, patch, tests, outcome
    Dev->>MCP: mark_resolution(success evidence)
    MCP->>Store: Finalize run

    Store->>Detect: Session-complete event
    Detect->>Detect: Verify success and reusability
    Detect->>LLM: Distill candidate and evals
    LLM-->>Review: Candidate package with provenance

    Dev->>Review: Approve or edit
    Review->>Eval: Run matched trials
    Eval-->>Review: Lift, consistency, cost, safety
    Review->>Registry: Promote approved version
```

## Retrieval-time sequence

```mermaid
sequenceDiagram
    participant H as Harness
    participant MCP as MCP Server
    participant F as Hard Filters
    participant C as Candidate Generators
    participant R as Reranker
    participant G as Guardrail
    participant S as Skill Registry

    H->>MCP: search_procedures(task, error, repo context)
    MCP->>F: Apply lifecycle, scope, compatibility, safety filters
    F->>C: Generate lexical, vector, structural, and historical candidates
    C->>R: Union top candidates
    R->>R: Score relevance, anti-triggers, reliability, and skill lift
    R->>G: Proposed skill or small bundle
    G->>G: Threshold, margin, conflict, and token-budget checks

    alt confident safe match
        G->>S: Load selected metadata
        S-->>MCP: Skill handle and rationale
        MCP-->>H: Selected skill; body loaded on activation
    else no safe match
        MCP-->>H: Abstain; proceed without skill
    end
```

## Deployment view for the MVP

```mermaid
flowchart TB
    subgraph LocalMachine[Developer Machine]
        CLI[Codex CLI]
        MCP[Amadeus MCP Server]
        API[Control Plane API]
        WORKER[Background Worker]
        UI[Web Dashboard]
        FS[(Skill and Trace Artifacts)]
    end

    subgraph Containers[Docker Compose]
        DB[(PostgreSQL + pgvector)]
        SANDBOX[Isolated Eval Containers]
    end

    subgraph OpenAI[OpenAI]
        GPT[GPT-5.6]
        EMB[Embedding Model]
    end

    CLI <--> MCP
    MCP <--> API
    UI <--> API
    API <--> DB
    API <--> FS
    API --> WORKER
    WORKER <--> GPT
    WORKER <--> EMB
    WORKER <--> SANDBOX
    SANDBOX <--> CLI
```

## Why this split is important

- The adapter sees events without relying on perfect agent compliance.
- MCP gives every harness a consistent retrieval and feedback interface.
- The control plane can evaluate or retire a skill independently of the exported folder.
- The registry stores evidence and lifecycle data that should never be loaded into normal agent context.
- Progressive disclosure keeps runtime context separate from governance metadata.
