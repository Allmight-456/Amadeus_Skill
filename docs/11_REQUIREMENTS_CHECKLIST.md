# Requirements checklist

Last updated: 2026-07-20

This checklist tracks whether the local checkout satisfies the requirements
needed before feature implementation continues. It separates machine-verified
requirements, user-action requirements, and deliberately deferred product
scope.

## Local system readiness

| Requirement | Status | Evidence |
|---|---|---|
| Node 24.18 or newer | Pass | User reported `node --version` -> `v24.18.0`. |
| npm 12 or newer | Pass | User reported `npm --version` -> `12.0.1`. |
| Git available | Pass | `git --version` -> `git version 2.39.2.windows.1`. |
| Repository trusted by Git | Pass after setup | Added this repository to Git `safe.directory` after Git rejected the worktree for ownership mismatch. |
| Dependencies installed | Pass | `npm install --no-audit --no-fund` installed 234 packages. |
| Codex CLI installed | Pass after upgrade | Upgraded global `@openai/codex` from `0.142.4` to `0.144.6` after live execution reported that `gpt-5.6-sol` requires a newer Codex CLI. |
| Codex ChatGPT authentication | Pass in operator shell | The user's PowerShell reports `codex-cli 0.144.6`, `authMethod=chatgpt`, and `liveReady=true`. This non-interactive command environment still reports `Not logged in`, so Codex-backed generation must be run from the operator shell. |
| Required Codex model advertised | Pass | `amadeus doctor` reports `modelAvailable: true` for `gpt-5.6-sol`. |
| OpenAI API key not required | Pass | `amadeus doctor` reports `apiKeyUsed: false`; tests cover child env stripping. |

## Initialization requirements

| Requirement | Status | Evidence |
|---|---|---|
| Project-local initialization works | Pass | `npm run amadeus -- init` completed. |
| SQLite database created | Pass | `.amadeus/amadeus.db` exists. |
| Runtime artifact directories created | Pass | `.amadeus/artifacts` and `.amadeus/trials` exist. |
| Project config created | Pass | `amadeus.config.json` exists with capture exclusions, retrieval thresholds, and redaction patterns. |
| Codex MCP config written | Pass | `.codex/config.toml` contains the managed `mcp_servers.amadeus` block. |
| Machine-local MCP config ignored in this development repo | Pass | `.gitignore` now excludes `.codex/` because generated MCP config contains absolute local paths. |
| Dashboard/API starts locally | Pass | Started `apps/server/dist/cli.js dashboard`; `/api/health` responded at `http://127.0.0.1:8787`. |

## Capture requirements

| Requirement | Status | Evidence |
|---|---|---|
| Capture requires explicit consent | Pass | `amadeus run` without `--consent` failed with `Live capture requires explicit session-scoped consent.` |
| Consented capture creates a session | Pass | `amadeus run --consent` returned `session_382fdab6-1ec4-42ae-a23c-53babf5afb7c` before login and `session_a8688778-4ef0-492c-8823-c0b96fbee739` after the operator-shell login check. Both prove session creation; this automation environment still cannot access the ChatGPT login. |
| Capture fails closed when Codex is unavailable or unauthenticated | Pass | The consented session ended `failed` with `Codex is not authenticated. Run codex login; replay mode remains available.` |
| Capture fails closed when configured model is not advertised | Pass | Operator-shell session `session_26eb11b8-b0fd-4f81-92ea-e19e21fb1fde` failed before execution with `Configured model gpt-5.6-sol is not advertised by this Codex installation.` |
| Capture fails closed when Codex CLI is too old for the configured model | Pass | Session `session_9853fd18-95bc-4167-8d4d-508ab4c2130d` started Codex thread `019f80c0-99df-7f20-a660-7d7965b959a3`, then failed with `gpt-5.6-sol model requires a newer version of Codex.` |
| Retrieval runs before capture | Pass | The failed session still stored a `retrieval` event with abstention. |
| Live Codex task execution | Pass in operator shell | Session `session_c55d5315-da69-491b-86c1-fbcf7fb0a32c` completed with Codex thread `019f80c5-738d-7252-8bf4-cec10464adc9`, changed `docs/07_CODEX_KICKSTART.md`, and captured `npm run verify` success. |
| Candidate creation from live successful session | Pending operator shell | This command requires Codex-backed generation from the authenticated PowerShell context. A failed non-interactive attempt exposed and fixed a partial-write ordering issue. |

## Governance requirements

| Requirement | Status | Evidence |
|---|---|---|
| Preview candidates stay out of active retrieval | Pass | `npm run verify` includes the focused preview-exclusion test. |
| Secret redaction and API key stripping | Pass | `npm run verify` includes redaction and child-environment tests. |
| Safe regex guardrails | Pass | `npm run verify` includes bounded safe-regex tests. |
| SQLite/FTS5 availability | Pass | `npm run verify` includes the Node SQLite/FTS5 test. |
| Automatic promotion disabled for current workflow | Pass by design | Current CLI exposes preview creation only; promotion remains blocked without stored passing evaluation evidence. |

## Verification commands

```text
npm run build
  pass

npm run verify
  pass: 1 test file, 4 tests

npm run package:smoke
  pass: fresh tarball install, amadeus init, and MCP config generation

npm run amadeus -- doctor
  installed=true, version=codex-cli 0.144.6,
  authenticated=false, authMethod=none,
  model=gpt-5.6-sol, modelAvailable=true,
  liveReady=false, apiKeyUsed=false

User PowerShell doctor output
  installed=true, version=codex-cli 0.144.6,
  authenticated=true, authMethod=chatgpt,
  model=gpt-5.6-sol, modelAvailable=true,
  liveReady=true, apiKeyUsed=false

Live capture
  session=session_c55d5315-da69-491b-86c1-fbcf7fb0a32c
  thread=019f80c5-738d-7252-8bf4-cec10464adc9
  status=completed
  verifier=npm run verify exited 0
```

## Fixes made during this checklist pass

- Fixed Windows Codex detection and launch when Codex is installed through the
  npm PowerShell shim. PowerShell could run `codex`, but Node child-process
  spawning could not resolve it reliably.
- Fixed the package smoke script on Windows so it invokes npm through the
  platform command runner and starts the installed Amadeus CLI through Node
  instead of a generated shell shim.
- Added README guidance for the first local acceptance run and common setup
  failures, including unauthenticated Codex, Windows shim detection, consent
  requirements, and preview exclusion.
- Ignored `.codex/` in this source repository so generated local MCP paths do
  not appear as source changes.
- Verified the local dashboard/API health endpoint at
  `http://127.0.0.1:8787/api/health`.
- Confirmed the root `npm run amadeus` script works after the server build is
  complete; the earlier failure was a race caused by running `doctor` in
  parallel with `build`.
- Upgraded global `@openai/codex` to `0.144.6` because live execution rejected
  `gpt-5.6-sol` on `0.142.4`.
- Fixed candidate creation ordering so a failed Codex generation attempt does
  not create new human review or candidate state before a schema-constrained
  artifact exists.

## Remaining operator-shell action

Run from the PowerShell session where `codex login status` reports
`Logged in using ChatGPT`:

```powershell
npm run amadeus -- skill create --from-session session_c55d5315-da69-491b-86c1-fbcf7fb0a32c --kind skill --reviewer "Ishan" --reason "Verified local acceptance workflow clarification from a completed captured Codex run with npm run verify evidence." --confirm
```

Expected candidate result:

```text
status = reviewed_preview
automatic retrieval = blocked
package written under skills/candidates/
review record written under skills/reviews/
```

After the command completes, inspect the generated package and registry.
