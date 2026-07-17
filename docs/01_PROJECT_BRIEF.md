# 1. Project Brief

## Product statement

**Amadeus is a skill distillation, evaluation, retrieval, and lifecycle control plane for coding agents.**

Coding agents frequently rediscover the same fixes, repository conventions, debugging strategies, and operational workflows. Raw conversation history is too verbose, too contextual, and too expensive to replay. Automatically generated instructions can also be noisy, overly broad, stale, or actively harmful.

Amadeus turns verified agent experience into governed procedural memory:

- It captures opted-in coding-agent runs and their evidence.
- It detects repeated errors, reusable corrections, and successful resolutions.
- It distills those experiences into focused Agent Skills.
- It creates positive, negative, regression, and retirement evaluations.
- It measures whether the skill causes an improvement through matched A/B runs.
- It retrieves only the smallest relevant skill or skill bundle.
- It keeps humans in control of promotion, risky changes, and retirement.
- It exposes traces, token cost, latency, trigger quality, and outcome lift in a dashboard.

The product goal is not “store more memory.” The goal is to **retain only procedures that continue to earn their context cost**.

## Primary user

A developer or engineering team using one or more coding-agent harnesses who wants:

- repeated issues resolved more consistently;
- lower re-reasoning and context cost;
- portable team procedures;
- evidence that a skill actually helps;
- visibility into why a skill triggered;
- controls for stale or harmful skills.

## Core product promise

> Every resolved failure can become a candidate capability, but only verified capabilities become team memory.

## Product boundaries

### In scope

- Coding and debugging workflows.
- Codex as the primary live harness.
- Portable `SKILL.md` output.
- Session capture, provenance, and candidate detection.
- Hybrid skill retrieval.
- Positive and negative trigger evaluation.
- Outcome grading and matched skill/no-skill trials.
- Human review.
- Promotion, rollback, deprecation, and retirement.
- Dashboard-based demonstration.

### Out of scope for the hackathon

- Global monitoring of every terminal process.
- Autonomous promotion without review.
- Full enterprise identity, billing, and tenancy.
- Training or fine-tuning model weights.
- Neural activation steering.
- A universal benchmark across every development domain.
- Deep production integrations for all coding-agent harnesses.
- A marketplace for public skills.

## Design principles

### 1. Capture is opt-in, not ambient surveillance

A user starts a captured session explicitly through the product, a harness adapter, or a project command. The system records only that session and applies local redaction before persistence.

### 2. Distill after evidence, not after every interaction

A failed attempt is episodic evidence, not a skill. Distillation begins only when the system has a verified success, a human correction, or a repeated failure pattern with a confirmed resolution.

### 3. Goals and constraints over rigid paths

Skills describe the desired outcome, constraints, invariants, evidence, and stopping conditions. They should not dictate every file read or tool call.

When an exact sequence is essential, encode it as a script and let the skill specify when to run and verify that script.

### 4. Progressive disclosure

Keep the always-visible metadata small. Load the main instructions only when the skill triggers. Load references, scripts, examples, and compatibility details only when required.

Recommended product limits:

- Frontmatter: concise and trigger-focused.
- Main body: focused; prefer well below the open-standard 500-line ceiling.
- Supporting detail: external reference files.
- Exact deterministic work: scripts.
- Evals and provenance: control-plane artifacts, not ambient prompt content.

### 5. Curated output, not unchecked self-generation

The model may draft a skill, but evaluation, contrastive evidence, linting, and human approval determine whether it is usable.

### 6. Abstention is a feature

If no candidate crosses the relevance and safety threshold, the retrieval layer returns no skill. A weak match should not be injected merely because the registry contains something semantically adjacent.

### 7. Measure causal value

Every promotion decision compares matched runs with the skill enabled and disabled. Success without the skill is the baseline, not an inconvenience.

### 8. Keep skills lean through ablation

Remove generic instructions and no-ops. If deleting a line does not change trigger behavior, task outcome, safety, or cost across the eval set, that line is a removal candidate.

### 9. Portability requires compatibility evidence

A skill is not declared cross-harness merely because the file can be copied. It earns compatibility through harness-specific evaluation.

### 10. Memory must forget

Skills can become stale because libraries, models, tools, and repository conventions change. Retirement is a first-class lifecycle state.

## Industry grounding

The design intentionally aligns with these findings and standards:

- The open Agent Skills format defines `SKILL.md` plus optional scripts, references, and assets, with progressive disclosure.
- Codex initially considers name, description, and path, then loads the full skill only after selection.
- SkillsBench v1.1 reports a substantial average lift from curated skills under paired evaluation, while gains vary by task.
- Recent software-engineering benchmarks warn that irrelevant or version-mismatched skills can add tokens without improving outcomes.
- MemP separates procedural-memory Build, Retrieval, and Update.
- Skill-Pro models a skill using initiation, policy, and termination conditions.
- MACLA uses success/failure contrast and uncertainty-aware reliability.
- AFTER evaluates transfer across tasks, roles, and model backbones.

## Success criteria for the hackathon

The MVP is successful when it can demonstrate one complete golden path:

1. Capture a real or replayed debugging session.
2. Show the failed attempts, successful patch, tests, and human correction.
3. Produce a compact candidate skill and eval pack.
4. Review and approve the candidate.
5. Run matched isolated trials with and without the skill.
6. Show outcome lift, token delta, latency delta, trigger precision, and trace evidence.
7. Reuse the active skill on a related but non-identical issue.
8. Demonstrate a negative case where the skill correctly does not trigger.
9. Show a lifecycle recommendation: promote, revise, rollback, or retire.
