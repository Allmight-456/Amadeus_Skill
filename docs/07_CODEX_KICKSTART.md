# 7. Native Codex CLI operation

## Goal

Use Amadeus as a lightweight project dependency around the installed Codex CLI
and existing ChatGPT login. Do not introduce an OpenAI API key.

## Initialize once per project

Published package path:

```bash
npm install --save-dev @amadeus/cli
npx amadeus init
```

Source-checkout path:

```bash
npm install
npm run build
npm run amadeus -- init
```

Initialization is idempotent. It creates project-local SQLite/config state,
ignores `.amadeus/`, and writes a managed Amadeus stdio MCP entry to
`.codex/config.toml`. Restart Codex after the first initialization.

Verify:

```bash
codex login status
codex mcp list
npx amadeus doctor
```

Live work is ready only when Codex is installed, authenticated through ChatGPT,
and advertises `gpt-5.6-sol`. Amadeus never falls back to an API key.

When working from this source checkout, replace `npx amadeus` below with
`npm run amadeus --`.

## Capture one opted-in run

```bash
npx amadeus run \
  --repo . \
  --task "Describe the repository task and verifier" \
  --consent
```

Without `--consent`, Amadeus refuses to launch Codex. With consent it invokes
the native CLI using the equivalent of:

```bash
codex exec \
  -m gpt-5.6-sol \
  --json \
  --ephemeral \
  --sandbox workspace-write \
  --ask-for-approval never \
  -C /absolute/path/to/repository \
  "Describe the repository task and verifier"
```

The child environment excludes `OPENAI_API_KEY` and `CODEX_API_KEY`. Amadeus
stores redacted observable events and omits reasoning. Capture ends with that
run; it is not a global terminal recorder. Save the returned `sessionId`.
Because the child is non-interactive, it never opens an approval prompt; the
workspace sandbox still enforces file and network boundaries, and denied work
fails closed.

## Human-invoked candidate creation

Wait for the run to complete:

```bash
npx amadeus skill create --from-session SESSION_ID
```

Or create from a reviewed project file:

```bash
npx amadeus skill create --from-file path/inside/project.md
```

The command recommends a skill, script, or skill-with-script, but the human
chooses the artifact. It then requires reviewer name, rationale, and explicit
confirmation that the source result is valid. Only after that confirmation does
local Codex generate a schema-constrained candidate.

The output is saved under `skills/candidates/` or `scripts/candidates/` with a
review record and registry entry. Its status is `reviewed_preview`; it is not
active and is not eligible for retrieval.

Non-interactive automation still has to carry the human decision:

```bash
npx amadeus skill create \
  --from-session SESSION_ID \
  --kind skill \
  --reviewer "Human name" \
  --reason "The verified resolution is reusable." \
  --confirm
```

## Dashboard

```bash
npx amadeus dashboard
```

Open `http://127.0.0.1:8787`. One process serves both the dashboard and API.
Calling the command again reports the existing process rather than starting a
duplicate.

## MCP

Codex launches the configured `amadeus-mcp` server on demand over stdio. There
is no MCP daemon or port to manage.

Current tools:

- `search_procedures`
- `explain_retrieval`
- `mark_resolution`
- `record_feedback`
- `get_skill`
- `report_outcome`

MCP can search/load only active skills. Candidate creation stays on the explicit
human CLI/dashboard path.

## Controlled candidate testing

Candidate packages remain canonical under `skills/candidates/`. Before normal
Codex can test one, run deterministic pre-use validation and record a separate
named human approval:

```bash
npx amadeus skill validate --candidate CANDIDATE_ID
npx amadeus skill approve-testing \
  --candidate CANDIDATE_ID \
  --reviewer "Human name" \
  --reason "Why this frozen version is safe for controlled testing." \
  --confirm
```

Approval freezes the unchanged package but does not install it into
`.agents/skills/`. First configure the same control-plane MCP in both isolated
repositories:

```bash
npx amadeus eval prepare-environment --repo /path/to/baseline
npx amadeus eval prepare-environment --repo /path/to/treatment
```

Then prepare a snapshot inside only the treatment repository:

```bash
npx amadeus eval prepare-treatment \
  --candidate CANDIDATE_ID \
  --repo /path/to/isolated-treatment-repository
```

The command returns a frozen path under `.amadeus/evaluations/candidates/`.
Invocation happens inside normal Codex by explicitly naming that path:

```text
Use $skill-name at /returned/frozen/skill/path for this task.
```

The candidate remains absent from active Amadeus retrieval. MCP
`record_candidate_skill_load` records candidate ID, frozen content hash,
prepared path, task, harness, and optional Codex thread ID as treatment
evidence. The prepared snapshot is verified before the receipt is accepted.

Baseline, treatment, and negative trials use the same generic evidence
contract. They may be recorded by the connected harness through
`record_candidate_trial` or by the operator through `amadeus eval record`.
`amadeus eval finalize --candidate CANDIDATE_ID` rejects unmatched case IDs,
treatment without load proof, missing negatives, unsafe changes, unreliable
outcomes, insufficient value, and economic regressions of 20% or more.

A passing evaluation still does not activate the skill. Final activation
requires:

```bash
npx amadeus skill promote \
  --candidate CANDIDATE_ID \
  --reviewer "Human name" \
  --reason "Why the stored matched evidence justifies activation." \
  --confirm
```

Only this final promotion step installs the unchanged package into
`.agents/skills/<name>`.

## Verification boundary

```bash
npm run verify          # build plus four focused core tests
npm run package:smoke   # release-only fresh tarball install check
```

There is no current Playwright/E2E command or default live evaluator. Manual
acceptance is `init` → `doctor` → `run` → `skill create` → dashboard inspection.

Python and `uv` are not needed for this workflow. They are relevant only if a
person intentionally reruns the archived SQLAlchemy fixture.

## `/feedback` and commits

Add a dated note to `docs/CODEX_CLI_FEEDBACK.md` after each implementation
session. The hackathon still needs only one submitted `/feedback` receipt from
the majority-work session. That receipt is different from a technical Codex
thread ID. Git commits continue to require explicit user authorization.
