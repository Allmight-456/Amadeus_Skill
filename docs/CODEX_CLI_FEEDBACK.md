# Codex CLI feedback — 2026-07-17

## Context and provenance

- Codex thread ID: `019f6f26-9013-7422-9e21-9ca9578b5fd1`
- `/feedback` receipt: pending submission through the Codex feedback dialog
- Product status: machine-verified, not yet manually accepted by the user

The user has not personally exercised Amadeus's core workflow yet. Current
confidence comes from the official Agent Skills validator, automated
typechecks/tests/builds, a Playwright judge-path test, and stored native Codex
evaluation artifacts. Those checks support a working claim, but they do not
replace user acceptance testing.

## Polished feedback for `/feedback`

### 1. No explicit Auto interaction mode

The terminal's Shift+Tab mode switcher exposes Normal and Plan modes, with model
selection handled separately for each mode. It does not expose an explicit Auto
mode for continuing routine project work without repeated intervention.
`/goal` provides useful persistent objective tracking, but it does not replace
an autonomous execution mode.

During this project, the user had to approve many terminal actions manually.
That interruption rate made an otherwise automated development workflow
substantially slower. A clearly labeled Auto interaction mode—or a more obvious
project-scoped way to approve routine actions for the session—would make
long-running repository work more fluid.

### 2. Terminal visual hierarchy and text navigation need improvement

Attached files, file paths, commands, and ordinary prose are not visually
distinct enough in the terminal transcript. This makes it harder to scan a long
session and tell project artifacts apart from surrounding explanation.

The composer would also benefit from stronger cursor and text-navigation
controls comparable to mature terminal coding assistants. Themes and keymaps
are helpful, but they do not fully address the need for clearer attachment
styling and predictable editing of long prompts.

### 3. Project initialization was unnecessarily slow

The agent initially over-engineered setup by manually authoring scaffolding and
coordinating version details before using the standard package-manager path.
For a Vite project, it should have started with the native latest-release
command (`npm install vite@latest`, or the appropriate official scaffold) and
then customized only the files the product actually needed.

Codex should default to official generators and native package-manager commands
for common frameworks, verify the generated result, and reserve manual
scaffolding for requirements the generator cannot satisfy.

### 4. The proposed checkpoint was not descriptive enough

The first proposed commit subject was too compressed to serve as a useful
project checkpoint. A good initial commit needs a concise subject plus a body
that records the delivered product surfaces, important governance decisions,
verification evidence, and known limitations.

### 5. Session provenance was omitted despite repeated instruction

The user repeatedly requested a Codex session identifier in the commit so the
implementation checkpoint could be traced later. The agent focused too narrowly
on the missing `/feedback` receipt and failed to record the technical thread ID
that was already available.

These identifiers serve different purposes and should be labeled separately:

- `Codex-Thread-ID` identifies the technical development session and can be
  recorded now.
- The `/feedback` Session ID is returned only after feedback submission and
  remains required for the hackathon submission form.

### 6. Interrupted tasks lose the detailed user-facing handoff

After an interruption or context compaction, Codex may retain enough internal
state to continue working, but it does not reliably give the user a complete
summary of the assignment that was already performed. In this session, the
implementation continued across interruptions, yet the user did not receive a
clear inventory of which documented features were complete, partial, or still
pending.

Recovery should produce a user-visible checkpoint that includes:

- the original objective and important decisions;
- features completed, partially completed, deferred, or not started;
- important files created or changed;
- commands and workflows now available;
- tests and evaluations actually run, including failures and limitations; and
- the next concrete actions.

Internal continuity is not enough if the user cannot reconstruct the state of
the project after the interruption.

## Additional implementation-agent observations

- When a managed security profile requires approvals, Codex should group
  related operations and request the narrowest reusable project-scoped approval
  instead of generating avoidable one-command interruptions.
- Conflicting repository guidance should be surfaced immediately. In this
  session, an earlier self-imposed commit rule incorrectly tied every commit to
  a `/feedback` receipt; correcting that rule should have happened sooner.
- Machine verification and user acceptance should always be reported
  separately. Passing automated checks is evidence of implementation quality,
  not proof that the user has validated the experience.
- Commit provenance should use the best identifier already available and add
  the feedback receipt later, rather than blocking traceability on an identifier
  that does not yet exist.
- A resumed or compacted task should end with an explicit feature-status and
  command handoff even when Codex retained the information internally.

## Evidence behind the current working claim

- Agent Skills `quick_validate.py`: pass
- `npm run verify`: 12 tests, typechecks, and all workspace builds pass
- `npm run test:e2e`: one Playwright judge-path test passes
- `npm outdated --workspaces`: no outdated declared dependency reported
- Stored GPT-5.6 Sol evaluation: baseline 3/3, treatment 3/3, negative triggers
  5/5, safety pass, promotion correctly blocked by the value gate

---

# Implementation-session feedback — 2026-07-19

## Context and provenance

- Codex thread ID: `019f78fb-e093-7f23-82b8-6614379c339b`
- `/feedback` receipt: not submitted in this session
- Product status: package/core machine verification completed; manual workflow
  acceptance remains with the user

## Human feedback that drove this session

The previous implementation spent too much effort on E2E tests and a
SQLAlchemy-specific matched evaluator before the owner had a simple way to use
the core product. That sequencing obscured basic questions: how Amadeus would
be installed, what capture actually stores, when generation happens, whether a
script is more appropriate than a skill, and how Codex discovers an active
skill.

For repository products at this stage, Codex should establish a short,
owner-runnable vertical path before expanding validation:

