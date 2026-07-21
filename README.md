# Amadeus

> Amadeus turns verified Codex runs into agent skills that earn their place.

Amadeus is a local-first companion for coding harnesses. It captures only a
run that a human explicitly opts into, helps the human turn a successful run or
project file into a compact skill or deterministic script, and saves the result
as a local preview for review. Preview candidates are never activated or
retrieved automatically.

The current adapter uses the installed Codex CLI with its existing ChatGPT
login. Amadeus never needs an OpenAI API key.

## Current product shape

Amadeus 1.1 is prepared as one publishable npm package, `@amadeus/cli`. The
package contains:

- the `amadeus` CLI;
- a project-scoped stdio MCP server;
- the Fastify API and compiled React dashboard; and
- the candidate JSON schema.

The repository root remains private because it is the development monorepo, not
the package users install. The npm package itself is public-ready, but it has
not been published to a registry yet. A clean tarball install has been smoke
tested.

Each initialized project owns its data:

```text
your-project/
├── .amadeus/amadeus.db       # ignored local SQLite/FTS5 state
├── .codex/config.toml        # project-scoped Amadeus MCP entry
├── amadeus.config.json       # retrieval and custom redaction settings
├── skills/candidates/        # generated skill previews
├── scripts/candidates/       # generated script previews
├── skills/reviews/           # exact human reviewer and rationale
└── skills/registry.yaml      # preview/activation boundary
```

Amadeus uses Node's built-in `node:sqlite` driver. Python, `uv`, SQLAlchemy, and
pytest are not core dependencies. The SQLAlchemy files under `fixtures/` are
archived evidence for an earlier Python-specific evaluation task; they are only
needed if someone deliberately reruns that fixture.

## Install and initialize

Requirements:

- Node 24.18 or newer;
- npm 12 or newer;
- Git; and
- the native Codex CLI logged in through ChatGPT for live capture or
  generation.

After the npm release, the intended plug-in flow is:

```bash
npm install --save-dev @amadeus/cli
npx amadeus init
```

For this source checkout:

```bash
npm install
npm run build
npm run amadeus -- init
```

`init` is idempotent. It creates the local database and config, adds
`.amadeus/` to `.gitignore`, and writes the Amadeus entry to the current
project's `.codex/config.toml`. Restart Codex and confirm:

```bash
codex mcp list
npx amadeus doctor
```

When working from this source checkout, replace `npx amadeus` below with
`npm run amadeus --`.

## First local acceptance run

Use this sequence before implementing new product features:

```bash
npm install
npm run build
npm run amadeus -- init
npm run amadeus -- doctor
```

`doctor` must report:

```text
codex.installed = true
codex.authenticated = true
codex.authMethod = chatgpt
codex.modelAvailable = true
codex.liveReady = true
apiKeyUsed = false
```

If `authenticated` is false, run `codex login` and sign in with ChatGPT. Do
not configure an OpenAI API key for Amadeus.

After `doctor` is live-ready, run one small captured task:

```bash
npm run amadeus -- run \
  --repo . \
  --task "Inspect this repository and make one small safe documentation improvement, then run the relevant verifier." \
  --consent
```

Then create a reviewed preview from the returned session:

```bash
npm run amadeus -- skill create \
  --from-session SESSION_ID \
  --kind skill \
  --reviewer "Human name" \
  --reason "Verified reusable workflow from the first local acceptance run." \
  --confirm
```

Inspect the result:

```bash
npm run amadeus -- dashboard
```

The acceptance pass is complete only when the saved artifact is a
`reviewed_preview`, has a human review record, and is not retrieved
automatically by a later run.

## Manual workflow

### 1. Capture a new Codex run

```bash
npx amadeus run \
  --repo . \
  --task "Fix the issue and run the relevant verifier" \
  --consent
```

