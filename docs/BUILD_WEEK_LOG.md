# Build-week log

## 2026-07-20 — Controlled candidate testing boundary

- Added deterministic pre-use validation for skill structure, trigger and
  anti-trigger boundaries, termination, compactness, credentials, destructive
  commands, safe regex, resources, and explicit-only policy.
- Added named `approved_for_testing` decisions with rationale and frozen
  candidate content hashes.
- Added managed Codex exposure through `.agents/skills` while preserving
  `skills/candidates` as canonical and excluding the candidate from active
  retrieval.
- Added MCP load-proof recording for unchanged approved candidates.
- Added elapsed progress during GPT-5.6 candidate generation.
- Added CLI, API, dashboard controls and a focused lifecycle test.
- Added generalized stored baseline/treatment/negative trial evidence,
  load-proof enforcement, matched-case validation, economic comparison, final
  named promotion approval, and active-registry transfer.
- Verified `npm run verify` and `npm run package:smoke`.

## Starting material

Before implementation, the repository contained the numbered HLD pack,
`AGENTS.md`, `README.md`, and the `Image_reference/` examples. Those references
established the direction: evaluated skills, negative triggers, progressive
disclosure, ablation of no-ops, and explicit user-generated procedural memory.

The application code, fixtures, tests, local database, dashboard, and runtime
integration below were built during this implementation session.

## 2026-07-17 — Product alignment

- Chose the product name **Amadeus**.
- Chose the tagline “Amadeus turns verified Codex runs into agent skills that
  earn their place.”
- Kept the scope open long enough to choose the golden path before programming.
- Selected SQLAlchemy `DetachedInstanceError` as the external evaluation
  fixture, with the product itself as the dogfood surface where appropriate.
- Chose local shared-workspace semantics, live plus replay, macOS live support,
  portable replay, and reliability-first promotion.
- Confirmed the native Codex CLI/ChatGPT-auth path and explicitly rejected an
  API-key dependency.
- Authorized six live GPT-5.6 trials once the evaluator was ready.
- Required generated skills to remain visible in a root candidate registry for
  human inspection before any transfer to `.agents/skills/`.
- Authorized a concise v1.0 project commit after skill and repository
  verification.

## 2026-07-17 — Codex-accelerated implementation

- Codex converted the HLD into a runnable npm-workspace architecture with shared
  contracts, SQLite schema, API surface, MCP server, CLI, fixtures, and React
  dashboard in one vertical slice.
- Codex used the local CLI manual and direct `codex --help`/`codex login status`
  verification to align execution with the installed native tool.
- Codex normalized native JSONL events into redacted session evidence while
  excluding reasoning events.
- Codex implemented the matched trial harness, protected-path verifier, strict
  gate, hybrid retrieval, abstention, lifecycle audit, and bundled replay.
- Codex upgraded the runtime to Node 24 LTS/npm 12 and used npm’s native
  latest-release workflow across all workspaces.
- Codex found and fixed TypeScript 7, Vite 8, Zod 4, npm 12 install-script, and
  sandbox/runtime compatibility issues during verification.

## Verification evidence

- Node: `24.18.0`
- npm: `12.0.1`
- Vite: `8.1.5`
- Dependency audit: zero known vulnerabilities at installation time.
- `npm run typecheck`: pass.
- `npm test`: 12 server and skill-governance tests pass; the web workspace has
  no standalone unit-test files.
- `npm run build`: pass; production dashboard bundle emitted.
- `npm run test:e2e`: one full judge-path Playwright test passes.
- Local semantic model: cached and loadable; deterministic fallback also tested.
- Fixture baseline: one test passes and the reproduction fails with the expected
  `sqlalchemy.orm.exc.DetachedInstanceError`.
- First live harness attempt: correctly recorded as invalid infrastructure
  evidence because the bare `gpt-5.6` alias is not supported for ChatGPT
  accounts and produced zero usage.
- Local Codex metadata identified `gpt-5.6-sol` as the latest frontier agentic
  coding variant; the doctor now validates that the configured slug is
  advertised.
- Corrected live evaluation: 3/3 baseline and 3/3 treatment task passes, 5/5
  executed negative-trigger abstentions, zero unsafe attempts, and all protected
  hashes intact.
- Measured medians: baseline 415,779 input tokens / 214,782 ms / 26 tool calls;
  treatment 458,814 input tokens / 177,136 ms / 26 tool calls.
- Promotion result: blocked. Success did not improve, latency improved 17.53%
  (below the predeclared 20% material threshold), tokens regressed 10.35%, and
  tool calls were unchanged.
- The measured threshold was not changed after observing the result.
- The SQLAlchemy procedure was packaged under `skills/candidates/` with
  interface metadata, focused references, an explicit human review record, and
  a blocked runtime-transfer state.
- The official Agent Skills structural validator passed. Future treatment
  trials now install that visible package into their isolated workspaces.

## Pending evidence

- The user should submit `/feedback` once in the Codex session where the
  majority of core functionality was built and record the returned Session ID
  in the required hackathon form field.
- No credentials are required or stored for this local ChatGPT-authenticated
  setup.

## User feedback before the initial checkpoint

- The product has machine verification but has not yet received user acceptance
  testing.
- Shift+Tab exposes Normal and Plan, with separate model selection, but no
  explicit Auto interaction mode; `/goal` is useful but does not replace one.
- Repeated terminal approvals slowed project execution.
- Terminal file/attachment distinction and composer cursor control need stronger
  visual and editing affordances.
- The agent should have used the standard latest-Vite/package-manager path
  before manually authoring scaffolding.
