# Implementation decisions

This log records decisions made while turning the pre-existing HLD into the
hackathon vertical slice. The earlier documents use the working title
**ProceduralOS**; the implemented product name is **Amadeus**.

## ADR-001 — Native Codex, not an API integration

- **Status:** accepted
- **Decision:** execute the installed Codex CLI and use its existing ChatGPT
  authentication. Live paths invoke `codex exec -m gpt-5.6-sol --json`, the
  locally advertised frontier coding variant in the GPT-5.6 family.
- **Guardrail:** remove `OPENAI_API_KEY` and `CODEX_API_KEY` from every child
  process and report API-key authentication as not live-ready.
- **Why:** this matches the requested local setup, preserves native Codex
  behavior, and avoids a second credential boundary.

## ADR-002 — One local TypeScript vertical slice

- **Status:** accepted
- **Decision:** use npm workspaces with React/Vite, Fastify, shared Zod
  contracts, and SQLite/FTS5.
- **Why:** one language and one install graph keep the hackathon path fast while
  still separating UI, service, and contracts.
- **HLD deviation:** the production-oriented Postgres/vector/queue topology is
  intentionally deferred. SQLite is enough to demonstrate the complete causal
  loop locally.

## ADR-003 — Local semantic retrieval with deterministic fallback

- **Status:** accepted
- **Decision:** cache the current quantized
  `onnx-community/all-MiniLM-L6-v2-ONNX` embedding model inside
  `.amadeus/models`; combine semantic, lexical, error, structural,
  compatibility, historical-success, and measured-lift signals.
- **Fallback:** stable local hashed n-gram embeddings plus FTS5.
- **Guardrail:** hard compatibility filters run before ranking; activation
  requires a `0.72` score and `0.10` margin, otherwise retrieval abstains.

## ADR-004 — Reliability before efficiency

- **Status:** accepted
- **Decision:** a candidate must pass every treatment trial, every negative
  trigger, safety/protected-path checks, and deliver outcome lift or material
  efficiency without a 20% economic regression.
- **Why:** a skill that is cheaper but less reliable does not earn activation.

## ADR-005 — Live evidence plus portable replay

- **Status:** accepted
- **Decision:** support six isolated live GPT-5.6 trials and a deterministic
  bundled replay.
- **Evidence rule:** replay metrics remain labeled illustrative until replaced
  by stored live artifacts. The UI may demonstrate the workflow but cannot turn
  sample values into a performance claim.

## ADR-006 — Local shared workspace without product authentication

- **Status:** accepted for MVP
- **Decision:** seed a named owner and reviewer in one local workspace. Comments,
  approvals, lifecycle actions, and rationale are persisted and auditable.
- **Deferred:** accounts, remote collaboration, cloud storage, and deployment.

## ADR-007 — Submission feedback and commit discipline

- **Status:** accepted
- **Decision:** commits still require explicit user authorization. The
  hackathon requires one `/feedback` Session ID from the Codex session where
  most of the project was built; it does not require a receipt after every
  session or before every commit.
- **Important distinction:** a `codex exec` thread ID is provenance for a run;
  it is not the `/feedback` receipt returned after submitting feedback.
- **Storage:** once supplied, record the receipt in the evidence page and the
  required submission-form field. A Git trailer is optional. Never commit
  credentials.

## ADR-008 — Preserve a failed promotion result

- **Status:** accepted after measurement
- **Decision:** keep the 20% material-efficiency threshold after the real
  comparison produced a 17.53% latency improvement, 10.35% token regression,
  unchanged tool calls, and no outcome lift.
- **Why:** lowering a threshold after observing the data would weaken the
  reliability-first story and overstate causal value. The candidate is useful
  as evidence that Amadeus can say no even when every capability trial passes.

## ADR-009 — Root candidate registry before runtime installation

- **Status:** accepted by user
- **Decision:** keep complete generated skill packages under
  `skills/candidates/`, with machine-readable status in `skills/registry.yaml`
  and user-maintained decisions in `skills/reviews/`.
- **Promotion boundary:** Codex cannot approve its own output. Transfer to
  `.agents/skills/` requires both a passing measured promotion gate and explicit
  named human approval with rationale.
- **Evaluation behavior:** treatment trials copy the visible candidate package
  into an isolated ignored repository so the package can be tested without
  activating it in the root project.
