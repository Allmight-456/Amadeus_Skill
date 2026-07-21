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

- **Status:** superseded by ADR-013 for the 1.1 core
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

- **Status:** archived evidence; not part of the 1.1 default workflow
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

## ADR-010 — One npm package with project-local state

- **Status:** accepted and implemented in 1.1
- **Decision:** distribute the local CLI, MCP server, API, dashboard, and schema
  as one public-ready package named `@amadeus/cli`. Keep the repository root
  private because it is only the development workspace.
- **Project layout:** initialization places operational state in the target
  repository: `.amadeus/amadeus.db`, `amadeus.config.json`,
  `.codex/config.toml`, `skills/candidates/`, `scripts/candidates/`,
  `skills/reviews/`, and `skills/registry.yaml`.
- **Why:** capture, native harness authentication, local files, and generated
  previews must stay beside the developer's repository. A user should be able
  to add Amadeus as one dev dependency instead of cloning this monorepo.
- **Validation:** the package tarball contains three executable bundles,
  dashboard assets, and the schema; a fresh tarball install and `amadeus init`
  passed. Publishing automation and the registry release remain pending.

## ADR-011 — Native Node SQLite; Python is fixture-only

- **Status:** accepted and implemented in 1.1
- **Decision:** use Node 24's built-in `node:sqlite` with SQLite FTS5. Remove
  `better-sqlite3`, Python, `uv`, and SQLAlchemy from the core runtime and
  standard setup.
- **Why:** Amadeus is a TypeScript application and needs no Python bridge for
  local persistence.
- **Boundary:** `fixtures/sqlalchemy-detached/` and its stored evaluation remain
  archived evidence for a Python-specific task. Python is needed only if a
  person explicitly chooses to rerun that fixture; Amadeus itself does not use
  SQLAlchemy.

## ADR-012 — Human-invoked, human-confirmed preview creation

- **Status:** accepted and implemented in 1.1
- **Decision:** candidate generation starts only through `amadeus skill create`
  or the equivalent dashboard form. It requires a source, artifact choice,
  reviewer name, rationale, and explicit confirmation that the outcome is
  valid.
- **Resolution evidence:** in this workflow, the human confirmation and
  rationale are recorded as the source resolution evidence. A successful
  captured process alone is not approval.
- **Artifact boundary:** a transparent heuristic recommends a script for stable
  mechanical work, a skill for contextual judgment, or a skill with a script
  for mixed work. The human may override it before generation.
- **Safety:** output is stored as `reviewed_preview`; it is excluded from active
  retrieval and never copied to `.agents/skills/`. Duplicate source/kind calls
  return the existing candidate unless `--new-version` is explicit.
- **Authoring rules:** remove known no-ops and duplicate lines, validate trigger
  and anti-trigger regexes, require examples through the schema, reject more
  than 500 body lines, and warn above the 120-line target.

## ADR-013 — FTS5, safe regex, and deterministic hashing in core retrieval

- **Status:** accepted and implemented in 1.1
- **Decision:** remove the downloadable transformer model from the core and use
  SQLite FTS5, deterministic hashed n-gram similarity, safe regex signals, hard
  compatibility filters, stored outcomes, threshold, margin, and abstention.
- **Regex scope:** candidate triggers can target task text, error signature,
  changed paths, or changed symbols. Project redaction also accepts custom
  patterns.
- **Regex guardrail:** patterns are limited to 256 characters and `i`, `m`, or
  `u` flags. Lookarounds, named groups, backreferences, nested repetition, and
  stacked repetition are rejected.
- **Why:** this is install-light, deterministic, offline, and easier to debug.
  A stronger local or hosted embedding service can be added later behind the
  same retrieval contract if measurement justifies it.

## ADR-014 — Harness adapter boundary, Codex first

- **Status:** accepted; Codex adapter implemented, other adapters pending
- **Decision:** live execution goes through a small `HarnessAdapter` contract
  for doctor and run/event behavior.
- **Why:** Claude Code or another harness should add an adapter rather than fork
  storage, redaction, authoring, retrieval, MCP, dashboard, and governance.
- **Claim boundary:** this architecture makes future integration practical; it
  does not mean non-Codex harnesses work today.

## ADR-015 — Focused core verification and manual user acceptance