Capture starts only because `--consent` was supplied, and it applies to that
one session. Amadeus runs Codex, removes API-key variables from the child
environment, excludes model reasoning, redacts observable events, and stores
them in the project's SQLite database. The command returns a `sessionId`.

### 2. Ask Amadeus to create a candidate

Wait for the captured session to finish, then run:

```bash
npx amadeus skill create --from-session SESSION_ID
```

The interactive command:

1. recommends `skill`, `script`, or `skill_with_script`;
2. lets the human accept or override that recommendation;
3. asks for the reviewer's name and why the result is reusable;
4. asks the human to confirm that the source outcome is valid;
5. invokes local Codex only after that confirmation;
6. removes known no-op and duplicate lines, validates safe regex patterns, and
   enforces a 500-line hard limit with a 120-line compactness warning; and
7. saves a local `reviewed_preview`, never an active skill.

To create from an existing project file instead:

```bash
npx amadeus skill create --from-file docs/example.md
```

For non-interactive use, the human decision must still be explicit:

```bash
npx amadeus skill create \
  --from-session SESSION_ID \
  --kind skill \
  --reviewer "Human name" \
  --reason "This resolution is verified and recurs across repositories." \
  --confirm
```

Repeated calls with the same source and kind return the existing candidate.
Use `--new-version` only when a human intentionally wants another version.

### 3. Inspect it

```bash
npx amadeus dashboard
```

Open `http://127.0.0.1:8787`. The same create/review flow is available in the
dashboard. Starting `dashboard` again detects the existing process instead of
starting a duplicate server.

Inspect:

- the artifact recommendation and any human override;
- trigger and anti-trigger text plus safe regex patterns;
- examples, references, scripts, removed no-ops, warnings, and line count;
- the generated package under `skills/candidates/` or `scripts/candidates/`;
  and
- the exact reviewer and rationale in `skills/reviews/`.

There is intentionally no command that copies a preview into `.agents/skills/`.
That remains blocked until a future, user-approved matched evaluation and
promotion flow is restored.

## Skill or script?

- Use a **skill** for contextual diagnosis, choices, trade-offs, termination,
  or escalation.
- Use a **script** for a stable mechanical operation with clear inputs and
  deterministic outputs.
- Use **skill with script** when judgment selects the approach but one exact
  sub-procedure should be executable.
- Use a **reference** for focused knowledge and **episodic** for evidence that
  should not become reusable procedural memory.

The current recommendation is a transparent heuristic, not an autonomous
approval. The human makes the final choice before Codex generates anything.

## Retrieval, in current implementation

Only active, previously promoted skills are eligible. A `reviewed_preview`
candidate is excluded.

Before an `amadeus run`, Amadeus searches active metadata using:

- hard harness, language, framework, repository, version, and anti-regex
  filters;
- SQLite FTS5 lexical matches;
- deterministic hashed text similarity;
- bounded safe regex matches against task, error signature, changed path, or
  changed symbol; and
- stored outcome/value signals.

The top result must clear both a score threshold and a margin over the runner-up
or Amadeus abstains. When selected, only that skill's body is added to the
managed Codex prompt. The full candidate/evaluation store is not injected.

`amadeus init` also configures the stdio MCP server. Codex launches that server
on demand and communicates over stdin/stdout; there is no separate MCP daemon
to keep running. MCP exposes search, retrieval explanation, verified-resolution
evidence, human feedback, active-skill loading, and outcome reporting. The
dashboard is the only long-running local process, and only while the user wants
the UI.

## Redaction, in simple terms

Redaction prevents likely secrets from being written into the local history.
Before an observable event is persisted, Amadeus replaces common API keys,
tokens, passwords, authorization headers, private-key blocks, and user-defined
patterns with a redaction marker. It also removes OpenAI/Codex API-key variables
from child processes. Redaction is a safety net, not a guarantee that arbitrary
company-sensitive data has been classified.

Add project-specific patterns in `amadeus.config.json`. Patterns are bounded
and reject risky regular-expression features such as lookarounds,
backreferences, and nested repetition.

