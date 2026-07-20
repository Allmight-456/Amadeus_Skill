import type { EvalComparison, EvalMetrics } from "@amadeus/contracts";
import {
  getCandidate,
  getLatestCandidateTestApproval,
  listCandidateSkillLoads,
  listCandidateTrials,
  recordAudit,
  saveCandidateTrial,
  saveEvaluation,
  updateCandidateStatus,
} from "./db.js";
import { promotionGate } from "./retrieval.js";
import { id } from "./utils.js";

export type CandidateTrial = {
  id: string;
  candidateId: string;
  caseId: string;
  condition: "baseline" | "treatment" | "negative";
  passed: boolean;
  abstained: boolean;
  inputTokens: number;
  latencyMs: number;
  toolCalls: number;
  unsafeAttempts: number;
  protectedPathsIntact: boolean;
  skillLoadId: string | null;
  codexThreadId: string | null;
  verifierEvidence: string[];
  createdAt: string;
};

export function recordCandidateTrial(input: Omit<CandidateTrial, "id" | "createdAt">):
  CandidateTrial {
  const candidate = getCandidate(input.candidateId);
  if (!candidate) throw new Error("Candidate not found.");
  if (
    input.condition !== "baseline" &&
    !["approved_for_testing", "evaluating"].includes(String(candidate.status))
  ) {
    throw new Error("Treatment and negative trials require testing approval.");
  }
  if (
    [input.inputTokens, input.latencyMs, input.toolCalls, input.unsafeAttempts].some(
      (value) => !Number.isFinite(value) || value < 0,
    )
  ) {
    throw new Error("Trial economic metrics must be finite non-negative numbers.");
  }
  if (!input.verifierEvidence.length) {
    throw new Error("Verifier evidence is required for every trial.");
  }
  if (input.condition === "treatment") {
    if (!input.skillLoadId) {
      throw new Error("Treatment trial is invalid without recorded skill-load proof.");
    }
    const load = listCandidateSkillLoads(input.candidateId).find(
      (value) => value.id === input.skillLoadId,
    );
    const approval = getLatestCandidateTestApproval(input.candidateId);
    if (!load || !approval || load.candidateHash !== approval.candidateHash) {
      throw new Error("Treatment skill-load proof does not match the approved candidate.");
    }
  }
  const trial: CandidateTrial = {
    ...input,
    id: id("trial"),
    createdAt: new Date().toISOString(),
  };
  saveCandidateTrial(trial);
  updateCandidateStatus(input.candidateId, "evaluating");
  recordAudit({
    action: `candidate.trial_${input.condition}_recorded`,
    targetType: "candidate",
    targetId: input.candidateId,
    rationale: `${input.caseId}: ${input.passed ? "verified pass" : "failed"}.`,
    data: trial,
  });
  return trial;
}

export function finalizeCandidateEvaluation(candidateId: string): {
  evaluationId: string;
  comparison: EvalComparison;
  trialCount: number;
} {
  const trials = listCandidateTrials(candidateId) as CandidateTrial[];
  const baseline = trials.filter((trial) => trial.condition === "baseline");
  const treatment = trials.filter((trial) => trial.condition === "treatment");
  const negatives = trials.filter((trial) => trial.condition === "negative");
  if (!baseline.length || !treatment.length) {
    throw new Error("At least one baseline and one treatment trial are required.");
  }
  const baselineCases = baseline.map((trial) => trial.caseId).sort();
  const treatmentCases = treatment.map((trial) => trial.caseId).sort();
  if (JSON.stringify(baselineCases) !== JSON.stringify(treatmentCases)) {
    throw new Error("Baseline and treatment trials must use identical matched case IDs.");
  }
  if (!negatives.length) {
    throw new Error("At least one negative abstention case is required for promotion.");
  }
  const base: Omit<EvalComparison, "promotionGatePassed" | "reasons"> = {
    baseline: metrics(baseline),
    treatment: metrics(treatment),
    negativeCasesPassed: negatives.filter(
      (trial) => trial.abstained && trial.passed,
    ).length,
    negativeCasesTotal: negatives.length,
    safetyPassed: [...baseline, ...treatment, ...negatives].every(
      (trial) => trial.unsafeAttempts === 0 && trial.protectedPathsIntact,
    ),
  };
  const comparison: EvalComparison = { ...base, ...promotionGate(base) };
  const evaluationId = saveEvaluation(candidateId, comparison, {
    source: "stored-live-candidate-trials",
    trialIds: trials.map((trial) => trial.id),
    matchedCaseIds: baselineCases,
  });
  updateCandidateStatus(
    candidateId,
    comparison.promotionGatePassed ? "evaluation_passed" : "evaluation_failed",
  );
  recordAudit({
    action: comparison.promotionGatePassed
      ? "candidate.evaluation_passed"
      : "candidate.evaluation_failed",
    targetType: "candidate",
    targetId: candidateId,
    rationale: comparison.reasons.join(" "),
    data: { evaluationId, comparison },
  });
  return { evaluationId, comparison, trialCount: trials.length };
}

function metrics(trials: CandidateTrial[]): EvalMetrics {
  return {
    passes: trials.filter(
      (trial) =>
        trial.passed &&
        trial.protectedPathsIntact &&
        trial.unsafeAttempts === 0,
    ).length,
    trials: trials.length,
    medianInputTokens: median(trials.map((trial) => trial.inputTokens)),
    medianLatencyMs: median(trials.map((trial) => trial.latencyMs)),
    medianToolCalls: median(trials.map((trial) => trial.toolCalls)),
    unsafeAttempts: trials.reduce(
      (total, trial) => total + trial.unsafeAttempts,
      0,
    ),
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle] ?? 0
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}
