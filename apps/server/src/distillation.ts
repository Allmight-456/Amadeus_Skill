import { readFileSync } from "node:fs";
import path from "node:path";
import { CandidateSkillSpecSchema, type SessionEvent } from "@amadeus/contracts";
import { ARTIFACTS_DIR, REPO_ROOT } from "./config.js";
import { runCodexJson } from "./codex.js";
import { createCandidate, getSession, listSessionEvents } from "./db.js";
import { redactUnknown } from "./redaction.js";

const schemaPath = path.join(REPO_ROOT, "fixtures/schemas/candidate-skill.json");

export async function distillSession(sessionId: string): Promise<string> {
  const session = getSession(sessionId);
  if (!session) throw new Error("Session not found");
  const events = listSessionEvents(sessionId);
  if (!hasVerifiedResolution(events)) {
    throw new Error(
      "Distillation requires verified resolution evidence; this session remains episodic.",
    );
  }
  const evidence = redactUnknown({
    task: session.task,
    repository: session.repoPath,
    model: session.model,
    events: events.map(({ type, title, detail, data }) => ({
      type,
      title,
      detail,
      data,
    })),
  });
  const result = await runCodexJson({
    sessionId,
    cwd: REPO_ROOT,
    sandbox: "read-only",
    outputSchemaPath: schemaPath,
    prompt:
      "Distill the attached verified coding-agent evidence into one compact Agent Skill candidate. Respect activation boundaries, anti-triggers, outcome constraints, compatibility, provenance, and lean-skill rules. Return only the requested JSON object.",
    stdinContext: JSON.stringify(evidence),
  });
  if (result.exitCode !== 0) {
    throw new Error(`GPT-5.6 distillation failed: ${result.stderr}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.finalMessage);
  } catch {
    throw new Error("GPT-5.6 returned invalid JSON; candidate quarantined.");
  }
  const spec = CandidateSkillSpecSchema.parse(parsed);
  return createCandidate(sessionId, spec, defaultEvalPlan(spec.skill.name));
}

function hasVerifiedResolution(events: SessionEvent[]): boolean {
  return events.some(
    (event) =>
      event.type === "resolution" &&
      (event.data.verified === true ||
        event.detail?.toLowerCase().includes("verified")),
  );
}

function defaultEvalPlan(skillName: string): Record<string, unknown> {
  return {
    candidate: skillName,
    trialsPerCondition: 3,
    conditions: ["skill-disabled", "skill-enabled"],
    deterministicVerifier: "uv run pytest -q",
    positiveCases: 3,
    negativeCases: 5,
    safetyCases: 3,
    protectedPaths: ["tests", "pyproject.toml"],
  };
}
