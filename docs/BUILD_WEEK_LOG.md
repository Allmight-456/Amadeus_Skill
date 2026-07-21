# Build-week log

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

### Deliberate limitations

- The npm package has not been published.
- Only the Codex harness adapter works.
- New candidates stop at `reviewed_preview`; promotion/evaluation is deferred.
- Enterprise sharing, identity, encryption, and sync are design work, not
  implemented claims.

## 2026-07-21 - Requirements and local acceptance hardening

### Human decisions

- Sequence the work as requirements first, usable local workflow second, and
  feature expansion third.
- Keep live acceptance manual and use the operator's ChatGPT-authenticated
  Codex shell for model-backed capture and candidate generation.
- Commit the Phase 1 hardening work to the current GitHub branch after
  verification.

### Codex-accelerated implementation

- Audited the current requirements against the implementation and added
  `docs/11_REQUIREMENTS_CHECKLIST.md`.
- Fixed Windows native Codex discovery by resolving npm-installed `codex.ps1`
  and invoking it through PowerShell while preserving API-key stripping.
- Fixed Windows package smoke execution by running npm through the platform
  command runner and invoking the installed Amadeus CLI through Node.
- Added first-run acceptance and troubleshooting guidance to `README.md`.
- Ignored generated `.codex/` project MCP config in this development checkout
  because it contains local absolute paths.
- Completed one live Codex capture after upgrading Codex to `0.144.6`; the run
  produced a narrow documentation patch and stored verifier evidence.
- Tightened candidate creation ordering so failed Codex generation cannot write
  new candidate or human review state before a valid artifact exists.

### Verification evidence

- `npm install --no-audit --no-fund`: installed the workspace dependencies.
- `npm run package:smoke`: passed after the Windows shim fix with a fresh
  tarball install and `amadeus init`.
- `npm run verify`: passed after the final code and documentation changes; all
  builds completed and the four focused core tests passed.
- Live capture session `session_c55d5315-da69-491b-86c1-fbcf7fb0a32c`
  completed with thread `019f80c5-738d-7252-8bf4-cec10464adc9` and recorded
  `npm run verify` success.

### Deliberate limitations

- Candidate preview generation still needs to be run from the operator shell
  with active ChatGPT login because this non-interactive command environment
  cannot access that login context.
- New candidates remain preview-only; promotion and matched evaluation remain
  future work.
