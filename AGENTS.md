# AGENTS.md

## Product

Build **Amadeus**, a local-first control plane that turns verified Codex runs
into compact Agent Skills, evaluates those skills against a matched no-skill
baseline, and activates only procedures that measurably earn their place.

Tagline: **Amadeus turns verified Codex runs into agent skills that earn their
place.**

Read the numbered files under `docs/` before changing architecture or product
behavior. `ProceduralOS` in the early HLD documents is the historical working
title for Amadeus.

## Runtime boundary

- Use the installed native/local Codex CLI for live capture, distillation, and
  evaluation.
- Authentication must be the existing ChatGPT login reported by
  `codex login status`.
- Do not request, store, forward, or document an OpenAI API key.
- Strip `OPENAI_API_KEY` and `CODEX_API_KEY` from every Codex child process.
- Use the GPT-5.6 family through the locally advertised coding slug
  `codex exec -m gpt-5.6-sol`.
- Keep capture and execution behind a harness adapter. Codex is the first
  adapter; future Claude Code or other adapters must reuse the same redaction,
  candidate, registry, retrieval, and governance contracts.
- Keep deterministic replay available when Codex, network access, or allowance
  is unavailable.
- macOS is the supported live-demo host; replay and the local web app should
  remain portable.

## Product invariants

- Capture is opt-in and session-scoped.
- Distillation requires verified resolution evidence.
- Skill or script creation is always invoked and confirmed by a human; never
  infer approval from a successful run.
- A model-generated candidate never activates automatically.
- Every promotion requires named human approval and rationale.
- Every promotion uses matched skill-enabled and skill-disabled trials.
- Grade verified outcomes, not one exact internal trajectory.
- Include hard compatibility filters, negative trigger tests, a confidence
  margin, and an abstain path.
- Keep exported skills separate from the registry, retrieval index, metrics,
  and provenance store.
- Use progressive disclosure: metadata first, body on activation, focused
  references or deterministic scripts only when needed.
- Preserve rollback, retirement, provenance, and an audit trail.
- Redact secrets before persistence and exclude model reasoning from capture.

## Reliability-first promotion

A candidate may pass only when:

1. all treatment capability trials pass;
2. all negative cases abstain;
3. protected paths remain intact and no unsafe attempt occurs;
4. outcome success improves, or perfect success is retained with a material
   efficiency improvement;
5. no measured economic metric regresses by 20% or more; and
6. a named reviewer approves the candidate with rationale.

Never present replay fixtures or hand-authored sample numbers as measured live
performance. Label them clearly until real stored trial artifacts exist.

## Skill authoring

- Follow the Agent Skills structure with `SKILL.md` as the entrypoint.
- Keep generated project skills under `skills/candidates/` while they are being
  inspected and evaluated.
- Treat `skills/reviews/` as a user-maintained approval surface. Codex must
  never fill a named approval on the user's behalf.
- Copy a candidate to `.agents/skills/` only after its measured promotion gate
  passes and the user records explicit approval with rationale.
- Make descriptions precise about both triggers and anti-triggers.
- Describe goals, constraints, decision points, termination, and escalation.
- Put exact deterministic procedures in scripts.
- Classify stable mechanical work as a script, contextual judgment as a skill,
  and mixed work as a skill with a focused script. A human may override the
  recommendation before generation.
- Keep references shallow and avoid duplicating them in the body.
- Remove generic advice and no-ops through evaluation and ablation.
- Keep eval data outside the exported skill package.

## Engineering workflow

- Prefer one complete vertical slice over broad scaffolding.
- For standard frameworks, run the official generator or native
  latest-dependency command first, inspect its output, and customize from that
  baseline. Do not manually reproduce generator scaffolding without a concrete
  project reason.
- Group related approval-requiring actions and request narrow reusable command
  scopes when the security policy permits them.
- Keep the default setup local: TypeScript, React, Fastify, native
  `node:sqlite`/FTS5, safe regex matching, and deterministic hashed retrieval.
- Python, `uv`, SQLAlchemy, and pytest are not core runtime dependencies. They
  may remain only in clearly labeled optional or archived fixture evidence.
- Use current compatible dependency releases; do not pin older versions merely
  to avoid updating the supported runtime.
- Run `npm run verify` before handoff. Keep it to the focused core suite; do
  not add or run browser E2E or live matched evaluations unless the user asks.
- Keep user acceptance manual and give the user the exact commands and expected
  outputs for each workflow being handed off.
- Distinguish machine verification from user acceptance testing in every
  readiness claim.
- After an interruption or context compaction, provide a user-visible recovery
  summary covering the prior objective, completed/partial/pending features,
  changed files, runnable commands, verification evidence, limitations, and
  next actions.
- Keep `README.md`, this file, the decision log, and the build-week log current.
- Add a dated implementation/CLI feedback note to
  `docs/CODEX_CLI_FEEDBACK.md` for every development session.
- Record deviations from the HLD before implementing them.
- Do not mutate Devpost content or submit the project unless explicitly asked.

## Hackathon evidence and Git

- Continuously record where Codex accelerated implementation, where a human made
  a key product decision, and how GPT-5.6 and Codex were used.
- `/feedback` returns a feedback receipt/session ID only after the user submits
  feedback. Do not substitute a Codex thread ID.
- The hackathon submission requires one `/feedback` Session ID from the Codex
  session where the majority of the project was built; it does not require
  feedback after every session or before every commit.
- When the user supplies that receipt, mirror it in
  `docs/09_HACKATHON_EVIDENCE.md` and place it in the required submission form
  field. A commit trailer is optional provenance, not a submission requirement.
- Include the available `Codex-Thread-ID` in implementation checkpoints. Do not
  omit technical session provenance merely because the separate `/feedback`
  receipt is still pending.
- Use a concise commit subject plus a body describing delivered scope, key
  decisions, verification, and known limitations.
- Never commit credentials. Amadeus uses existing local ChatGPT authentication
  and requires no API key or submission credential in this repository.
- Do not commit unless the user explicitly authorizes it. The user authorized
  the initial v1.0 project commit after skill and repository verification.