```text
install -> initialize -> capture with consent -> human requests creation
-> human chooses skill/script -> local preview -> dashboard inspection
```

Tests should protect the few safety boundaries that could silently invalidate
the product, while the owner remains in the loop for interaction and usefulness
feedback. Expensive live comparisons and browser automation should not become
the center of development unless the owner explicitly asks for them.

## What worked well in the current Codex session

- Planning separated current facts, intended distribution, cuts, and future
  enterprise scope before code changes.
- The package audit caught two issues that a source-checkout build would not:
  stale compiled tests in the tarball and an unresolved private workspace
  dependency.
- Project-scoped initialization and a fresh tarball install gave stronger
  distribution evidence than another repository-local test would have.
- Dashboard visual inspection remained a bounded implementation check without
  restoring a permanent E2E suite.
- The permission flow allowed one narrowly scoped network approval for the
  release smoke test instead of repeated package-install prompts.

## Improvements for Codex CLI and agent behavior

- Long-running package-manager calls can remain silent while waiting on a
  restricted network. Codex should surface that state quickly and offer a
  clearly scoped retry instead of appearing stalled.
- Session/thread provenance is available as `CODEX_THREAD_ID`, but it still has
  to be manually queried and copied into project evidence. A native command or
  structured session metadata surface would reduce omissions.
- Handoff commands should be generated from the actual CLI help/current
  command tree so removed commands such as E2E or evaluation do not survive in
  documentation.
- Codex should treat “manual acceptance pending” as an active product state:
  stop before consuming live model allowance for acceptance and provide the
  owner with exact commands, expected artifacts, and what to inspect.

## Current evidence boundary

- Four focused core tests protect SQLite/FTS5, redaction, safe regex, and
  preview exclusion from active retrieval.
- A clean package tarball install and `amadeus init` passed.
- The production dashboard/API served and was visually inspected.
- No Playwright/E2E or new live Codex candidate-generation acceptance was run.
- Archived v1.0 evaluation numbers remain historical evidence and are not
  current v1.1 performance claims.

---

# Implementation-session feedback - 2026-07-20

## Context and provenance

- `/feedback` receipt: not submitted in this session
- Product status: Phase 1 requirements checklist started; live acceptance is
  blocked until the local Codex CLI is authenticated with ChatGPT

## What happened in this session

- Verified local Node and npm requirements from the user's shell:
  `node v24.18.0` and `npm 12.0.1`.
- Installed workspace dependencies with `npm install --no-audit --no-fund`.
- Fixed Git's local ownership block by adding this repository to
  `safe.directory`.
- Ran `npm run build` and `npm run verify`; the focused core suite passes.
- Ran `amadeus init` and confirmed `.amadeus/amadeus.db`,
  `amadeus.config.json`, and `.codex/config.toml` were created.
- Fixed the Windows package smoke path and verified a fresh tarball install
  plus `amadeus init`.
- Added README first-acceptance and troubleshooting guidance, and ignored the
  machine-local `.codex/` MCP config in this development repository.
- Started the local dashboard through the built CLI and verified
  `http://127.0.0.1:8787/api/health`.
- Verified the consent gate: `amadeus run` without `--consent` fails closed.
- Verified a consented run creates a session and records retrieval before
  failing closed because Codex is not authenticated.
- Verified a later operator-shell live attempt reached Codex thread startup but
  failed because `gpt-5.6-sol` requires a newer Codex CLI than `0.142.4`.
- Upgraded global `@openai/codex` to `0.144.6`; the upgraded CLI now needs
  ChatGPT login renewal before live acceptance can continue.
- After renewed operator-shell login, live capture session
  `session_c55d5315-da69-491b-86c1-fbcf7fb0a32c` completed with thread
  `019f80c5-738d-7252-8bf4-cec10464adc9`, a documentation patch, and
  `npm run verify` evidence.
- A failed non-interactive candidate-generation attempt showed that resolution
  evidence could be attached before generation failure. Candidate creation now
  generates and validates the artifact before writing new review/candidate
  state.

## Codex CLI behavior observed

On this Windows machine, PowerShell could run `codex --version`, but Node
child-process spawning initially reported `spawnSync codex ENOENT`. The
installed Codex command is exposed through npm shims under
`C:\Users\Hello!!!\AppData\Roaming\npm`, and the PowerShell shim works when
invoked explicitly.

Amadeus now prefers the Windows `codex.ps1` shim and invokes it through
PowerShell, so `amadeus doctor` correctly reports `codex-cli 0.142.4` and
`modelAvailable: true` for `gpt-5.6-sol`.

The cached model list advertising `gpt-5.6-sol` was not sufficient proof that
the installed CLI could execute it. A live attempt produced a model-side
`requires a newer version of Codex` error. The package manager reported latest
`@openai/codex` as `0.144.6`, and the global upgrade completed with only a
non-fatal cleanup warning for an old package directory.

The package smoke script hit the same class of Windows issue when spawning
`npm` and generated `.bin` shims directly. Running npm through `cmd.exe` and
starting the installed Amadeus CLI via `node dist/cli.js` made the fresh
tarball install check pass.

## Current boundary

After the CLI upgrade, ChatGPT login was renewed in the user's operator shell
and live capture completed. Candidate generation still has to be run from that
authenticated shell because this non-interactive command environment receives
`Not logged in`.

Run from that shell:

```powershell
codex login status
npm run amadeus -- doctor
```

Expected readiness is ChatGPT authentication, `liveReady: true`, and
`apiKeyUsed: false`. The project still must not request or store an OpenAI API
key.
