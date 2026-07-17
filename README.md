# Amadeus

> Amadeus turns verified Codex runs into agent skills that earn their place.

Amadeus is a local-first procedural-memory control plane for coding agents. It
captures an explicitly opted-in native Codex run, keeps only redacted observable
events, distills a verified resolution into a reviewable Agent Skill, evaluates
that candidate against a matched no-skill baseline, and promotes it only after
strict reliability gates and human approval.

The project uses the local Codex CLI with ChatGPT authentication. It does not
need, read, or forward an OpenAI API key.

Version **1.0.0** covers the complete hackathon vertical slice: consented
capture, distillation, human review, matched evaluation, strict promotion,
hybrid retrieval with abstention, lifecycle audit, MCP/CLI surfaces, and the
dashboard/replay demo.

This status is **machine-verified, not yet user-accepted**. The automated and
native Codex evidence below passes, but the project owner has not yet completed
manual acceptance testing of the core workflow.

## One-command setup

Prerequisites are macOS, Git, `uv`, the native Codex CLI, and Node 24 LTS with
npm 12. This repository was verified with Node `24.18.0` and npm `12.0.1`.
The repository includes `.nvmrc`; if a shell still defaults to Node 20, run
`nvm use` before the one-command setup.

```bash
npm run bootstrap
```

That installs the latest declared dependencies, builds every workspace,
initializes SQLite/FTS5, seeds the portable replay, and caches the quantized
local embedding model. If the model download is unavailable, Amadeus
automatically uses deterministic local embeddings.

Start the dashboard:

```bash
npm run dev
```

Open `http://127.0.0.1:5173`. For a no-network, no-credit demonstration, click
**Replay golden path** or run:

```bash
npm run demo:replay
```

## Judge path

The fastest evidence path is:

1. Open **Overview** and replay the SQLAlchemy golden path.
2. Open **Live Sessions** to inspect consent, redacted observable events,
   verifier evidence, and the native Codex boundary.
3. Open **Candidate Review** to inspect triggers, anti-triggers, constraints,
   provenance, and the human decision.
4. Open **Evaluation Runs** for the stored six-run GPT-5.6 Sol comparison and
   inspect why the reliability-first value gate blocked promotion.
5. Open **Skill Registry**, run the positive query, then change it to Django to
   see hard-filter abstention and inspect lifecycle/audit history.

## What is implemented

- Native `codex exec --json` capture using GPT-5.6 and existing ChatGPT login.
- Explicit capture consent and secret redaction before SQLite persistence.
- Structured candidate distillation after verified resolution evidence.
- Local two-member workspace for review comments and named approvals.
- Six-trial matched evaluator: three clean baseline repositories and three clean
  candidate-enabled repositories, each with deterministic pytest verification
  and protected-path hashing.
- Reliability-first promotion gate with negative-trigger and safety checks.
- SQLite registry, FTS5 lexical search, local quantized semantic embeddings,
  deterministic fallback, compatibility filters, confidence threshold, margin,
  explanation, and abstention.
- Agent Skill export shape and six-tool MCP surface for retrieval, evidence,
  feedback, skill loading, and outcomes.
- Lifecycle transition simulation with rationale and audit history.
- Polished React dashboard plus portable bundled replay.

## Evidence boundary

The fixture in `fixtures/replay/sqlalchemy-golden.json` remains a clearly
labeled illustrative golden-path replay. It is never presented as measured
performance.

The real six-run artifact is
`fixtures/evaluations/sqlalchemy-live-gpt-5.6-sol.json`. All three baseline and
all three treatment runs passed, as did five actual negative-trigger checks and
all protected-path checks. Treatment median latency improved by 17.53%, median
input tokens increased by 10.35%, and tool calls were unchanged. Because the
predeclared policy requires outcome lift or at least a 20% material efficiency
gain, Amadeus blocked promotion. The threshold was not tuned after seeing the
data.

The baseline fixture itself is real and deterministic:

```bash
cd fixtures/sqlalchemy-detached
uv run pytest -q
```

It produces one passing policy test and one failing reproduction with
`sqlalchemy.orm.exc.DetachedInstanceError`. The evaluator must fix the
implementation without changing `tests/` or `pyproject.toml`.

## Architecture

```mermaid
flowchart LR
    U[Developer] -->|explicit consent| C[Native Codex CLI]
    C -->|JSONL observable events| G[Capture gateway]
    G -->|redacted events| D[(SQLite)]
    D --> V[Verified resolution]
    V -->|GPT-5.6| R[Candidate review]
    R --> E[3 baseline + 3 treatment trials]
    E --> P{Reliability gate}
    P -->|human approval| S[Skill registry]
    P -->|fail| X[Revise or reject]
    Q[Task or error] --> H[Hybrid retrieval]
    S --> H
    H -->|threshold + margin| A[Activate one skill]
    H -->|insufficient evidence| B[Abstain]
```

The exported skill folder is never used as the retrieval index. Runtime skill
content stays lean; provenance, historical metrics, eval artifacts, and audit
records stay in the control plane.

## Commands

```bash
npm run bootstrap                 # install, build, seed, cache local model
npm run dev                       # API :8787 + Vite :5173
npm start                         # clean production build + one local server
npm run amadeus -- doctor         # verify Codex CLI and ChatGPT auth
npm run demo:replay               # deterministic no-credit replay
npm run amadeus -- run --repo <git-repo> --task "<task>" --consent
npm run amadeus -- eval --candidate candidate_detached_instance
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run verify
```

The live evaluator additionally requires
`--live --confirm-credit-use`; this deliberate friction prevents accidental
consumption of Codex allowance.

This is one npm-workspaces project, not three independently operated systems.
Each workspace has its own `package.json` so npm can express UI, server, and
shared-contract dependency boundaries. Each `dist/` is that workspace's
generated build output and is ignored by Git. Use the root commands above:
`bootstrap`, `dev`, `start`, and `verify` are the umbrella paths, so normal
setup and judging do not require separate workspace commands.

## Repository map

- `apps/server/` — Codex adapter, capture, distillation, evaluation, retrieval,
  lifecycle, MCP, SQLite, and HTTP/SSE APIs.
- `apps/web/` — local React/Vite control-plane dashboard.
- `packages/contracts/` — shared Zod contracts.
- `fixtures/` — deterministic SQLAlchemy task, schema, replay, and stored live
  GPT-5.6 Sol evaluation evidence.
- `skills/` — visible candidate packages, machine-readable state, and
  user-maintained human review records; unapproved skills do not enter
  `.agents/skills/`.
- `docs/` — product direction, architecture, decisions, demo, and evidence log.
- `Image_reference/` — original product-practice references that informed
  triggers, evals, progressive disclosure, and no-op removal.

## Hackathon evidence

See [docs/09_HACKATHON_EVIDENCE.md](docs/09_HACKATHON_EVIDENCE.md) for the
Codex acceleration record, human decision points, GPT-5.6 usage, verification
commands, and the `/feedback` receipt placeholder. A feedback receipt is not a
Codex thread ID; it is recorded only after the user actually submits `/feedback`.
See [docs/CODEX_CLI_FEEDBACK.md](docs/CODEX_CLI_FEEDBACK.md) for the polished
session feedback, current thread provenance, and the distinction between
machine verification and user acceptance.

The hackathon asks for one `/feedback` Session ID from the session where most of
the project was built, not feedback after every session or before every commit.
That receipt remains pending until the user submits `/feedback`; Amadeus has no
API credential to commit.
