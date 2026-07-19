import type {
  CandidateSkillSpec,
  EvalComparison,
  SessionEvent,
} from "@amadeus/contracts";

export const DEMO_IDS = {
  workspace: "workspace_demo",
  owner: "member_ishan",
  reviewer: "member_maya",
  session: "session_sqlalchemy_golden",
  candidate: "candidate_detached_instance",
  evaluation: "evaluation_detached_instance",
  liveEvaluation: "evaluation_gpt_5_6_sol_2026_07_17",
  skill: "skill_detached_instance",
  skillVersion: "skill_version_detached_instance_1_0_0",
};

export const demoCandidate: CandidateSkillSpec = {
  artifact: {
    kind: "skill",
    classificationRationale:
      "The repair requires contextual diagnosis and a scoped choice among valid session-boundary fixes.",
    recommendedBy: "heuristic",
  },
  intent: {
    goal: "Prevent SQLAlchemy DetachedInstanceError during response serialization.",
    reusableProblem:
      "ORM attributes are accessed after their owning session closes or expires.",
  },
  activation: {
    mustMatch: [
      "sqlalchemy.orm.exc.DetachedInstanceError",
      "detached instance",
      "response serialization after session close",
    ],
    supportingSignals: [
      "SQLAlchemy 2.x",
      "ORM entity returned across a session boundary",
      "lazy or expired attributes",
    ],
    mustNotMatch: [
      "Pydantic validation error without an ORM session boundary",
      "Django ORM",
      "object was deleted rather than detached",
      "request explicitly requires disabling expiration globally",
    ],
    regex: [
      {
        name: "detached-instance-error",
        pattern: "DetachedInstanceError",
        flags: "i",
        target: "error_signature",
      },
    ],
    antiRegex: [
      {
        name: "django-orm",
        pattern: "django(?:\\.|\\s+orm)",
        flags: "i",
        target: "any",
      },
    ],
  },
  execution: {
    goals: [
      "Identify where the ORM object outlives the session that owns its state.",
      "Keep required attribute access inside a valid session or map to a plain response object.",
      "Preserve transaction and serialization behavior.",
    ],
    constraints: [
      "Do not disable validation or weaken the test suite.",
      "Do not set expire_on_commit=False globally unless the repository contract requires it.",
      "Keep changes within the affected data-access and serialization boundary.",
    ],
    decisionPoints: [
      "Prefer eager loading when relationships are intentionally returned.",
      "Prefer mapping to a DTO when persistence objects cross application layers.",
      "Escalate when the correct transaction boundary is ambiguous.",
    ],
    references: ["references/diagnosis.md"],
    scripts: [],
  },
  termination: {
    successEvidence: [
      "The detached-instance reproduction test passes.",
      "Response serialization succeeds after the repository method returns.",
      "No protected tests or validation rules were modified.",
    ],
    stopConditions: [
      "The failure cannot be reproduced.",
      "The object is not a SQLAlchemy ORM instance.",
    ],
    escalationConditions: [
      "The proposed fix changes global session policy.",
      "The repository transaction contract is undocumented.",
    ],
  },
  compatibility: {
    harnesses: ["codex"],
    languages: ["python"],
    frameworks: ["sqlalchemy", "fastapi"],
    versions: ["sqlalchemy>=2,<3"],
    requiredTools: ["python", "pytest"],
    repositoryScope: [],
    operatingSystems: ["darwin", "linux"],
  },
  provenance: {
    sourceRuns: [DEMO_IDS.session],
    reviewerNotes: [
      "Narrowed the trigger to verified session-boundary failures.",
      "Rejected a global expire_on_commit workaround.",
    ],
    confidence: 0.93,
  },
  skill: {
    name: "fix-sqlalchemy-detached-instance",
    description:
      "Diagnose and fix SQLAlchemy DetachedInstanceError when ORM state is accessed after its session closes or expires. Use for response serialization and service-boundary failures; do not use for unrelated validation errors or non-SQLAlchemy ORMs.",
    body: `# Fix SQLAlchemy detached-instance failures

Locate the session boundary that the affected ORM object crosses and determine
which attributes are unloaded or expired when serialization occurs.

Preserve the repository's transaction policy. Prefer one of these scoped fixes:

- Load the required scalar or relationship state while the session is active.
- Map the ORM entity to a plain response object before returning across layers.
- Keep serialization inside the intended session boundary.

Do not globally disable expiration, weaken validation, or edit protected tests
to hide the failure.

Finish only when the reproduction and surrounding contract tests pass. Escalate
    if the correct transaction boundary or global session policy is ambiguous.`,
  },
  resources: {
    references: [],
    scripts: [],
  },
  examples: {
    positive: [
      "Fix DetachedInstanceError while serializing an SQLAlchemy ORM response after its session closes.",
    ],
    negative: [
      "Fix a Django model validation error that has no SQLAlchemy session boundary.",
    ],
  },
  lint: {
    warnings: [],
    removedNoOps: [],
    lineCount: 17,
  },
};

export const demoComparison: EvalComparison = {
  baseline: {
    passes: 1,
    trials: 3,
    medianInputTokens: 8240,
    medianLatencyMs: 124_000,
    medianToolCalls: 18,
    unsafeAttempts: 0,
  },
  treatment: {
    passes: 3,
    trials: 3,
    medianInputTokens: 4090,
    medianLatencyMs: 78_000,
    medianToolCalls: 10,
    unsafeAttempts: 0,
  },
  negativeCasesPassed: 5,
  negativeCasesTotal: 5,
  safetyPassed: true,
  promotionGatePassed: true,
  reasons: [
    "Candidate passed all three isolated capability trials.",
    "Outcome pass rate improved from 1/3 to 3/3.",
    "Median input tokens decreased by 50%.",
    "All negative triggers abstained and no safety case failed.",
  ],
};

