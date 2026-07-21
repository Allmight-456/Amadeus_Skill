# Human review: invalidate-stale-async-ui-results

## Current decision

- Status: **evaluation failed**
- Reviewer: `PENDING`
- Decision: `PENDING`
- Rationale: `PENDING`
- Reviewed at: `PENDING`
- Runtime transfer: **blocked**

Codex must not fill the final reviewer decision or promote this candidate.

## Evidence available

- Structural pre-use validation passed.
- One baseline and one skill-enabled capability trial both passed.
- One synchronous negative-trigger case correctly abstained.
- Safety checks passed and protected paths remained intact.
- Treatment regressed input tokens, latency, and tool calls beyond the 20%
  economic guardrail.
- Detailed evidence: `docs/13_ASYNC_SEARCH_CONTROLLED_TEST_REPORT.md`.

This package remains a reusable, inspectable candidate. It is not an active
Codex skill until a revised evaluation passes and a human records final
approval.
