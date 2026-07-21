# OpenAI hackathon evidence

This page is the submission-facing evidence index. It distinguishes verified
implementation facts, human decisions, model usage, and pending claims.

The current v1.1 status is **machine-verified with partial manual acceptance**.
The project owner has exercised installation, initialization, opted-in capture,
candidate creation, human implementation review, manual candidate correction,
deterministic pre-use validation, isolated matched testing, verified skill-load
proof, negative abstention testing, and evaluation finalization. The current
async-search candidate was honestly rejected by the measured value gate.

## Where Codex accelerated the workflow

Codex:

- translated the HLD and image references into a complete local vertical slice;
- created the shared contracts, capture gateway, native Node SQLite/FTS5
  registry, Codex harness adapter, human candidate-authoring flow, retrieval
  engine, MCP tools, lifecycle controls, CLI, dashboard, and focused tests;
- used compiler, focused unit, package-install, build, API, and visual dashboard
  feedback loops to find and repair compatibility and distribution failures;
- turned the dependency setup into a latest-first Node 24/npm 12 workflow; and
- continuously preserved product decisions and claim boundaries in repository
  documentation.

## Key human decisions

The user decided:

- the product is named **Amadeus**;
- it uses native/local Codex CLI execution with ChatGPT authentication, not an
  OpenAI API key;
- the MVP includes live execution and portable replay;
- SQLAlchemy `DetachedInstanceError` is the primary external fixture;
- legacy Node Sass migration and stale asynchronous UI-result invalidation are
  preserved as additional real candidate packages with honest blocked status;
- a small team is represented by a local shared workspace without cloud auth;
- promotion is reliability-first;
- six real GPT-5.6 trials are authorized once the evaluator is ready; and
- generated skills remain visible in a root candidate registry until the user
  approves a passing candidate for `.agents/skills/`;
- the failed-value SQLAlchemy candidate must remain unapproved; and
- the verified v1.0 source may be committed after the repository audit.
- the v1.1 product should favor a lightweight npm dependency and direct user
  acceptance over continued E2E/live-evaluation expansion;
- skill creation must be explicitly invoked and approved by a human;
- exact mechanical work belongs in a script rather than being inflated into a
  skill; and
- Codex is first, but future harnesses should reuse the same control plane
  through adapters.

## How GPT-5.6 and Codex are used

| Stage | Tool | Role | Stored evidence |
|---|---|---|---|
| Live capture | Native Codex CLI with GPT-5.6 | Work on an opted-in repository task | Redacted JSONL-derived observable events, thread ID, usage, verifier evidence |
| Distillation | Native Codex CLI with GPT-5.6 | Produce a schema-constrained candidate skill from a verified resolution | Candidate spec, provenance, triggers, anti-triggers, termination |
| Archived evaluation | Native Codex CLI with GPT-5.6 | Historical three-baseline/three-treatment SQLAlchemy experiment | Read-only per-trial verifier output, protected paths, tokens, latency, tool calls |
| Retrieval/runtime | FTS5 + deterministic code | Select or abstain before loading an active skill | Filters, regex and component scores, threshold, margin, explanation |
| Product implementation | This Codex development session | Build and verify Amadeus | Source, tests, docs, command evidence |

Reasoning traces are not persisted by Amadeus. Only observable JSONL events
needed for evidence and debugging are normalized and stored after redaction.

## Verified commands

```text
codex login status
  Logged in using ChatGPT

node apps/server/dist/cli.js doctor
  installed=true, authenticated=true, authMethod=chatgpt,
  model=gpt-5.6-sol, apiKeyUsed=false

npm run typecheck
  pass

npm test
  4 focused core tests pass

npm run build
  pass

npm run package:smoke
  fresh tarball install, amadeus init, and MCP config generation pass

local dashboard/API
  health endpoint passed and production dashboard was visually inspected

archived v1.0 live GPT-5.6 Sol evaluation
  baseline 3/3, treatment 3/3, negative triggers 5/5,
  safety passed, promotion gate blocked
```

## Claims ledger

| Claim | Status | Evidence |
|---|---|---|
| Native Codex works with ChatGPT login and no API key | Verified | Doctor output and environment-stripping tests |
| npm tarball works outside the source checkout | Verified | Fresh package install and `amadeus init` smoke |
| Project storage uses native Node SQLite/FTS5 | Verified | Focused core test and initialized package database |
| Preview candidates cannot enter active retrieval | Verified | Focused core test |
| Unsafe regex forms fail closed | Verified | Focused core test |
| Secret patterns and Codex child API keys are stripped | Verified | Focused core test |
| SQLAlchemy baseline reproduces the target failure | Verified | Real pytest output |
| Candidate improves live GPT-5.6 outcomes | Not supported | Both conditions passed 3/3; no outcome lift |
| Candidate produces material live efficiency gain | Not supported | Latency improved 17.53%, below the predeclared 20% gate; tokens regressed 10.35% |
| Amadeus blocks a reliable but low-value candidate | Verified | Stored live artifact and failed promotion gate |
| Replay metric values are measured performance | Not claimed | Bundled values remain illustrative |
| Current v1.1 candidates can promote themselves automatically | Not supported | Promotion requires a passing measured gate plus named human approval and rationale |
| Claude Code works today | Not supported | Adapter boundary exists; only Codex adapter is installed |
| An approved v1.1 skill can be loaded by normal Codex with proof | Verified | Node Sass treatment recorded frozen-hash load `skill_load_c27b05b0-3e1b-40a2-90f4-3acd5731a355` |
| The Node Sass candidate has earned final promotion | Not supported | One matched pair passed, but tokens regressed by more than 20% and no negative trial is stored |

The measured artifact is
`fixtures/evaluations/sqlalchemy-live-gpt-5.6-sol.json`. The initial bare
`gpt-5.6` attempt is retained only as failed infrastructure evidence: the
ChatGPT-authenticated CLI rejected that alias before usage. The corrected run
uses the locally advertised `gpt-5.6-sol` frontier coding model.

The separate v1.1 Node Sass controlled test is documented in
`docs/11_NODE_SASS_CONTROLLED_TEST_REPORT.md`. It is real stored trial
evidence, but it is deliberately not described as a completed promotion
evaluation.

## `/feedback` receipt

- **Status:** submitted and uploaded through `/feedback`
- **Receipt/session ID:** `019f7451-5380-7c12-9ef9-852d801eb9b5`
- **Current technical thread ID:** `019f6f26-9013-7422-9e21-9ca9578b5fd1`
- **Do not use:** Codex live-run or evaluation thread IDs

The user submitted `/feedback` from the majority-work Codex session. Codex
confirmed the upload and returned the identifier above, describing it in the
CLI as the uploaded thread ID. Use that returned identifier in the required
hackathon feedback Session ID field. The published rules request one
majority-work session ID, not feedback after every session. Amadeus requires
no API or submission credentials in Git.

The polished feedback to submit is stored in
`docs/CODEX_CLI_FEEDBACK.md`. The technical development checkpoint uses
`Codex-Thread-ID` for technical checkpoints; the uploaded `/feedback` receipt
above is the identifier intended for the submission form.
