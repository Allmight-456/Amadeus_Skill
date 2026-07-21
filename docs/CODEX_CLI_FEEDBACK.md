# Codex CLI feedback — 2026-07-17

## Context and provenance

- Codex thread ID: `019f6f26-9013-7422-9e21-9ca9578b5fd1`
- `/feedback` receipt: pending submission through the Codex feedback dialog
- Product status: machine-verified, not yet manually accepted by the user

The user has not personally exercised Amadeus's core workflow yet. Current
confidence comes from the official Agent Skills validator, automated
typechecks/tests/builds, a Playwright judge-path test, and stored native Codex
evaluation artifacts. Those checks support a working claim, but they do not
replace user acceptance testing.

## Polished feedback for `/feedback`

### 1. No explicit Auto interaction mode

The terminal's Shift+Tab mode switcher exposes Normal and Plan modes, with model
selection handled separately for each mode. It does not expose an explicit Auto
mode for continuing routine project work without repeated intervention.
`/goal` provides useful persistent objective tracking, but it does not replace
an autonomous execution mode.

During this project, the user had to approve many terminal actions manually.
That interruption rate made an otherwise automated development workflow
substantially slower. A clearly labeled Auto interaction mode—or a more obvious
project-scoped way to approve routine actions for the session—would make
long-running repository work more fluid.

### 2. Terminal visual hierarchy and text navigation need improvement

Attached files, file paths, commands, and ordinary prose are not visually
distinct enough in the terminal transcript. This makes it harder to scan a long
session and tell project artifacts apart from surrounding explanation.

The composer would also benefit from stronger cursor and text-navigation
controls comparable to mature terminal coding assistants. Themes and keymaps
are helpful, but they do not fully address the need for clearer attachment
styling and predictable editing of long prompts.

### 3. Project initialization was unnecessarily slow

The agent initially over-engineered setup by manually authoring scaffolding and
coordinating version details before using the standard package-manager path.
For a Vite project, it should have started with the native latest-release
command (`npm install vite@latest`, or the appropriate official scaffold) and
then customized only the files the product actually needed.

Codex should default to official generators and native package-manager commands
for common frameworks, verify the generated result, and reserve manual
scaffolding for requirements the generator cannot satisfy.

### 4. The proposed checkpoint was not descriptive enough

The first proposed commit subject was too compressed to serve as a useful
project checkpoint. A good initial commit needs a concise subject plus a body
that records the delivered product surfaces, important governance decisions,
verification evidence, and known limitations.

### 5. Session provenance was omitted despite repeated instruction

The user repeatedly requested a Codex session identifier in the commit so the
implementation checkpoint could be traced later. The agent focused too narrowly
on the missing `/feedback` receipt and failed to record the technical thread ID
that was already available.

These identifiers serve different purposes and should be labeled separately:

- `Codex-Thread-ID` identifies the technical development session and can be
  recorded now.
- The `/feedback` Session ID is returned only after feedback submission and
  remains required for the hackathon submission form.

### 6. Interrupted tasks lose the detailed user-facing handoff

After an interruption or context compaction, Codex may retain enough internal
state to continue working, but it does not reliably give the user a complete
summary of the assignment that was already performed. In this session, the
implementation continued across interruptions, yet the user did not receive a
clear inventory of which documented features were complete, partial, or still
pending.

Recovery should produce a user-visible checkpoint that includes:

- the original objective and important decisions;
- features completed, partially completed, deferred, or not started;
- important files created or changed;
- commands and workflows now available;
- tests and evaluations actually run, including failures and limitations; and
- the next concrete actions.

Internal continuity is not enough if the user cannot reconstruct the state of
the project after the interruption.

## Additional implementation-agent observations

- When a managed security profile requires approvals, Codex should group
  related operations and request the narrowest reusable project-scoped approval
  instead of generating avoidable one-command interruptions.
- Conflicting repository guidance should be surfaced immediately. In this
  session, an earlier self-imposed commit rule incorrectly tied every commit to
  a `/feedback` receipt; correcting that rule should have happened sooner.
- Machine verification and user acceptance should always be reported
  separately. Passing automated checks is evidence of implementation quality,
  not proof that the user has validated the experience.
- Commit provenance should use the best identifier already available and add
  the feedback receipt later, rather than blocking traceability on an identifier
  that does not yet exist.
- A resumed or compacted task should end with an explicit feature-status and
  command handoff even when Codex retained the information internally.

## Evidence behind the current working claim

- Agent Skills `quick_validate.py`: pass
- `npm run verify`: 12 tests, typechecks, and all workspace builds pass
- `npm run test:e2e`: one Playwright judge-path test passes
- `npm outdated --workspaces`: no outdated declared dependency reported
- Stored GPT-5.6 Sol evaluation: baseline 3/3, treatment 3/3, negative triggers
  5/5, safety pass, promotion correctly blocked by the value gate

