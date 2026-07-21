# 10. Implementation status and operator handoff

## Snapshot

- Product version: `1.1.0`
- Initial v1.0 checkpoint: `0636ec5a65f0f7a8a401c609bb6e39343dcbfc8a`
- Majority-work Codex thread: `019f6f26-9013-7422-9e21-9ca9578b5fd1`
- Readiness: **machine-verified, awaiting manual user acceptance**
- Distribution: **single npm tarball validated; registry publication pending**
- Live harness: **Codex only; adapter boundary ready for future harnesses**
- Core database: **Node `node:sqlite` with SQLite FTS5; no Python dependency**

This page is the current implementation truth. Earlier numbered architecture
documents remain useful product direction, but some of their evaluation-heavy
scope is intentionally deferred.

## What is implemented

| Area | Status | Current behavior | Boundary |
|---|---|---|---|
| npm distribution | Implemented, unpublished | `@amadeus/cli` packages the CLI, MCP, API, dashboard, and schema. A fresh tarball install plus `amadeus init` passes. | Registry release automation, license/changelog, and wider platform validation remain. |
| Project-local runtime | Implemented | `.amadeus/amadeus.db`, `amadeus.config.json`, local previews, reviews, registry, and project `.codex/config.toml`. | No cloud sync or remote identity. |
| Native SQLite | Implemented | Node 24 `node:sqlite`, migrations, WAL, FTS5, audit/provenance data. | The archived Python fixture has its own dependencies but is not part of Amadeus. |
| Opt-in capture | Implemented | `amadeus run` refuses without `--consent`, starts one managed Codex child, captures observable JSONL events, redacts before persistence, and records completion/thread/usage. | Existing external Codex threads cannot be imported yet. |
| Human candidate invocation | Implemented | CLI and dashboard accept a captured session or project file, recommend artifact type, collect reviewer/rationale/confirmation, and then invoke local Codex. | No background detection or automatic generation. |
| Skill/script distinction | Implemented | Stable mechanical sources recommend `script`; contextual judgment recommends `skill`; mixed sources recommend `skill_with_script`; the human can override. | Heuristic quality needs user feedback; it is intentionally simple and inspectable. |
| Candidate authoring rules | Implemented | Strict schema, examples/resources, safe regex validation, duplicate/no-op removal, 500-line rejection, 120-line warning, and anti-trigger warning. | No interactive editor or automated ablation evaluation. |
| Preview governance | Implemented | Writes candidates locally, records the named human and exact rationale, marks `reviewed_preview`, and blocks automatic retrieval/runtime transfer. | Promotion is intentionally unavailable until matched evaluation is redesigned and user-approved. |
| Retrieval | Implemented for active skills | Hard compatibility/anti-regex filters, FTS5, deterministic hash similarity, safe regex, stored signals, threshold, margin, explanation, and abstention. | Only previously active skills can be returned; preview candidates cannot. |
| Managed-run activation | Implemented | Before a captured run, Amadeus searches active skills. If one clears threshold and margin, only its body is appended to the managed Codex prompt. | No skill composition or implicit preview activation. |
| MCP stdio | Implemented | `init` writes a project-scoped Codex MCP entry. Codex starts it on demand. Six tools cover search, explanation, resolution, feedback, active-skill loading, and outcomes. | The MCP does not create/approve candidates; those remain explicit human CLI/dashboard actions. |
| Dashboard | Implemented for current flow | Displays local state and archived evidence; creates candidates from sessions/files; shows classification, regex, lint, examples, package and human review boundary. | It retains archived v1.0 evidence for context; it is not a live evaluation runner. |
| Harness boundary | Partial | `HarnessAdapter` and the native Codex adapter isolate doctor/run/event behavior. | Claude Code and other adapters are not implemented. |
| Lifecycle | Partial by design | Current candidates end at `reviewed_preview`. Historical active records still have audited rollback/deprecate/retire transitions. | No current promotion command, scheduled regression, or real prior-version rollback. |
| Enterprise sharing | Future | Direction is documented: local runner plus tenant-isolated approved-skill/outcome sync. | Auth, encryption, retention, conflicts, signing, and organization policy are not designed or built. |

## The private root package, in clearer terms

This Git repository contains multiple development workspaces: server, web UI,
and shared source contracts. Its top-level `package.json` is marked `private`
so nobody accidentally publishes the entire source repository as the product.
That flag says “this folder is for building Amadeus,” not “Amadeus cannot be
installed.”

The installable product is the nested `@amadeus/cli` package. Its build bundles
the internal contracts and includes the compiled dashboard/schema, so an
installed copy no longer reaches back into this source checkout. This removes
the old “assumes source-repository paths” gap for the supported CLI, MCP, and
dashboard. The package is validated but not yet uploaded to npm.

