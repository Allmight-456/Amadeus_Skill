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
  -C /absolute/path/to/repository \
  "Describe the repository task and verifier"
```

The child environment excludes `OPENAI_API_KEY` and `CODEX_API_KEY`. Amadeus
stores redacted observable events and omits reasoning. Capture ends with that
run; it is not a global terminal recorder. Save the returned `sessionId`.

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

## Verification boundary

```bash
npm run verify          # build plus four focused core tests
npm run package:smoke   # release-only fresh tarball install check
```

There is no current Playwright/E2E command or default live evaluator. A passing
`npm run verify` is machine verification, not user acceptance. For local user
acceptance, run `init` → `doctor` → `run` → `skill create` → dashboard
inspection in order, and continue past `doctor` only when it reports
`liveReady: true` and `apiKeyUsed: false`.

Python and `uv` are not needed for this workflow. They are relevant only if a
person intentionally reruns the archived SQLAlchemy fixture.

## `/feedback` and commits

Add a dated note to `docs/CODEX_CLI_FEEDBACK.md` after each implementation
session. The hackathon still needs only one submitted `/feedback` receipt from
the majority-work session. That receipt is different from a technical Codex
thread ID. Git commits continue to require explicit user authorization.