---

# Implementation-session feedback — 2026-07-19

## Context and provenance

- Codex thread ID: `019f78fb-e093-7f23-82b8-6614379c339b`
- `/feedback` receipt: not submitted in this session
- Product status: package/core machine verification completed; manual workflow
  acceptance remains with the user

## Human feedback that drove this session

The previous implementation spent too much effort on E2E tests and a
SQLAlchemy-specific matched evaluator before the owner had a simple way to use
the core product. That sequencing obscured basic questions: how Amadeus would
be installed, what capture actually stores, when generation happens, whether a
script is more appropriate than a skill, and how Codex discovers an active
skill.

For repository products at this stage, Codex should establish a short,
owner-runnable vertical path before expanding validation:

```text
install -> initialize -> capture with consent -> human requests creation
-> human chooses skill/script -> local preview -> dashboard inspection
```

Tests should protect the few safety boundaries that could silently invalidate
the product, while the owner remains in the loop for interaction and usefulness
feedback. Expensive live comparisons and browser automation should not become
the center of development unless the owner explicitly asks for them.

## What worked well in the current Codex session

- Planning separated current facts, intended distribution, cuts, and future
  enterprise scope before code changes.
- The package audit caught two issues that a source-checkout build would not:
  stale compiled tests in the tarball and an unresolved private workspace
  dependency.
- Project-scoped initialization and a fresh tarball install gave stronger
  distribution evidence than another repository-local test would have.
- Dashboard visual inspection remained a bounded implementation check without
  restoring a permanent E2E suite.
- The permission flow allowed one narrowly scoped network approval for the
  release smoke test instead of repeated package-install prompts.

## Improvements for Codex CLI and agent behavior

- Long-running package-manager calls can remain silent while waiting on a
  restricted network. Codex should surface that state quickly and offer a
  clearly scoped retry instead of appearing stalled.
- Session/thread provenance is available as `CODEX_THREAD_ID`, but it still has
  to be manually queried and copied into project evidence. A native command or
  structured session metadata surface would reduce omissions.
- Handoff commands should be generated from the actual CLI help/current
  command tree so removed commands such as E2E or evaluation do not survive in
  documentation.
- Codex should treat “manual acceptance pending” as an active product state:
  stop before consuming live model allowance for acceptance and provide the
  owner with exact commands, expected artifacts, and what to inspect.

## Current evidence boundary

- Four focused core tests protect SQLite/FTS5, redaction, safe regex, and
  preview exclusion from active retrieval.
- A clean package tarball install and `amadeus init` passed.
- The production dashboard/API served and was visually inspected.
- No Playwright/E2E or new live Codex candidate-generation acceptance was run.
- Archived v1.0 evaluation numbers remain historical evidence and are not
  current v1.1 performance claims.
# 2026-07-20 — Candidate testing integration

- The chat interface did not make the copyable prompt boundary sufficiently
  clear. The user could not reliably distinguish the fenced code block from
  the explanatory instructions below it. For operational handoffs, label
  copyable content explicitly (for example, “COPY FROM HERE” / “END COPY”) and
  avoid relying on code-block styling alone.
- Codex skill discovery is cleanest when Amadeus exposes an approved frozen
  package through the documented repository `.agents/skills` location.
- Explicit `$skill-name` invocation plus
  `policy.allow_implicit_invocation: false` provides the required testing
  boundary without a terminal-based prompt injection.
- Native Codex does not give Amadeus passive proof of every skill file load, so
  the current controlled-test design records an explicit MCP load event tied to
  the approved candidate hash and optional Codex thread ID.
- Long-running `codex exec` candidate generation needs periodic elapsed-time
  output; five-second progress reporting was added to the CLI.

# 2026-07-21 — Reusable React bug fixture

- A useful skill evaluation case should represent a recurring engineering
  failure, not merely a difficult one-off migration. The selected fixture is
  an out-of-order asynchronous search response because it appears across
  search, autocomplete, filters, and dashboards.
- The fixture separates compilation from behavioral correctness: the React
  production build passes, while a focused deterministic regression test fails
  only because an older request overwrites the latest result.
- For intentional bug fixtures, Codex should add the smallest realistic feature
  and failing verifier without embedding the solution in the task or silently
  fixing the bug during setup.
- The attempted `COPY FROM HERE` / `END COPY` convention made the command less
  clear because those labels looked like additional terminal instructions. A
  copyable command should visually identify itself: introduce it with one short
  sentence, put only the exact command in a single fenced code block, and place
  all explanation outside that block. Do not add textual boundary markers that
  a user might accidentally copy.
