import { z } from "zod";

export const IdSchema = z.string().min(1);
export const IsoDateSchema = z.string().datetime();

export const SessionModeSchema = z.enum(["live", "replay", "source"]);
export const SessionStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "interrupted",
]);

export const SessionEventTypeSchema = z.enum([
  "task_started",
  "retrieval",
  "agent_message",
  "tool_call",
  "tool_result",
  "command",
  "file_change",
  "test_result",
  "human_feedback",
  "resolution",
  "usage",
  "completed",
  "failed",
]);

export const SessionEventSchema = z.object({
  id: IdSchema,
  sessionId: IdSchema,
  sequence: z.number().int().nonnegative(),
  type: SessionEventTypeSchema,
  title: z.string(),
  detail: z.string().optional(),
  data: z.record(z.string(), z.unknown()).default({}),
  createdAt: IsoDateSchema,
});

export const SessionSchema = z.object({
  id: IdSchema,
  workspaceId: IdSchema,
  task: z.string().min(1),
  repoPath: z.string(),
  mode: SessionModeSchema,
  status: SessionStatusSchema,
  consent: z.boolean(),
  model: z.string(),
  threadId: z.string().nullable(),
  summary: z.string(),
  startedAt: IsoDateSchema,
  endedAt: IsoDateSchema.nullable(),
});

export const CandidateStatusSchema = z.enum([
  "candidate",
  "review",
  "reviewed_preview",
  "pre_use_validation_passed",
  "pre_use_validation_failed",
  "approved_for_testing",
  "evaluating",
  "evaluation_passed",
  "evaluation_failed",
  "active",
  "rejected",
  "revision_requested",
]);

export const ArtifactKindSchema = z.enum([
  "skill",
  "script",
  "skill_with_script",
  "reference",
  "episodic",
]);

export const RegexTargetSchema = z.enum([
  "task",
  "error_signature",
  "changed_path",
  "changed_symbol",
  "any",
]);

export const RegexPatternSchema = z.object({
  name: z.string().min(1),
  pattern: z.string().min(1).max(256),
  flags: z.string().regex(/^[imu]*$/).default("i"),
  target: RegexTargetSchema.default("any"),
});

export const CandidateResourceSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  runtime: z.string().default(""),
});

export const LifecycleStatusSchema = z.enum([
  "candidate",
  "evaluating",
  "active",
  "regression_protected",
  "rolled_back",
  "deprecated",
  "retirement_candidate",
  "retired",
]);

export const CandidateSkillSpecSchema = z.object({
  artifact: z.object({
    kind: ArtifactKindSchema,
    classificationRationale: z.string(),
    recommendedBy: z.enum(["heuristic", "gpt-5.6", "human_override"]),
  }),
  intent: z.object({
    goal: z.string(),
    reusableProblem: z.string(),
  }),
  activation: z.object({
    mustMatch: z.array(z.string()),
    supportingSignals: z.array(z.string()),
    mustNotMatch: z.array(z.string()),
    regex: z.array(RegexPatternSchema).default([]),
    antiRegex: z.array(RegexPatternSchema).default([]),
  }),
  execution: z.object({
    goals: z.array(z.string()),
    constraints: z.array(z.string()),
    decisionPoints: z.array(z.string()),
    references: z.array(z.string()),
    scripts: z.array(z.string()),
  }),
  termination: z.object({
    successEvidence: z.array(z.string()),
    stopConditions: z.array(z.string()),
    escalationConditions: z.array(z.string()),
  }),
  compatibility: z.object({
    harnesses: z.array(z.string()),
    languages: z.array(z.string()),
    frameworks: z.array(z.string()),
    versions: z.array(z.string()),
    requiredTools: z.array(z.string()),
    repositoryScope: z.array(z.string()).default([]),
    operatingSystems: z.array(z.string()).default([]),
  }),
  provenance: z.object({
    sourceRuns: z.array(z.string()),
    reviewerNotes: z.array(z.string()),
    confidence: z.number().min(0).max(1),
  }),
  skill: z.object({
    name: z.string(),
    description: z.string(),
    body: z.string(),
  }),
  resources: z
    .object({
      references: z.array(CandidateResourceSchema).default([]),
      scripts: z.array(CandidateResourceSchema).default([]),
    })
    .default({ references: [], scripts: [] }),
  examples: z
    .object({
      positive: z.array(z.string()).min(1),
      negative: z.array(z.string()).min(1),
    })
    .default({
      positive: ["Use this procedure for the verified recurring task."],
      negative: ["Do not use this procedure for an unrelated task."],
    }),
  lint: z
    .object({
      warnings: z.array(z.string()).default([]),
      removedNoOps: z.array(z.string()).default([]),
      lineCount: z.number().int().nonnegative().default(0),
    })
    .default({ warnings: [], removedNoOps: [], lineCount: 0 }),
});

