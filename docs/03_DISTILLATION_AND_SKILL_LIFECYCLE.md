# 3. Distillation and Skill Lifecycle

> **1.1 implementation note:** this document preserves the broader target
> lifecycle. The current product does not perform automatic candidate detection
> or promotion. A human explicitly runs `amadeus skill create`, chooses or
> overrides skill/script classification, supplies reviewer/rationale/confirmation,
> and receives a local `reviewed_preview` that cannot enter active retrieval.
> See `docs/10_IMPLEMENTATION_STATUS.md` for current behavior.

## Final decision: hybrid capture, post-resolution distillation

Amadeus should **not** continuously listen to every terminal session on the machine, and it should **not** depend on an agent remembering to call an MCP tool after every bug.

Use a hybrid design:

1. **Opt-in passive capture** inside an Amadeus-managed agent session.
2. **Automatic candidate detection** at meaningful checkpoints and session completion.
3. **Explicit MCP controls** for marking resolution, feedback, and provenance.
4. **No automatic activation or promotion** until the candidate passes review and evaluation.

This gives enough automation for the demo without making capture brittle or invasive.

## Ways a session enters the system

### Path A — Managed session

The developer launches a coding-agent task through the product.

Conceptual command:

```bash
proceduralos run codex
```

The gateway starts Codex, records the session, and associates all events with a task and repository snapshot.

This is the primary hackathon path because it is deterministic and easy to demonstrate.

### Path B — Harness hook or plugin

Where the harness exposes lifecycle hooks, the adapter captures events without wrapping the entire process.

This is useful after the MVP but should not be required for the golden path.

### Path C — Explicit MCP capture

The user or agent invokes:

- `mark_resolution`
- `record_feedback`
- `report_outcome`

This is the fallback when passive evidence is insufficient and the explicit control for high-value learning moments.

### Path D — Imported trace

A stored Codex, Claude Code, or Gemini CLI trace can be imported and replayed. This is useful for judging, deterministic demos, and cross-harness comparisons.

## What counts as a learning moment

A run is eligible for candidate detection when at least one of these is true:

- The same normalized error signature has appeared in multiple runs.
- A human corrected the agent and the corrected result passed verification.
- A failed approach was followed by a successful materially different approach.
- A repeated workflow consumed substantial tokens or tool calls.
- A repository convention had to be explained more than once.
- A successful procedure transferred across two related tasks.
- A reviewer explicitly marks the resolution as worth distilling.

Eligibility is not promotion.

## Evidence gates before distillation

At least one strong success signal is required:

- tests pass;
- a deterministic acceptance script passes;
- the application starts and a target interaction succeeds;
- an API response satisfies its contract;
- a reviewer confirms the outcome;
- a known failure signature is absent after the fix;
- an artifact matches a validated schema or oracle.

A model saying “done” is not success evidence.

## Candidate classification

Before authoring a skill, classify the learning:

| Class | Store as | Example |
|---|---|---|
| Reusable procedure | Candidate skill | How to diagnose and fix a recurring migration failure |
| Repository fact | Semantic memory / reference | This service uses port 5432 |
| One-off incident | Episodic memory only | A typo in one fixture |
| Deterministic operation | Script plus thin skill | Rebuild generated clients in an exact order |
| Policy or invariant | Constraint skill / repository guidance | Always run contract tests before opening a PR |
| Unsafe or unverified | Quarantine | A fix that disables checks |

## Distillation pipeline

```mermaid
flowchart TD
    A[Completed captured run] --> B{Verified outcome?}
    B -- No --> EPI[Keep as episodic evidence]
    B -- Yes --> C[Normalize and redact trajectory]

    C --> D[Extract task, errors, changes, tests, feedback]
    D --> E[Cluster with related runs and active skills]

    E --> F{Reusable pattern?}
    F -- No --> EPI
    F -- Existing skill --> REFINE[Create refinement proposal]
    F -- New pattern --> NEW[Create new candidate]

    REFINE --> CONTRAST[Contrast successes, failures, and negative cases]
    NEW --> CONTRAST

    CONTRAST --> DISTILL[GPT-5.6 structured distillation]
    DISTILL --> LINT[Lean-skill lint and no-op checks]
    LINT --> PACK[Candidate skill and eval pack]
    PACK --> REVIEW[Human review]
    REVIEW --> EVAL[Matched isolated evaluation]
    EVAL --> DECIDE{Promotion gates pass?}

    DECIDE -- Yes --> ACTIVE[Active skill version]
    DECIDE -- Revise --> CONTRAST
    DECIDE -- No --> REJECT[Rejected with evidence]
```