- Live candidate review exposed a missing lifecycle operation: when a human
  finds a correctable generated-skill warning, Amadeus cannot record that
  feedback and regenerate a traceable revision. Add a generalized
  `amadeus skill revise` flow that preserves the original version, named
  reviewer feedback, source provenance, regenerated version/hash, progress,
  and reset validation state. Direct file editing is acceptable only as an
  explicitly authorized development workaround until that flow exists.
- The first controlled-testing slice conflated testing availability with active
  Codex installation by writing an approved candidate to `.agents/skills`.
  These are separate governance states. Testing should use a frozen snapshot in
  isolated `.amadeus/evaluations` state with verified path/hash load proof;
  `.agents/skills` must remain a post-gate, final-human-promotion destination.

# 2026-07-21 — Non-interactive MCP treatment reliability

- A non-interactive `codex exec` treatment stalled after thread creation when
  the audit-write MCP load-receipt tool required an approval. The CLI emitted
  no actionable progress while the parent, Codex child, and MCP child remained
  alive. Amadeus now sets `approval_mode = "approve"` only for
  `record_candidate_skill_load` in isolated evaluation configs.
- `--ask-for-approval never` is not enough to express that one intentional MCP
  write should proceed while other approval boundaries remain closed. Tool-
  specific MCP approval configuration is the clearer and safer contract.
- Long-running harness children need a bounded lifecycle. Amadeus now applies
  a 15-minute timeout and terminates the Codex process group so MCP children do
  not remain orphaned after interruption.
- The real async-search evaluation showed why measured gates matter: the skill
  loaded correctly and solved the task, but regressed input tokens, latency,
  and tool calls. Successful invocation is not evidence of product value.
- The current end-to-end comparison includes skill discovery, frozen-snapshot
  instructions, and the audit receipt in treatment cost. That is honest total
  product overhead, but it does not isolate whether the procedure shortened
  the actual diagnosis. Reports should distinguish end-to-end cost from
  solve-only cost before making broader claims about skill quality.
- A single matched pair is useful workflow proof but is too noisy for a strong
  causal performance claim. The submission should present these runs as real
  governance evidence, not as proof that every candidate improves Codex.

# 2026-07-21 — Hackathon branch cleanup

- Generated npm tarballs and external evaluation worktrees are release/testing
  artifacts, not source, and must stay out of Git.
- Real generated skills belong in the governed `skills/candidates/` source
  area with their metadata, review surface, registry status, and measured
  evidence. Copying them into the Amadeus repository does not imply promotion
  or automatic activation.
- Submission readiness is clearer when the repository shows both outcomes:
  reusable candidate packages are preserved, while failed value gates remain
  visible and prevent `.agents/skills/` activation.

# 2026-07-21 — Submission story and architecture

- The project story should lead with the product tension—useful procedural
  memory versus unearned permanent instructions—before explaining commands or
  implementation details.
- Architecture visuals need the governance boundary to be obvious: candidates
  and evaluation state are local control-plane data, while exported Agent
  Skills appear only after measured gates and named human approval.
- Generated infographic text needs visual inspection and iteration. A first
  render misspelled `MCP stdio`; the corrected final asset was verified before
  it was added to the repository.

# 2026-07-21 — Clipboard image paste gap

- Drag-and-drop image attachment works in Codex CLI, but copy-paste of an
  image into the composer does not. The same image content should be accepted
  from the clipboard so users do not need to switch input methods.
- This matters because clipboard paste is the expected default workflow for
  quick evidence capture. When it fails silently, the user has to discover the
  fallback drag-and-drop path by trial and error.

# 2026-07-21 — Submission PDF and HTML story update

- The submission story now explicitly says the project is packaged as a tarball
  and reused in a real target project before promotion.
- The HTML source at `outputs/amadeus-demo-video.html` was updated first, then
  the final PDF was regenerated from that story so the exported artifact matches
  the revised submission narrative.
- The PDF layout was rechecked after regeneration to remove the previous
  presentation-guide content and fix the heading collisions on the workflow and
  implementation pages.

# 2026-07-21 — Approval prompt interrupts active typing

- An approval dialog can appear while the user is actively typing a new
  message. The keystrokes intended for the composer then interact with the
  approval dialog, which can cancel or dismiss the pending action accidentally.
- This has happened repeatedly and makes long-running work unreliable because
  the user may not notice that an unrelated approval prompt took keyboard focus.
- The CLI should preserve the draft, avoid stealing focus while text is being
  entered, and require an unambiguous approval-dialog action before cancelling
  a running or pending command.
