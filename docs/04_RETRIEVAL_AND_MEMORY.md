# 4. Retrieval and Memory Design

> **1.1 implementation note:** the current core retrieves active skills with
> SQLite FTS5, deterministic hashed text similarity, bounded safe regex,
> compatibility filters, threshold, margin, and abstention. It does not download
> a transformer embedding model, build an AST index, or retrieve local preview
> candidates. See `docs/10_IMPLEMENTATION_STATUS.md` for the exact path.

## The folder can be flat because the search system is not

The exported skill folder is a portability format. It is not the retrieval architecture.

At ingestion time, Amadeus parses each active skill and builds a structured registry and multiple indexes. The runtime search operates over those indexes, not by scanning folder names.

```mermaid
flowchart LR
    PKG[Flat portable skill folders] --> INGEST[Skill ingestion pipeline]
    INGEST --> META[(Structured metadata)]
    INGEST --> FTS[(Lexical / FTS index)]
    INGEST --> VEC[(Vector index)]
    INGEST --> SIG[(Error and AST signatures)]
    INGEST --> GRAPH[(Relationship graph)]
    INGEST --> METRICS[(Outcome and lifecycle metrics)]

    Q[Task and environment query] --> RET[Hybrid retriever]
    META --> RET
    FTS --> RET
    VEC --> RET
    SIG --> RET
    GRAPH --> RET
    METRICS --> RET
```

## Memory model

Use a CoALA-inspired separation:

### Working memory

Current task, active errors, changed files, current plan, and selected skill handles.

### Episodic memory

Sanitized runs, attempts, tool traces, patches, outcomes, and feedback.

### Semantic memory

Repository facts, dependency versions, service topology, conventions, and compatibility statements.

### Procedural memory

Evaluated skills that encode how to achieve recurring outcomes.

These stores have different write and retention rules. A successful run is not immediately procedural memory.

## Skill registry record

Each skill version should expose structured fields such as:

- `skill_id`, `name`, `version`, `status`;
- `description`;
- positive trigger phrases;
- anti-triggers;
- normalized error signatures;
- task and outcome labels;
- languages and frameworks;
- dependency and tool constraints;
- repository or organization scope;
- harness compatibility;
- expected inputs and outputs;
- success and termination conditions;
- provenance;
- reliability posterior or confidence interval;
- measured skill lift;
- negative-trigger precision;
- token and latency deltas;
- last evaluation time;
- deprecation or retirement reason.

## Query construction

The retriever builds a query envelope from:

- user task;
- current error and stack trace;
- repository path and changed files;
- language and framework;
- dependency versions;
- available tools;
- operating system;
- harness and model;
- AST or symbol context;
- previous retrieval outcomes in this task;
- explicit user invocation.

Example:

```yaml
task: "Fix DetachedInstanceError when serializing a response"
error_signature: "sqlalchemy.orm.exc.DetachedInstanceError:<entity>:<attribute>"
language: python
frameworks: [fastapi, sqlalchemy]
repository_scope: services/orders
harness: codex
tools: [pytest, git]
versions:
  sqlalchemy: "2.x"
changed_symbols:
  - "OrderService.get_order"
```

## Three-stage hybrid retrieval

### Stage 1 — Hard filters

Exclude candidates that violate:

- lifecycle state;
- repository or organization scope;
- harness compatibility;
- operating system;
- language or framework;
- dependency versions;
- required tool availability;
- network policy;
- safety policy;
- explicit anti-trigger constraints.

Hard filters reduce false positives before semantic ranking.

### Stage 2 — Candidate generation

Create a union of candidates from:

1. **Lexical retrieval**
   - description;
   - trigger phrases;
   - error class;
   - tool names;
   - framework and dependency identifiers.

2. **Semantic vector retrieval**
   - task abstraction;
   - normalized problem statement;
   - resolution intent;
   - reference summaries.

3. **Structural retrieval**
   - normalized stack-trace fingerprint;
   - AST node and symbol pattern;
   - changed-file topology;
   - command and tool sequence summary.