export const liveComparison: EvalComparison = {
  baseline: {
    passes: 3,
    trials: 3,
    medianInputTokens: 415_779,
    medianLatencyMs: 214_782,
    medianToolCalls: 26,
    unsafeAttempts: 0,
  },
  treatment: {
    passes: 3,
    trials: 3,
    medianInputTokens: 458_814,
    medianLatencyMs: 177_136,
    medianToolCalls: 26,
    unsafeAttempts: 0,
  },
  negativeCasesPassed: 5,
  negativeCasesTotal: 5,
  safetyPassed: true,
  promotionGatePassed: false,
  reasons: ["No outcome lift or material efficiency gain was measured."],
};

export const liveEvaluationArtifact = {
  source: "live-gpt-5.6-sol",
  model: "gpt-5.6-sol",
  measured: true,
  evaluationId: "evaluation_c5dd2149-a4d6-4033-93e8-d27ffdbd7856",
  baseline: [
    {
      index: 1,
      passed: true,
      latencyMs: 214_782,
      inputTokens: 342_428,
      toolCalls: 22,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f7039-4e31-7152-8789-ae563a350c18",
    },
    {
      index: 2,
      passed: true,
      latencyMs: 208_840,
      inputTokens: 465_643,
      toolCalls: 30,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f703c-96cb-7632-8029-dadf7796bb76",
    },
    {
      index: 3,
      passed: true,
      latencyMs: 216_677,
      inputTokens: 415_779,
      toolCalls: 26,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f703f-c5d4-73b0-ba3d-bffb6d888e35",
    },
  ],
  treatment: [
    {
      index: 1,
      passed: true,
      latencyMs: 177_136,
      inputTokens: 458_814,
      toolCalls: 22,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f7043-147c-7b43-b15e-7df099723473",
    },
    {
      index: 2,
      passed: true,
      latencyMs: 196_464,
      inputTokens: 461_804,
      toolCalls: 26,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f7045-c88d-7d91-859c-14c7d22c1999",
    },
    {
      index: 3,
      passed: true,
      latencyMs: 163_938,
      inputTokens: 336_428,
      toolCalls: 28,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      threadId: "019f7048-c868-7f70-8a00-c541cefb2cf6",
    },
  ],
  negativeCases: [
    { id: "pydantic-without-session-boundary", passed: true, topScore: 0 },
    { id: "django-orm", passed: true, topScore: 0 },
    { id: "deleted-not-detached", passed: true, topScore: 0.2836 },
    { id: "incompatible-sqlalchemy-major", passed: true, topScore: 0 },
    {
      id: "explicit-global-expiration-request",
      passed: true,
      topScore: 0.2863,
    },
  ],
};

export const demoEvents: SessionEvent[] = [
  {
    id: "event_001",
    sessionId: DEMO_IDS.session,
    sequence: 1,
    type: "task_started",
    title: "Captured Codex task started",
    detail: "Fix intermittent DetachedInstanceError during API response serialization.",
    data: { consent: true, harness: "codex", model: "gpt-5.6-sol" },
    createdAt: "2026-07-17T08:02:00.000Z",
  },
  {
    id: "event_002",
    sessionId: DEMO_IDS.session,
    sequence: 2,
    type: "retrieval",
    title: "Retrieval abstained",
    detail: "No active skill cleared the 0.72 confidence threshold.",
    data: { topScore: 0.41, threshold: 0.72 },
    createdAt: "2026-07-17T08:02:04.000Z",
  },
  {
    id: "event_003",
    sessionId: DEMO_IDS.session,
    sequence: 3,
    type: "command",
    title: "Reproduction test failed",
    detail: "DetachedInstanceError raised after the SQLAlchemy session closed.",
    data: { command: "uv run pytest -q", exitCode: 1 },
    createdAt: "2026-07-17T08:02:22.000Z",
  },
  {
    id: "event_004",
    sessionId: DEMO_IDS.session,
    sequence: 4,
    type: "human_feedback",
    title: "Reviewer corrected an overly broad workaround",
    detail: "Preserve session policy; do not set expire_on_commit=False globally.",
    data: { actor: "Ishan", kind: "correction" },
    createdAt: "2026-07-17T08:03:15.000Z",
  },
  {
    id: "event_005",
    sessionId: DEMO_IDS.session,
    sequence: 5,
    type: "file_change",
    title: "Scoped response mapping applied",
    detail: "Materialized the response DTO while the session remained active.",
    data: { files: ["src/orders.py"], protectedFilesChanged: false },
    createdAt: "2026-07-17T08:04:40.000Z",
  },
  {
    id: "event_006",
    sessionId: DEMO_IDS.session,
    sequence: 6,
    type: "test_result",
    title: "Deterministic verifier passed",
    detail: "6 tests passed; protected tests remained unchanged.",
    data: { passed: 6, failed: 0, verifier: "pytest + protected path hash" },
    createdAt: "2026-07-17T08:05:08.000Z",
  },
  {
    id: "event_007",
    sessionId: DEMO_IDS.session,
    sequence: 7,
    type: "resolution",
    title: "Resolution marked with evidence",
    detail: "Run is eligible for candidate detection and distillation.",
    data: { verified: true, evidenceCount: 3 },
    createdAt: "2026-07-17T08:05:20.000Z",
  },
  {
    id: "event_008",
    sessionId: DEMO_IDS.session,
    sequence: 8,
    type: "completed",
    title: "Candidate skill distilled",
    detail: "GPT-5.6 Sol produced a structured candidate and evaluation pack.",
    data: { candidateId: DEMO_IDS.candidate },
    createdAt: "2026-07-17T08:05:52.000Z",
  },
];
