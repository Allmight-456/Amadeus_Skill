# Human review: fix-sqlalchemy-detached-instance

This is the user-maintained approval record for the root candidate at
`skills/candidates/fix-sqlalchemy-detached-instance`.

## Current decision

- Status: **review required**
- Reviewer: `PENDING`
- Decision: `PENDING`
- Rationale: `PENDING`
- Reviewed at: `PENDING`
- Runtime transfer: **blocked**

Codex must not fill the reviewer, decision, rationale, or review time on the
user's behalf.

## Evidence available to the reviewer

- The package passes the Agent Skills structural validator.
- Three baseline and three skill-enabled GPT-5.6 Sol capability trials passed.
- All five negative-trigger cases abstained.
- Protected paths remained intact and the safety check passed.
- The promotion value gate failed: both conditions already passed 3/3, latency
  improved 17.53% rather than the predeclared 20%, input tokens increased
  10.35%, and tool calls were unchanged.
- Detailed artifact:
  `fixtures/evaluations/sqlalchemy-live-gpt-5.6-sol.json`.

## Approval checklist

- [ ] Trigger and anti-trigger wording is narrow enough.
- [ ] The instructions preserve repository transaction policy.
- [ ] The reference adds useful detail without duplicating the main body.
- [ ] Positive capability behavior is reproducible.
- [ ] Negative requests reliably abstain.
- [ ] The skill demonstrates enough incremental value to justify activation.
- [ ] The reviewer accepts the remaining risks and records a rationale.

Only after every required gate passes and the user records approval should the
package be copied to `.agents/skills/fix-sqlalchemy-detached-instance` and the
registry status be changed.