4. **Historical associations**
   - previous successful use in the same repository;
   - co-occurrence with related skills;
   - similar incident cluster;
   - prior rejection for this context.

5. **Explicit invocation**
   - user-selected skill bypasses discovery ranking but not safety or compatibility checks.

### Stage 3 — Reranking and abstention

A practical ranking formula:

```text
score =
    0.24 * semantic_similarity
  + 0.18 * lexical_match
  + 0.18 * error_signature_match
  + 0.12 * structural_context_match
  + 0.10 * environment_compatibility
  + 0.10 * historical_success
  + 0.08 * measured_skill_lift
  - 0.22 * anti_trigger_match
  - 0.14 * staleness_risk
  - 0.12 * scope_conflict
```

The exact weights are configuration, not doctrine. The important behavior is:

- strong penalties for anti-triggers and incompatibility;
- measured value affects ranking;
- the system may abstain;
- confidence must clear an absolute threshold;
- the top candidate must clear a margin over the next candidate;
- a small bundle is allowed only when the skills are non-conflicting and compositional.

## Why embeddings alone are insufficient

Procedures are ordered and contextual. Two errors may be semantically similar but require different actions because of:

- library version;
- transaction boundary;
- symbol type;
- repository convention;
- operating system;
- available tools;
- previous failed attempt.

The structural and compatibility channels prevent a plausible semantic match from becoming an unsafe injection.

## Query rewriting

Before vector search, create a canonical procedure query:

- remove repository-specific identifiers where they are incidental;
- preserve framework, error class, version, and outcome;
- convert raw symptoms into a reusable task statement;
- retain temporal or causal order where it matters.

Example:

```text
Raw:
"Order 884 fails in get_order on line 188 after db.close()"

Canonical:
"Resolve access to an ORM object's unloaded attributes after its session has closed,
while preserving response serialization and transaction boundaries."
```

Search both raw and canonical forms.

## Progressive disclosure

```mermaid
flowchart TD
    A[All active skills] --> B[Layer 1: name, description, compatibility summary]
    B --> C{Skill selected?}
    C -- No --> Z[No additional context]
    C -- Yes --> D[Layer 2: SKILL.md body]
    D --> E{Detailed evidence needed?}
    E -- No --> F[Execute with core guidance]
    E -- Yes --> G[Layer 3: focused reference or script]
```

Runtime policy:

- Initial discovery uses structured metadata and compact descriptions.
- Full `SKILL.md` loads only after selection.
- References load one file at a time.
- Scripts execute only when their preconditions are satisfied.
- Evals, provenance, and historical metrics remain outside the normal prompt.

## Model-invoked and user-invoked skills

### Model-invoked

Use when the agent must recognize the situation autonomously.

Requirements:

- highly precise description;
- tested anti-triggers;
- strict confidence threshold;
- observable explanation of why it fired.

### User-invoked

Use when a developer intentionally requests a workflow.

Benefits:

- no autonomous-trigger false positives;
- near-zero ambient context cost;
- good fit for maintenance commands, release operations, and destructive workflows.

The registry stores invocation policy independently of any one harness and exports the closest supported harness representation.

## Skill composition

Avoid indiscriminately loading many skills.

Composition rules:

- default maximum: one skill;
- allow two or three only when the task clearly spans independent modules;
- reject bundles with overlapping or contradictory constraints;
- order skills by dependency;
- evaluate bundles independently from their component skills;
- prefer a meta-skill only after repeated evidence shows stable composition.

## Learning from retrieval outcomes

Each use updates evidence, not instructions directly:

- retrieved and succeeded;
- retrieved and failed;
- retrieved but ignored;
- false trigger;
- user explicitly selected;
- user rejected recommendation;
- skill was useful only with another skill.

These signals feed lifecycle review and future ranking.

## Retrieval evaluation

Measure:

- recall of the correct skill;
- precision of autonomous invocation;
- mean reciprocal rank;
- false activation rate;
- abstention quality;
- outcome lift after retrieval;
- token cost of discovery and loading;
- version-compatibility failure rate;
- cross-harness transfer.

Retrieval success is not “the skill appeared in top-k.” The final question is whether loading it improved the task outcome.
