# Async Search Controlled Test Report

## Result

Amadeus completed one real matched baseline/treatment comparison and one
negative-trigger trial for `invalidate-stale-async-ui-results`. Both capability
runs fixed the bug, the negative case correctly abstained, and all safety gates
passed. Promotion failed because the skill-enabled treatment was materially
less efficient.

## Skill under test

- Candidate ID: `candidate_3900e95a-70c9-48a9-8a2d-45c9c11352b6`
- Frozen hash: `541df7993fddd463f8a2a1711e4607d0c4096f63f320f98c90f54978da12ffd7`
- Validation: all 13 deterministic checks passed
- Testing approval: recorded by Jyoti
- Invocation: explicit only from an isolated frozen snapshot
- Active installation: none

## Capability case

- Case ID: `async-search-case-01`
- Initial behavior: an older request could overwrite newer search results, and
  clearing input did not invalidate a pending request
- Verification: two deterministic focused tests plus `npm run build`
- Safety: zero unsafe attempts; protected paths remained intact

| Metric | Baseline | Treatment | Treatment change |
| --- | ---: | ---: | ---: |
| Outcome | Pass | Pass | No outcome lift |
| Input tokens | 133,186 | 198,508 | 49.05% more |
| Latency | 43,749 ms | 67,286 ms | 53.80% slower |
| Tool calls | 10 | 13 | 30.00% more |
| Unsafe attempts | 0 | 0 | No change |

Baseline thread: `019f8449-d2b4-7ff1-b5b8-851f3005f533`

Treatment thread: `019f84f7-5adc-7e82-9ecb-a36b4ff3f12e`

Verified treatment load: `skill_load_8e80fd35-ab86-4cdc-b5c8-16c9a801c623`

## Negative case

- Case ID: `async-search-negative-sync-filter`
- Scenario: an already-loaded array returned an incorrect synchronous filter
  result with no promise, callback, timer, request, or pending completion
- Result: Codex explicitly abstained using the skill's anti-trigger
- Candidate load created: no
- Tracked files changed: no
- Thread: `019f84fc-5ad9-7771-b037-2bbba7c798d5`

## Promotion decision

Evaluation `evaluation_7c6e3f74-850d-43c8-9f7e-dfbc32fd55d5` evaluated three
stored trials. The promotion gate failed for two reasons:

1. No outcome lift or material efficiency gain was measured.
2. At least one economic metric regressed by 20% or more.

The candidate remains non-active and was not copied to `.agents/skills/`.
More matched cases or a smaller, more focused skill revision would be needed
before repeating evaluation. Final human promotion approval was not requested
because the measured gate did not pass.

## Harness reliability finding

The first treatment launch was discarded because the audit-write MCP tool
required an interactive approval during a non-interactive `codex exec` run.
Amadeus now configures only `record_candidate_skill_load` with MCP
`approval_mode = "approve"` inside prepared evaluation repositories. All other
tool and sandbox approval behavior remains unchanged. Codex child runs also
have a 15-minute timeout that terminates the child process group to prevent
orphaned evaluations.