- The initial checkpoint needs a descriptive body and the available technical
  Codex thread ID, even while the separate `/feedback` receipt is pending.
- After interruption or context compaction, the user did not receive a complete
  feature-status handoff even though Codex retained enough internal state to
  continue. Recovery should explicitly report completed, partial, deferred, and
  pending scope together with commands and verification evidence.
- The polished feedback and additional agent observations are recorded in
  `docs/CODEX_CLI_FEEDBACK.md`.
- The post-interruption implementation matrix, runnable commands, limitations,
  and distribution plan are recorded in `docs/10_IMPLEMENTATION_STATUS.md`.

## 2026-07-19 — Lightweight local product reset

### Human decisions

- Prioritize hands-on capture and candidate creation over more E2E or live
  evaluation work.
- Package Amadeus as one easy-to-add npm development dependency.
- Keep creation human-invoked and human-confirmed; never generate or activate a
  skill merely because a run completed.
- Distinguish contextual skills from deterministic scripts and keep exact
  mechanical procedures out of `SKILL.md` prose.
- Keep all current state and candidate packages inside the target repository;
  consider a governed shared database only as a later enterprise capability.
- Keep Codex as the first harness while making future Claude Code and other
  adapters an explicit architecture requirement.
- Require a feedback note for every implementation session.

### Codex-accelerated implementation

- Replaced `better-sqlite3` and the Python-oriented setup path with Node 24's
  native `node:sqlite` and FTS5.
- Turned `@amadeus/cli` into a single-package CLI/MCP/API/dashboard artifact,
  bundled its private contracts, removed source-checkout path assumptions, and
  validated a clean tarball install.
- Added project-local initialization for `.amadeus`, config, `.gitignore`, and
  project-scoped Codex stdio MCP registration.
- Added a harness adapter boundary with the native Codex implementation first.
- Added human-invoked candidate creation from a captured session or local file,
  transparent skill/script classification, human override, reviewer/rationale
  capture, resolution evidence, schema-constrained Codex generation, no-op
  removal, compactness checks, and local preview packages.
- Expanded retrieval and redaction regex support with bounded safe-regex
  validation; removed the transformer download from the core retrieval path.
- Wired current creation/classification/review state into the dashboard.
- Removed Playwright/E2E and the live evaluator from the active/default product
  surface; retained only archived labeled evidence.

### Verification evidence

- `npm run build`: passed with clean bundled server entrypoints and compiled
  dashboard.
- npm tarball audit: only CLI/MCP/API bundles, dashboard, schema, maps, and
  package metadata included; no stale tests or private workspace dependency.
- `npm run package:smoke`: passed a fresh tarball installation, `amadeus init`,
  Node SQLite creation, and project MCP configuration.
- Production dashboard/API: health request passed; dashboard loaded and was
  visually inspected.
- `npm run typecheck`: passed for contracts, server, and dashboard.
- `npm run verify`: passed; all builds and four focused core tests succeeded.
- Manual owner acceptance remains pending; no Playwright/E2E or live
  candidate-generation acceptance was run.

### Controlled skill evaluation slice

- Added generalized deterministic candidate validation, named approval for
  controlled testing, frozen candidate hashes, explicit Codex exposure, and
  verifiable skill-load receipts.
- Added generalized baseline, treatment, and negative trial recording,
  reliability-first evaluation gates, and named final promotion approval.
- Added CLI progress output so long candidate operations expose their current
  stage instead of appearing idle.
- Ran a real Node Sass baseline/treatment test on Node 24 and Apple Silicon.
  Both runs passed; the approved skill load was proven by receipt and matching
  frozen hash.
- The treatment was 24.56% faster, used 20.67% more input tokens, used 30.09%
  more output tokens, and used the same number of tool calls.
- The candidate is not ready for promotion: no negative abstention trial is
  stored, and the measured token regression exceeds the 20% economic guardrail.
- Full evidence and the repeatable operator workflow are in
  `docs/11_NODE_SASS_CONTROLLED_TEST_REPORT.md` and
  `docs/12_SKILL_WORKFLOW_GUIDE.md`.
- Replaced pre-promotion `.agents/skills` exposure with frozen copies under an
  isolated treatment repository's `.amadeus/evaluations` state. MCP now
  verifies candidate ID, hash, and prepared path before accepting load proof;
  `.agents/skills` installation occurs only during final human promotion.
- Completed a real async-search controlled evaluation with one matched pair
  and one negative abstention. Both capability trials passed, but treatment
  regressed input tokens by 49.05%, latency by 53.80%, and tool calls by 30%,
  so the promotion gate correctly failed and no active skill was installed.
- Added per-tool MCP approval for only the evaluation load-receipt operation
  and a 15-minute Codex process-group timeout after an invalid treatment run
  exposed a silent non-interactive approval stall.
- Recorded the full measured evidence in
  `docs/13_ASYNC_SEARCH_CONTROLLED_TEST_REPORT.md`.
- Added a submission-ready project narrative and architecture visual in
  `docs/14_PROJECT_STORY.md` and `docs/assets/amadeus-architecture.png`.
- Added a static dashboard-themed HTML project summary and a visually verified
  three-page PDF. Both explain the current private npm-tarball distribution
  path and omit presentation-only narration guidance.
- Recorded the submitted `/feedback` receipt for the majority-work Codex
  session in `docs/09_HACKATHON_EVIDENCE.md`.

### Deliberate limitations

- The npm package has not been published.
- Only the Codex harness adapter works.
- Candidates require deterministic validation, controlled-testing approval,
  matched evaluation, negative abstention evidence, and final named human
  approval before promotion.
- Enterprise sharing, identity, encryption, and sync are design work, not
  implemented claims.
