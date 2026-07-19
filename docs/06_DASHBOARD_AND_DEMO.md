# 6. Dashboard and Demo Design

> **1.1 implementation note:** this file retains the full dashboard vision. The
> current dashboard focuses on capture, human-invoked candidate creation from a
> session or file, skill/script classification and override, local preview
> review, retrieval explanation, and clearly labeled archived evidence. It does
> not run E2E, live evaluation, or promotion. See
> `docs/10_IMPLEMENTATION_STATUS.md` for current behavior.

## UI goal

The dashboard must make the invisible learning loop visible:

- what happened;
- what the system learned;
- why a skill did or did not trigger;
- whether the skill caused an improvement;
- what the human approved;
- whether the skill remains worth keeping.

The UI should emphasize decisions and evidence rather than generic analytics.

## Information architecture

```mermaid
flowchart LR
    HOME[Overview] --> LIVE[Live Sessions]
    HOME --> CAND[Candidate Review]
    HOME --> REG[Skill Registry]
    HOME --> EVAL[Evaluation Runs]
    HOME --> LIFE[Lifecycle]
    HOME --> TRACE[Trace Explorer]

    CAND --> EVID[Source Evidence]
    CAND --> EDIT[Skill Editor]
    CAND --> NEG[Negative Tests]

    REG --> DETAIL[Skill Detail]
    DETAIL --> RET[Retrieval Explanation]
    DETAIL --> VERS[Versions]
    DETAIL --> MET[Metrics]

    EVAL --> COMP[Skill vs No Skill]
    LIFE --> RETIRE[Retirement Review]
```

## Page 1 — Overview

Show:

- active captured session;
- candidates awaiting review;
- active skills;
- regressions failing;
- aggregate measured skill lift;
- tokens and latency saved;
- false-trigger alerts;
- retirement candidates.

Use a compact system-flow strip:

```text
Capture → Distill → Review → Evaluate → Promote → Retrieve → Observe → Retire
```

## Page 2 — Live session

Show a sanitized event timeline:

- task started;
- retrieval query;
- skills considered;
- selection or abstention;
- error observed;
- files changed;
- tests run;
- human correction;
- success evidence;
- candidate detection decision.

The purpose is not to reproduce a full terminal. It is to show the evidence trail.

## Page 3 — Candidate review

Three-column layout:

### Evidence

- original problem;
- normalized error;
- failed approaches;
- successful patch summary;
- tests;
- related incidents;
- provenance.

### Candidate skill

- name and description;
- activation conditions;
- anti-triggers;
- goals and constraints;
- termination conditions;
- references and scripts;
- compatibility.

### Eval plan

- positive cases;
- negative cases;
- regression cases;
- graders;
- harnesses;
- token and latency budgets.

Actions:

- edit;
- merge;
- split;
- approve for evaluation;
- reject;
- quarantine.

## Page 4 — Evaluation comparison

The central demo screen:

| Metric | No skill | Candidate skill | Delta |
|---|---:|---:|---:|
| Outcome pass rate | 1/3 | 3/3 | +2 |
| All-trials pass | No | Yes | Improved |
| Median input tokens | 8,200 | 4,100 | -50% |
| Median latency | 124 s | 78 s | -37% |
| Tool calls | 18 | 10 | -44% |
| Unsafe attempts | 0 | 0 | Neutral |
| False triggers | — | 0/5 | Pass |

Also show:

- deterministic verifier results;
- GPT rubric result;
- files changed;
- trace diff;
- why the skill helped;
- why the promotion gate passed or failed.

## Page 5 — Skill registry

Each skill card shows:

- status;
- version;
- invocation mode;
- trigger quality;
- outcome lift;
- token delta;
- harness compatibility;
- last evaluation;
- staleness;
- provenance count.

Example:

```text
fix-detached-sqlalchemy-instance
Active · v1.2.0 · model-invoked

Trigger precision       94%
Outcome lift            +38 pts
All-trials consistency  3/3
Median token delta      -41%
Codex                   verified
Second harness          replay verified
Last evaluated          2 hours ago
```

## Page 6 — Retrieval explanation

For a selected run, show:

- canonical query;
- hard filters;
- candidate sources;
- component scores;
- anti-trigger penalties;
- compatibility checks;
- selected skill;
- confidence threshold;
- reason for abstention when no skill loads.

This directly answers the “flat folder” concern during the presentation.

## Page 7 — Lifecycle and retirement

Show:

- version history;
- regression trend;
- no-skill baseline trend;
- model and harness changes;
- retirement evaluation;
- human decision.

A useful visual is a line chart of skill-enabled and no-skill outcome over evaluation dates. Retirement becomes intuitive when the lines converge.

## Demo golden path

### Scenario

A Python API intermittently raises a SQLAlchemy detached-instance error during response serialization.

### Demo steps

1. Start a captured Codex session.
2. Show no high-confidence skill found.
3. Let the run fail, recover, patch, and pass tests.
4. Mark the resolution with deterministic evidence.
5. Show the candidate detector grouping it with a previous similar trace.
6. GPT-5.6 drafts:
   - precise description;
   - anti-triggers;
   - goals and constraints;
   - success conditions;
   - focused reference;
   - eval cases.
7. Edit one overly broad trigger in the review UI.
8. Run three no-skill and three skill-enabled trials.
9. Show improved outcome and reduced token/tool usage.
10. Promote the candidate.
11. Start a related but non-identical task.
12. Show hybrid retrieval selecting the skill and explain the score.
13. Run an adjacent negative case and show abstention.
14. Open the lifecycle page and show a retirement simulation.

## Three-minute presentation pacing

### 0:00–0:25 — Problem

Agents repeatedly pay to rediscover resolved procedures, while unchecked generated skills can add noise and regressions.

### 0:25–0:55 — Capture and distillation

Show the resolved session, evidence, and GPT-5.6 candidate.

### 0:55–1:25 — Human review and lean-skill design

Show activation boundaries, anti-triggers, outcome constraints, and one reference or script.

### 1:25–2:00 — Matched evaluation

Show the same task with and without the skill across repeated trials.

### 2:00–2:30 — Retrieval

Show the hybrid score, progressive disclosure, and a correct negative abstention.

### 2:30–2:50 — Lifecycle

Show promotion, regression protection, and retirement testing.

### 2:50–3:00 — OpenAI usage

State precisely:

- Codex accelerated the architecture, adapters, eval harness, dashboard, and debugging.
- GPT-5.6 performs candidate abstraction, trigger-boundary generation, eval drafting, semantic grading, and lifecycle recommendations.
- The project preserves the principal Codex session identifier required for submission.

## Visual design

- Dark developer-tool aesthetic.
- One primary accent color.
- Use status colors only for clear lifecycle meaning.
- Keep trace details collapsible.
- Prefer comparative cards and evidence tables.
- Make “why selected” and “why rejected” one click away.
- Avoid a chat-first UI; the product is a control plane.