## Harness support

Codex is the only installed live adapter today. Capture is now behind a
`HarnessAdapter` interface, so a future Claude Code or other adapter can supply
its own doctor/run/event-normalization behavior while reusing storage,
redaction, candidate authoring, retrieval, MCP, and governance. Adding another
harness still requires implementing and testing that adapter; it is not claimed
as working today.

## Testing boundary

The default check is intentionally small:

```bash
npm run verify
```

It builds the package/dashboard and runs four focused core tests:

- native SQLite plus FTS5;
- secret redaction and child-environment stripping;
- safe retrieval regex behavior; and
- the rule that preview candidates cannot enter active retrieval.

Playwright/E2E tests and the default live matched evaluator were removed from
the active workflow. A release-only tarball install check remains:

```bash
npm run package:smoke
```

Manual user acceptance is still required. The recommended acceptance sequence
is `init` → `doctor` → `run` → `skill create` → `dashboard inspection`.

## Troubleshooting

### `doctor` says Codex is not authenticated

Run:

```bash
codex login
codex login status
npm run amadeus -- doctor
```

The expected auth method is ChatGPT. API-key authentication is intentionally
not live-ready for this project.

If one terminal reports ChatGPT login but another process reports `Not logged
in`, run the acceptance workflow from the terminal where `codex login status`
is successful. Codex authentication can be tied to the local execution context.

### `doctor` says Codex is missing on Windows

Codex is often installed through npm shims such as `codex.ps1`. Current
Amadeus resolves that shim and runs it through PowerShell. If `codex --version`
works in your shell but `doctor` still cannot see it, confirm that the npm
global bin directory is on `PATH`.

### `run` fails without `--consent`

That is expected. Capture is session-scoped and opt-in:

```bash
npm run amadeus -- run --repo . --task "..." --consent
```

### `run --consent` creates a failed session

Check `doctor`. If `liveReady` is false, Amadeus records the session and fails
closed rather than launching an unauthenticated or unsupported Codex run.

If the captured session says `gpt-5.6-sol` requires a newer Codex CLI, upgrade
Codex and then renew login:

```bash
npm install -g @openai/codex@latest
codex login
npm run amadeus -- doctor
```

### `skill create` refuses to run

Candidate generation requires a completed source, reviewer name, rationale,
and explicit confirmation. For non-interactive use, include:

```bash
--reviewer "Human name" --reason "Why this is reusable" --confirm
```

### A generated preview is not retrieved

That is the intended safety boundary. `reviewed_preview` candidates are local
inspection artifacts, not active procedural memory.

## Later distribution and enterprise sharing

The first release remains local and npm-first because capture and harness
authentication belong beside the repository. A later enterprise edition can
keep the local runner while syncing only approved skill packages, versions,
retrieval metadata, outcomes, and audit records to a tenant-isolated shared
service. That allows a reviewed procedure to compound across a team without
shipping raw reasoning or making every developer rediscover it. Encryption,
access control, retention, conflict resolution, offline behavior, and
organization-level approval policy must be designed before that sync is built.

## Repository map

- `apps/server/` — CLI, Codex adapter, capture, authoring, retrieval, MCP,
  SQLite, and HTTP API.
- `apps/web/` — local React dashboard.
- `packages/contracts/` — source-workspace contracts; bundled into the
  distributable CLI.
- `skills/` and `scripts/` — local previews, reviews, and registry.
- `fixtures/` — archived replay/evaluation evidence, not a runtime dependency.
- `docs/` — architecture, decisions, status, evidence, and CLI feedback.

See [docs/08_IMPLEMENTATION_DECISIONS.md](docs/08_IMPLEMENTATION_DECISIONS.md)
for decisions and [docs/10_IMPLEMENTATION_STATUS.md](docs/10_IMPLEMENTATION_STATUS.md)
for the precise implemented/partial/pending matrix.