## Current workflow

### From a future npm release

```bash
npm install --save-dev @amadeus/cli
npx amadeus init
```

### From this checkout

```bash
npm install
npm run build
npm run amadeus -- init
```

After `init`, restart Codex and run:

```bash
codex mcp list
npx amadeus doctor
```

When using the source checkout, substitute `npm run amadeus --` for
`npx amadeus`.

### Capture and create

```bash
npx amadeus run \
  --repo . \
  --task "Fix the issue and run the verifier" \
  --consent
```

Copy the returned `sessionId`, wait for the run to finish, then:

```bash
npx amadeus skill create --from-session SESSION_ID
```

Or use a project file as reviewed source material:

```bash
npx amadeus skill create --from-file docs/example.md
```

The interactive flow shows the recommendation, asks for the human's artifact
choice, reviewer name, rationale, and source-validity confirmation, then
generates and saves a preview. Non-interactive execution still requires the
human fields:

```bash
npx amadeus skill create \
  --from-session SESSION_ID \
  --kind skill_with_script \
  --reviewer "Human name" \
  --reason "Verified recurring diagnosis with one deterministic repair step." \
  --confirm
```

Inspect it:

```bash
npx amadeus dashboard
```

Open `http://127.0.0.1:8787`. A second dashboard command reports that the
process is already running instead of binding another server.

## Opt-in capture, literally

1. The CLI checks for `--consent`. Without it, the command throws and no Codex
   child starts.
2. It creates one local session record for that task and repository.
3. It checks active retrieval and either selects one eligible skill or abstains.
4. It launches `codex exec -m gpt-5.6-sol --json` in the chosen repository.
5. It deletes `OPENAI_API_KEY` and `CODEX_API_KEY` from the child environment.
6. It parses observable Codex events, skips model reasoning, redacts likely
   secrets, and stores the safe event summary.
7. Completion, failure, native thread ID, and usage are attached to that
   session. Capture ends with the child process.

There is no always-on terminal recorder and no automatic capture of ordinary
Codex sessions.

## Resolution evidence, simplified

Resolution evidence answers one question: “What human-verified fact says this
source is worth learning from?”

In the current `skill create` flow, the human provides:

- their name;
- a rationale; and
- explicit confirmation that the session outcome or source file is valid.

Amadeus records those values as the resolution event and human review. Only
then does it invoke Codex to generate a candidate. A zero exit code by itself
does not count. The older MCP `mark_resolution` tool remains available for a
harness to attach verifier output, but it does not generate or activate a skill.

## Retrieval, literally

Retrieval currently happens in two places:

1. automatically before an Amadeus-managed `run`; and
2. when a connected harness calls MCP `search_procedures`.

The query includes task/error/environment metadata. Amadeus first removes
incompatible candidates using harness, language, framework, repository,
version, and anti-trigger rules. It scores remaining active skills with FTS5,
deterministic hashed similarity, safe regex matches, and stored outcomes. The
best result must clear the configured threshold and margin. Otherwise the
answer is “abstain.” A selected body is loaded only after selection.

`reviewed_preview` candidates are not in the active search table. Creating a
candidate cannot make a later run use it.

## MCP stdio, literally

`amadeus init` adds a managed block to the project's `.codex/config.toml` with:

- the current Node executable;
- the installed package's `dist/mcp.js`;
- `--project <this repository>`; and
- this repository as the working directory.

After Codex restarts, Codex starts Amadeus MCP when it needs that server and
talks to it over stdin/stdout. No TCP port and no long-running MCP service are
required. `amadeus dashboard` is a separate optional HTTP process for humans.

## Current lifecycle

```text
opted-in session or project file
             |
             v
human validates source and requests creation
             |
             v
artifact recommendation -> human choice/override
             |
             v
Codex schema-constrained generation
             |
             v
lint + safe-regex + compactness checks
             |
             v
local reviewed_preview
             |
             +--> human inspection
             |
             +--> no automatic activation or retrieval
```

The v1.0 code and evidence modeled candidate → evaluating → active → rollback /
deprecate / retire. In 1.1, the active promotion part is deliberately cut from
the command surface. Historical active/evaluation evidence remains visible,
but a newly created preview stops at human inspection.

## What was cut or deferred