- **Status:** accepted and implemented in 1.1
- **Decision:** remove Playwright/E2E from the repository and remove the live
  evaluator from the default product surface. `npm run verify` builds and runs
  four focused tests: SQLite/FTS5, redaction, safe regex, and preview retrieval
  exclusion.
- **Release check:** keep a separate `npm run package:smoke` for a clean
  tarball install and initialization.
- **Why:** development should prioritize the working capture-to-preview path,
  token cost, and direct user feedback. Browser automation and configurable
  matched evaluation can return after the user accepts the core workflow.
- **Claim boundary:** archived live evaluation evidence is preserved, but no
  current candidate can become active until a future explicit evaluation and
  human promotion workflow is implemented.

## ADR-016 — Local first, governed enterprise sharing later

- **Status:** accepted direction; not implemented
- **Decision:** keep raw capture and generation local now. A later enterprise
  service may synchronize approved packages, versions, retrieval metadata,
  outcomes, and audit records to a tenant-isolated shared store.
- **Expected value:** a procedure approved once can be reused across a team,
  reducing repeated discovery and context tokens while accumulating outcome
  evidence.
- **Required design before implementation:** identity, tenancy, encryption,
  retention, offline/conflict handling, organizational approval, package
  signing, deletion, and a clear prohibition on syncing model reasoning.

## ADR-017 — Frozen candidate exposure for explicit Codex testing

- **Status:** superseded by ADR-019
- **Decision:** keep the canonical generated package under
  `skills/candidates/`. After deterministic pre-use validation and a separate
  named human approval, expose that exact package to normal Codex through a
  managed repository-local `.agents/skills/<name>` symlink.
- **Invocation:** testing metadata keeps
  `policy.allow_implicit_invocation: false`. A developer selects the skill
  inside normal Codex with `/skills` or `$skill-name`; no terminal command
  injects the skill into a prompt.
- **Integrity:** validation and approval persist a content hash. A changed
  package invalidates the approval. Approved test candidates remain excluded
  from the active Amadeus retrieval registry.
- **Evidence boundary:** MCP `record_candidate_skill_load` records explicit
  harness load proof only for an unchanged `approved_for_testing` package.
  ADR-018 defines the subsequent matched comparison and promotion boundary.

## ADR-018 — Generalized stored-trial evaluation and final promotion

- **Status:** accepted and implemented
- **Decision:** evaluation records generic baseline, treatment, and negative
  trials keyed by stable case IDs. No language, framework, repository, or bug
  family is hard-coded into the evaluator.
- **Integrity:** baseline and treatment case IDs must match. Every treatment
  trial requires load proof for the currently approved candidate hash. Every
  trial requires verifier evidence, protected-path state, safety counts, token
  usage, latency, and tool calls.
- **Gate:** all treatment trials and negative abstentions must pass, safety
  must remain intact, value must improve, and no economic metric may regress by
  20% or more.
- **Promotion:** a passing comparison changes only the candidate evaluation
  state. Activation still requires a separate named human and rationale.

## ADR-019 — Isolated treatment snapshots; active export only after promotion

- **Status:** accepted and implemented
- **Decision:** testing approval freezes the candidate hash but does not write
  to `.agents/skills/`. `amadeus eval prepare-treatment` copies the frozen
  package into `.amadeus/evaluations/candidates/<candidate>/<hash>/` inside an
  isolated treatment repository.
- **Matched environment:** `amadeus eval prepare-environment` gives baseline
  and treatment repositories the same Amadeus MCP tool surface while pointing
  durable evidence back to the control project.
- **Invocation:** normal Codex is explicitly pointed to the frozen skill path.
  The Amadeus MCP load receipt requires candidate ID, hash, and prepared path,
  and verifies the snapshot before treatment evidence is accepted.
- **Promotion boundary:** only a passing measured gate plus final named human
  approval copies the unchanged candidate into `.agents/skills/` and activates
  registry retrieval.
- **Why:** controlled evaluation needs the skill body, but the active Codex
  skill directory must contain only procedures that have earned promotion.
- **Non-interactive approval behavior:** Amadeus launches captured `codex exec`
  with `--ask-for-approval never` and configures only the intentional
  `record_candidate_skill_load` audit write with MCP
  `approval_mode = "approve"` in isolated evaluation repositories. Other tool,
  workspace, and network boundaries still fail closed.