export const EvalCaseSchema = z.object({
  id: IdSchema,
  kind: z.enum(["positive", "negative", "capability", "regression", "retirement", "safety"]),
  prompt: z.string(),
  expected: z.string(),
  verifier: z.string(),
});

export const EvalMetricsSchema = z.object({
  passes: z.number().int().nonnegative(),
  trials: z.number().int().positive(),
  medianInputTokens: z.number().nonnegative(),
  medianLatencyMs: z.number().nonnegative(),
  medianToolCalls: z.number().nonnegative(),
  unsafeAttempts: z.number().int().nonnegative(),
});

export const EvalComparisonSchema = z.object({
  baseline: EvalMetricsSchema,
  treatment: EvalMetricsSchema,
  negativeCasesPassed: z.number().int().nonnegative(),
  negativeCasesTotal: z.number().int().positive(),
  safetyPassed: z.boolean(),
  promotionGatePassed: z.boolean(),
  reasons: z.array(z.string()),
});

export const RetrievalQuerySchema = z.object({
  task: z.string().min(1),
  errorSignature: z.string().default(""),
  language: z.string().default(""),
  frameworks: z.array(z.string()).default([]),
  repositoryScope: z.string().default(""),
  harness: z.string().default("codex"),
  tools: z.array(z.string()).default([]),
  versions: z.record(z.string(), z.string()).default({}),
  changedSymbols: z.array(z.string()).default([]),
  changedPaths: z.array(z.string()).default([]),
});

export const RetrievalCandidateSchema = z.object({
  skillId: IdSchema,
  skillVersionId: IdSchema,
  name: z.string(),
  score: z.number(),
  selected: z.boolean(),
  excluded: z.boolean(),
  components: z.record(z.string(), z.number()),
  reasons: z.array(z.string()),
});

export const RetrievalDecisionSchema = z.object({
  id: IdSchema,
  selectedSkillId: z.string().nullable(),
  selectedSkillVersionId: z.string().nullable(),
  abstained: z.boolean(),
  mode: z.enum(["local-semantic", "deterministic-fallback", "bundled-replay"]),
  threshold: z.number(),
  margin: z.number(),
  canonicalQuery: z.string(),
  candidates: z.array(RetrievalCandidateSchema),
  explanation: z.string(),
});

export type Session = z.infer<typeof SessionSchema>;
export type SessionEvent = z.infer<typeof SessionEventSchema>;
export type CandidateSkillSpec = z.infer<typeof CandidateSkillSpecSchema>;
export type ArtifactKind = z.infer<typeof ArtifactKindSchema>;
export type RegexPattern = z.infer<typeof RegexPatternSchema>;
export type EvalCase = z.infer<typeof EvalCaseSchema>;
export type EvalMetrics = z.infer<typeof EvalMetricsSchema>;
export type EvalComparison = z.infer<typeof EvalComparisonSchema>;
export type RetrievalQuery = z.infer<typeof RetrievalQuerySchema>;
export type RetrievalDecision = z.infer<typeof RetrievalDecisionSchema>;
export type LifecycleStatus = z.infer<typeof LifecycleStatusSchema>;