## Structured distillation input

The distiller receives a compact evidence bundle rather than a raw unbounded transcript:

- canonical task statement;
- repository and environment profile;
- normalized error signatures;
- successful and failed action summaries;
- final patch summary;
- tests and acceptance evidence;
- reviewer feedback;
- related prior runs;
- nearest existing skills;
- known negative cases;
- redacted trace pointers.

## Structured distillation output

The output schema should represent:

```yaml
intent:
  goal: ""
  reusable_problem: ""

activation:
  must_match: []
  supporting_signals: []
  must_not_match: []

execution:
  goals: []
  constraints: []
  decision_points: []
  references: []
  scripts: []

termination:
  success_evidence: []
  stop_conditions: []
  escalation_conditions: []

compatibility:
  harnesses: []
  languages: []
  frameworks: []
  versions: []
  required_tools: []

provenance:
  source_runs: []
  reviewer_notes: []
  confidence: 0.0
```

The exported `SKILL.md` is generated from this structured representation. The registry retains the complete structured record.

## Skill authoring rules

### Describe outcomes and constraints

Good:

> Update the configured database port to 5432, preserve valid JSON, and run the configuration tests before completion.

Avoid:

> Read the file, go to line four, replace the value, save, reopen it, then run command X.

### Use scripts for deterministic paths

A script is appropriate when:

- order must be exact;
- parsing must be deterministic;
- validation must be reproducible;
- safety checks must not be skipped;
- an operation is mechanical and stable.

The skill explains when to use the script, its inputs, expected output, and how to react to failure.

### Keep the main skill compact

The main skill contains:

- scope;
- activation boundaries;
- goals;
- constraints;
- decision rules;
- success and stop conditions;
- links to focused references or scripts.

It does not contain:

- complete source traces;
- broad background documentation;
- duplicated generic coding advice;
- eval datasets;
- historical metrics;
- every known edge case inline.

### Remove no-ops

Examples of likely no-ops:

- “Be thorough.”
- “Write high-quality code.”
- “Make the code easy to read.”

A line remains only when it changes a tested outcome, trigger boundary, safety property, or required artifact.

## Candidate skill package

The portable artifact remains standard and lean:

```text
skills/
└── fix-detached-sqlalchemy-instance/
    ├── SKILL.md
    ├── references/
    │   ├── diagnosis.md
    │   └── compatibility.md
    ├── scripts/
    │   └── verify_fix.py
    └── assets/
        └── expected-report.json
```

Control-plane material is stored separately:

```text
control-plane/
├── evals/<skill-id>/
├── provenance/<skill-id>/
├── runs/<run-id>/
└── lifecycle/<skill-id>/
```

This prevents eval answers, source traces, and governance metadata from polluting runtime context.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Observed
    Observed --> Candidate: verified reusable resolution
    Candidate --> Review
    Review --> Evaluating: approved for trials
    Review --> Rejected: not reusable or unsafe

    Evaluating --> Active: promotion gates pass
    Evaluating --> Candidate: revise
    Evaluating --> Rejected: no measurable value

    Active --> RegressionProtected: stable capability evals
    RegressionProtected --> Active: normal operation
    Active --> RolledBack: regression or unsafe behavior
    RegressionProtected --> RolledBack: backslide

    Active --> Deprecated: compatibility or scope warning
    RegressionProtected --> RetirementCandidate: no-skill baseline catches up
    Deprecated --> RetirementCandidate
    RetirementCandidate --> Retired: human approval
    RetirementCandidate --> Active: still adds value

    RolledBack --> Candidate: refine from failure
    Retired --> Active: reversible restore
```

## Promotion requirements

A candidate is promoted only when:

- it improves or preserves task success against the no-skill baseline;
- negative-trigger precision meets the chosen threshold;
- safety checks pass;
- token and latency overhead are acceptable;
- results are consistent across repeated trials;
- scope and compatibility are explicit;
- a reviewer approves the evidence.

## Update and merge policy

When a new resolution resembles an existing skill:

1. Retrieve the active skill and its evidence.
2. Compare the new success and prior failure trajectories.
3. Determine whether to:
   - add a negative case;
   - narrow the trigger;
   - update compatibility;
   - add a script;
   - split the skill;
   - merge procedures;
   - create a new version.
4. Re-run the full regression and negative suite.
5. Preserve the prior active version for rollback.

## Retirement test

A skill becomes a retirement candidate when matched evaluations with the skill disabled produce equivalent outcomes within a practical margin, or when its maintenance and context cost exceed its measured value.

Retirement is never inferred from age alone.