| Removed from the active path | Reason | Effect now | Return condition |
|---|---|---|---|
| Playwright/E2E suite | High maintenance and weak fit for early hands-on product iteration | Dashboard acceptance is manual; build still verifies compilation | Restore after the user accepts stable UI workflows |
| Default live matched evaluator | Expensive in tokens/time and hard-coded to one fixture | New candidates cannot promote; archived evidence remains read-only | Restore as configurable, explicitly invoked eval packs |
| Transformer embedding download/cache | Heavy install and another runtime asset | Retrieval is deterministic/offline using FTS5, hashes, and regex | Add behind the interface only if measured retrieval quality needs it |
| Automatic candidate detection | Conflicts with human-invoked creation | Nothing is generated from a run until the human asks | Reconsider only with an explicit opt-in queue |
| Automatic activation/export | Violates human approval and measurement boundary | Previews stay local and inactive | Add only with human approval plus a trustworthy measured gate |
| Python runtime setup | Unnecessary for TypeScript SQLite support | Core install needs only Node/Git/Codex | Keep Python only for user-selected Python task verifiers |
| Cloud database/team sync | Premature identity/security surface | State stays inside one repository | Design tenancy, encryption, retention, signing, and conflict policy first |

These cuts make the npm package smaller and the normal workflow easier to
understand. The main trade-off is intentional: the current release can create
and review local candidates, but it cannot truthfully claim automatic skill
promotion or cross-team learning yet.

## Verification and user acceptance

### 2026-07-20 requirements checkpoint

The first Phase 1 requirements pass is recorded in
`docs/11_REQUIREMENTS_CHECKLIST.md`.

Verified in this checkout:

- Node `v24.18.0`, npm `12.0.1`, Git, dependency install, build, and focused
  verification are working.
- `amadeus init` creates `.amadeus/amadeus.db`, `amadeus.config.json`, and the
  project `.codex/config.toml` MCP entry.
- Windows Codex detection was fixed for npm-installed Codex shims; `doctor`
  now sees `codex-cli 0.142.4` and the advertised `gpt-5.6-sol` model.
- A real live attempt started Codex thread
  `019f80c0-99df-7f20-a660-7d7965b959a3` but `gpt-5.6-sol` rejected the
  installed `codex-cli 0.142.4` as too old. Global `@openai/codex` was upgraded
  to `0.144.6`.
- After renewed operator-shell login, live session
  `session_c55d5315-da69-491b-86c1-fbcf7fb0a32c` completed with Codex thread
  `019f80c5-738d-7252-8bf4-cec10464adc9`, captured a documentation change, and
  recorded `npm run verify` success.
- Candidate creation ordering was tightened so failed Codex generation cannot
  write new human review or candidate state before a valid artifact exists.
- `npm run package:smoke` passes on Windows after fixing npm/bin-shim execution
  in the smoke script.
- README now includes a first local acceptance sequence and troubleshooting for
  Codex authentication, Windows shim detection, consent failures, failed-closed
  live runs, and preview exclusion.
- `.codex/` is ignored in this development repository because the generated MCP
  config contains local absolute paths.
- The local dashboard/API health endpoint responded at
  `http://127.0.0.1:8787/api/health`.
- Capture without `--consent` fails closed.
- Capture with consent creates a session, runs retrieval, and fails closed while
  Codex is unauthenticated.

Blocked on user action:

- Candidate generation still must be accepted from the authenticated
  operator-shell context. This non-interactive development environment cannot
  access the ChatGPT login and receives `Not logged in` from Codex.

Default machine verification:

```bash
npm run verify
```

This builds all current artifacts and runs four core tests:

1. Node SQLite/FTS5 works.
2. secrets and API-key child variables are stripped;
3. safe regex matching works and unsafe patterns fail closed; and
4. preview candidates never appear in active retrieval.

Release-only package verification:

```bash
npm run package:smoke
```

That builds, packs, installs into a fresh temporary npm project, initializes
Amadeus, and checks the generated MCP configuration.

No browser E2E or live Codex candidate-generation acceptance was run in this
handoff. The project owner should perform this sequence:

1. `init` and inspect `.amadeus/`, `amadeus.config.json`, and
   `.codex/config.toml`;
2. `doctor` and confirm ChatGPT auth/no API key;
3. `run --consent` on a small real task;
4. `skill create --from-session ...`, read the recommendation, and decide
   whether to override it;
5. inspect the saved `SKILL.md` or script, review record, registry entry, regex,
   examples, warnings, and removed no-ops in the dashboard; and
6. confirm a later `run` does not retrieve that preview.

Record each problem found as user acceptance evidence, not as a failed automated
test.

## Next work

1. Complete manual acceptance of capture and preview creation.
2. Refine the skill/script heuristic and authoring prompt using that feedback.
3. Publish `@amadeus/cli` with release metadata and macOS/Linux validation.
4. Add a Claude Code adapter using the existing harness contract.
5. Design a configurable, explicitly invoked matched evaluation pack before
   restoring promotion.
6. Specify the enterprise shared-store security and synchronization contract
   before building cloud state.
