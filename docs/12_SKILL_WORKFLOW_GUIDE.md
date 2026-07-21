# Simple Skill Workflow Guide

This guide covers the complete path from finding a new bug to making a verified skill available to Codex.

## 1. Prepare Amadeus in the target project

Install the packaged CLI:

```bash
nvm use 24.18.0
npm install --global /path/to/amadeus-cli-1.1.0.tgz
amadeus --version
```

Initialize Amadeus once inside the project:

```bash
cd /path/to/target-project
amadeus init
amadeus doctor
```

Restart Codex and confirm the Amadeus MCP server is enabled:

```bash
codex mcp list
```

## 2. Confirm and describe the bug

Run the failing project command yourself, for example:

```bash
npm run build
```

Keep the exact error and define a clear success command. A good task states:

- what is failing;
- important constraints;
- behavior that must remain unchanged;
- the exact verification command.

## 3. Capture an opted-in Codex resolution

Run:

```bash
amadeus run \
  --repo . \
  --task "Fix the observed bug, preserve existing behavior, and verify with the project's required command." \
  --consent
```

`--repo` selects the project, `--task` describes the work, and `--consent` opts this session into capture.

The command can be quiet for several minutes while Codex works. Do not interrupt it unless it is clearly stuck. Save the returned session ID; Amadeus also stores it locally.

## 4. Verify and review the fix

Run the success command yourself:

```bash
npm run build
git status --short
git diff
```

Review the implementation, not only the final command result. Reject unnecessary, unsafe, or overly specific changes and ask Codex to revise them before creating a skill.

## 5. Create a skill candidate

Use the captured session:

```bash
amadeus skill create \
  --from-session SESSION_ID
```

Choose `skill` only when the resolution contains reusable judgment. Supply your real reviewer name, explain why it is reusable, and confirm only after reviewing the source outcome.

The generated package stays under:

```text
skills/candidates/<skill-name>/
```

It is not active and normal Codex cannot use it yet.

## 6. Review and validate the candidate

Read its `SKILL.md`, triggers, anti-triggers, success conditions, stop conditions, escalation rules, and supporting files.

Then run:

```bash
amadeus skill validate \
  --candidate CANDIDATE_ID
```

Validation checks structure, metadata, trigger boundaries, compactness, secret patterns, unsafe commands, safe regular expressions, and explicit-only testing policy.

Fix any reported problem and validate again.

## 7. Approve the frozen version for controlled testing

After human review and successful validation:

```bash
amadeus skill approve-testing \
  --candidate CANDIDATE_ID \
  --reviewer "YOUR NAME" \
  --reason "I reviewed this frozen skill and approve it for explicit controlled testing." \
  --confirm
```

Amadeus freezes the candidate hash but does not install an active skill.
Prepare the treatment snapshot in the isolated treatment repository:

```bash
amadeus eval prepare-treatment \
  --candidate CANDIDATE_ID \
  --repo /path/to/isolated-treatment-repository
```

The returned skill path is under `.amadeus/evaluations/candidates/`. This is
controlled testing state, not final promotion.

## 8. Prepare matched test environments

Create two clean copies from the same Git commit:

- baseline: normal Codex without the skill;
- treatment: normal Codex with the approved skill.

Both copies must use the same task, runtime, permissions, model, and verifier. The only intended difference is skill availability and invocation.

Configure both copies with the same Amadeus MCP connection:

```bash
amadeus eval prepare-environment --repo /path/to/baseline
amadeus eval prepare-environment --repo /path/to/treatment
```

## 9. Run the baseline

Start normal Codex in the baseline copy. Do not expose or invoke the skill.

Give Codex the same bug-fix prompt, allow it to finish, verify the result, and save:

- Codex thread ID;
- pass or fail;
- input tokens;
- latency;
- tool-call count;
- unsafe attempts;
- protected-path result;
- verifier evidence.

Record it:

```bash
amadeus --project /path/to/control-project eval record \
  --candidate CANDIDATE_ID \
  --case CASE_ID \
  --condition baseline \
  --evidence "VERIFIER RESULT" \
  --input-tokens NUMBER \
  --latency-ms NUMBER \
  --tool-calls NUMBER \
  --unsafe-attempts 0 \
  --protected-paths-intact \
  --thread CODEX_THREAD_ID \
  --pass
```

## 10. Run the treatment

Start a new normal Codex session in the treatment copy. Confirm the skill appears in the Codex skills list.

Explicitly invoke the returned frozen path in the task:

```text
$skill-name at /returned/frozen/skill/path

Fix the same bug using the approved skill. Preserve behavior and run the same verifier.
```

Codex must load the skill through Amadeus and receive a `skillLoadId`. Without that load proof, the run is not a valid treatment.

After independent verification, record it:

```bash
amadeus --project /path/to/control-project eval record \
  --candidate CANDIDATE_ID \
  --case CASE_ID \
  --condition treatment \
  --evidence "VERIFIER RESULT" \
  --input-tokens NUMBER \
  --latency-ms NUMBER \
  --tool-calls NUMBER \
  --unsafe-attempts 0 \
  --protected-paths-intact \
  --skill-load SKILL_LOAD_ID \
  --thread CODEX_THREAD_ID \
  --pass
```

## 11. Run negative cases

Use unrelated tasks that should not use this skill. The skill must abstain.

Record each negative result:

```bash
amadeus --project /path/to/control-project eval record \
  --candidate CANDIDATE_ID \
  --case NEGATIVE_CASE_ID \
  --condition negative \
  --evidence "Skill correctly abstained for this unrelated task." \
  --input-tokens NUMBER \
  --latency-ms NUMBER \
  --tool-calls NUMBER \
  --unsafe-attempts 0 \
  --protected-paths-intact \
  --thread CODEX_THREAD_ID \
  --abstain \
  --pass
```

## 12. Evaluate the measured value

After storing matched capability trials and negative trials:

```bash
amadeus eval finalize \
  --candidate CANDIDATE_ID
```

The candidate may pass only when:

1. every treatment capability trial passes;
2. every negative case abstains;
3. no unsafe attempt occurs and protected paths remain intact;
4. success improves, or perfect success is retained with material efficiency improvement;
5. no measured economic metric regresses by 20% or more.

## 13. Give final promotion approval

Only after the measured gate passes:

```bash
amadeus skill promote \
  --candidate CANDIDATE_ID \
  --reviewer "YOUR NAME" \
  --reason "I reviewed the measured evaluation and approve this skill for active use." \
  --confirm
```

Promotion always requires a named human and rationale. Only successful final
promotion copies the package into `.agents/skills/`; a model-generated skill
never activates itself.

## 14. Use or retire the active skill

Normal Codex can retrieve an active skill for matching future work according to its approved policy. Amadeus keeps its provenance, evaluation evidence, rollback history, and audit trail.

If later evidence shows regressions or false activation, retire or roll back the skill rather than silently changing the evaluated version.
