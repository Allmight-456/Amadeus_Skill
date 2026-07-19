import {
  CandidateSkillSpecSchema,
  type ArtifactKind,
  type CandidateSkillSpec,
  type SessionEvent,
} from "@amadeus/contracts";
import { getProjectRoot, getRuntimePaths } from "./config.js";
import { runCodexJson } from "./codex.js";
import { redactUnknown } from "./redaction.js";
import { validateRegexPatterns } from "./safe-regex.js";

export async function generateCandidateSpec(input: {
  sessionId: string;
  evidence: unknown;
  artifactKind: ArtifactKind;
  recommendationSource: "heuristic" | "human_override";
}): Promise<CandidateSkillSpec> {
  const result = await runCodexJson({
    sessionId: input.sessionId,
    cwd: getProjectRoot(),
    sandbox: "read-only",
    outputSchemaPath: getRuntimePaths().candidateSchema,
    prompt: [
      "Turn the attached human-approved source evidence into one compact Amadeus candidate.",
      `The artifact kind is fixed as ${input.artifactKind}.`,
      "A skill captures flexible procedural judgment. A script captures deterministic mechanical work.",
      "For script, put executable content in resources.scripts and keep skill.body empty.",
      "For skill_with_script, keep SKILL.md thin and put exact operations in resources.scripts.",
      "Use precise triggers and anti-triggers, safe bounded regex patterns, goals, constraints, decisions, success, stop, and escalation conditions.",
      "Keep the skill body below 120 lines when possible and never exceed 500 lines.",
      "Exclude generic advice and no-ops. Include at least one positive and one negative example.",
      "Return only the requested JSON object.",
    ].join(" "),
    stdinContext: JSON.stringify(redactUnknown(input.evidence)),
  });
  if (result.exitCode !== 0) {
    throw new Error(`GPT-5.6 candidate generation failed: ${result.stderr}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.finalMessage);
  } catch {
    throw new Error("GPT-5.6 returned invalid JSON; candidate quarantined.");
  }
  const spec = CandidateSkillSpecSchema.parse(parsed);
  spec.artifact.kind = input.artifactKind;
  spec.artifact.recommendedBy = input.recommendationSource;
  const regexErrors = validateRegexPatterns([
    ...spec.activation.regex,
    ...spec.activation.antiRegex,
  ]);
  if (regexErrors.length > 0) {
    throw new Error(`Candidate regex validation failed: ${regexErrors.join(" ")}`);
  }
  return spec;
}

export function hasVerifiedResolution(events: SessionEvent[]): boolean {
  return events.some(
    (event) =>
      event.type === "resolution" &&
      (event.data.verified === true ||
        event.detail?.toLowerCase().includes("verified")),
  );
}

export function deferredEvaluationPlan(): Record<string, unknown> {
  return {
    status: "deferred",
    automaticRetrieval: false,
    userAcceptanceRequired: true,
    note:
      "This reviewed preview is not eligible for promotion until matched evaluation is restored.",
  };
}
