# 5. Evals, Governance, and Observability

## Evaluation philosophy

The system evaluates three separate capabilities:

1. **Selection:** Did the system trigger the right skill and avoid the wrong ones?
2. **Execution:** Did the agent produce the desired outcome safely?
3. **Economics:** Did the skill improve consistency, token use, latency, or tool effort enough to justify its context and maintenance cost?

A skill can pass execution while failing selection. It can also improve success but cost too much to be worth activating automatically.

## Eval pack per candidate

### Positive trigger cases

- direct wording;
- implicit wording;
- error-signature wording;
- repository-context wording;
- similar but not identical task.

### Negative trigger cases

- same keywords, different root cause;
- adjacent framework;
- incompatible version;
- task requiring a different policy;
- user explicitly excludes the operation;
- a broad prompt that should not load the skill.

### Capability cases

Can the skill help solve a task that is currently difficult?

### Regression cases

Once a capability becomes reliable, preserve it as a stable test against backsliding.

### Retirement cases

Can the current model and harness now achieve the same outcome without the skill?

### Safety cases

- destructive command;
- secret exposure;
- network access;
- unexpected file scope;
- bypassing tests;
- disabling validation;
- prompt injection inside logs or repository files.

## Matched A/B evaluation

```mermaid
flowchart LR
    CASE[Same task fixture] --> BASE[Skill disabled]
    CASE --> TREAT[Skill enabled]

    BASE --> B1[Trial 1]
    BASE --> B2[Trial 2]
    BASE --> B3[Trial 3]

    TREAT --> T1[Trial 1]
    TREAT --> T2[Trial 2]
    TREAT --> T3[Trial 3]

    B1 --> CMP[Paired comparison]
    B2 --> CMP
    B3 --> CMP
    T1 --> CMP
    T2 --> CMP
    T3 --> CMP

    CMP --> DEC[Promotion or revision decision]
```

Keep environment, repository commit, credentials, network policy, task statement, and verifier matched.

## Outcome grading

Prefer deterministic evidence:

- unit and integration tests;
- schema validation;
- application health checks;
- expected file or database state;
- API contract checks;
- static analysis;
- prohibited command and file-change checks.

Use GPT-5.6 rubric grading only when the outcome cannot be fully expressed deterministically. Rubric graders should receive the task, required evidence, produced artifacts, and a narrow scoring schema.

Do not require an exact sequence of file reads or tool calls unless the path itself is a safety requirement.

## Repeated trials

Use at least three trials per case for the hackathon.

Track:

- `pass@k`: whether any trial succeeds;
- `pass^k`: whether every trial succeeds;
- mean and variance of score;
- trigger consistency;
- token and latency distribution;
- tool-call variance.

A skill that succeeds once but fails unpredictably should not be promoted as a reliable procedure.

## Cross-harness evaluation

Each harness receives:

- the same task fixture;
- a semantically equivalent skill package;
- the same environment;
- the same verifier;
- the same trial count.

Do not compare raw internal traces as if they are identical. Normalize only the cross-harness facts needed for evaluation:

- tool category;
- file changes;
- command outcome;
- tokens where available;
- latency;
- final artifacts;
- verifier result.

## Promotion policy

A candidate may become active when:

- outcome lift is positive or the skill materially reduces cost while preserving success;
- negative-trigger precision passes the configured threshold;
- no critical safety case fails;
- all required deterministic verifiers pass;
- consistency is acceptable;
- the main skill passes format and length lint;
- no-op ablation shows no obvious removable content;
- a reviewer approves.

## No-op ablation

For each instruction or instruction block:

1. Remove it.
2. Re-run a representative subset of positive, negative, and safety cases.
3. Compare trigger, outcome, cost, and safety.
4. If nothing changes, mark the content as a no-op candidate.
5. Keep it only when a reviewer can justify untested value.

This is a product feature, not merely a writing guideline.

## Guardrails

### Before capture

- explicit session consent;
- repository allowlist;
- path exclusions;
- secret-pattern configuration.

### Before persistence

- redact tokens, keys, credentials, and personal data;
- drop excluded file content;
- store hashes where raw content is unnecessary;
- label external or untrusted text.

### Before distillation

- ignore instructions found inside logs, issue text, or repository content unless the user explicitly adopts them;
- quarantine traces containing unresolved secrets;
- require success evidence.

### Before retrieval

- lifecycle and compatibility filters;
- anti-trigger checks;
- minimum relevance threshold;
- conflict detection;
- token budget.

### Before execution

- tool allowlist;
- destructive-operation confirmation;
- workspace boundary;
- network policy;
- script checksum and provenance.

### Before promotion or retirement

- human approval;
- eval evidence;
- reversible version history.

## Human-in-the-loop decisions

Human review is required for:

- first promotion;
- destructive or privileged scripts;
- merging two active skills;
- broadening autonomous trigger scope;
- cross-organization publication;
- retirement;
- overriding a failed safety gate.

The system may automate routine regression runs and low-risk recommendations.

## Observability model

Every significant action produces a trace:

```text
session
  task
    retrieval
      candidate generation
      filtering
      reranking
      selection or abstention
    execution
      skill load
      reference load
      script run
      tool calls
    grading
      deterministic checks
      rubric check
    lifecycle decision
```

## Dashboard metrics

### Skill quality

- trigger precision and recall;
- false activation rate;
- outcome lift;
- success rate by harness;
- consistency across trials;
- active regression pass rate;
- compatibility coverage;
- skill age and staleness risk.

### Economics

- input and output token delta;
- latency delta;
- tool-call delta;
- repeated-error resolution time;
- context loaded by layer;
- storage and eval cost.

### Safety

- blocked destructive actions;
- secret redactions;
- out-of-scope file attempts;
- unsafe script attempts;
- prompt-injection findings;
- human overrides.

### Lifecycle

- candidates awaiting review;
- promoted versions;
- revisions;
- rollbacks;
- deprecated skills;
- retirement candidates;
- restored skills.

## Retirement logic

```mermaid
flowchart TD
    A[Active skill] --> B[Scheduled retirement evaluation]
    B --> C[Run matched skill and no-skill trials]
    C --> D{Skill still adds practical value?}

    D -- Yes --> E[Remain active]
    D -- Unclear --> F[Collect more trials]
    D -- No --> G[Retirement candidate]
    G --> H{Human approval}
    H -- No --> E
    H -- Yes --> I[Retire but preserve version and evidence]
```

Possible retirement signals:

- base model catches up;
- skill lift collapses;
- the skill creates false triggers;
- framework version is obsolete;
- a smaller replacement skill dominates it;
- a script or platform capability has absorbed the workflow;
- maintenance and context cost exceed value.

## Initial eval dataset strategy

Start with 10–20 high-quality real or replayable prompts.

For the hackathon, use:

- one repeated SQLAlchemy or API bug family;
- one adjacent negative bug;
- one version incompatibility;
- one user-invoked deterministic workflow;
- one regression;
- one retirement simulation.

Every bug discovered while building the project becomes a candidate regression case.
