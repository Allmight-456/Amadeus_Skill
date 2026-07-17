# Skill staging and human approval

Amadeus keeps reviewable skill packages in this root directory before they can
become runtime Agent Skills.

- `candidates/` contains complete, inspectable skill packages.
- `reviews/` contains human-maintained approval records.
- `registry.yaml` is the machine-readable promotion state.
- `.agents/skills/` is reserved for candidates that have passed the measured
  promotion gate and received explicit human approval.

Codex may generate and evaluate a candidate, but it may not approve its own
work. A candidate remaining under `skills/candidates/` is intentional—not a
claim that it is active. Evaluation trials may copy the candidate into an
isolated, ignored trial repository so Codex can test real skill activation; that
temporary copy does not promote the root project skill.

## Review workflow

1. Inspect the candidate's `SKILL.md`, interface metadata, and focused
   references.
2. Check package validation and the recorded positive, negative, safety, and
   value evidence.
3. Run or extend the relevant evaluation.
4. Record the named reviewer, decision, rationale, and time in the review file.
5. Transfer the package to `.agents/skills/` only if both the promotion gate and
   human approval are positive.

The included SQLAlchemy candidate is structurally valid and capability-tested,
but its measured value gate failed. It therefore remains blocked from runtime
transfer for honest review and demonstration of the governance boundary.
