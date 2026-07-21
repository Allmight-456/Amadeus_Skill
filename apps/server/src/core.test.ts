import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { configureProjectRoot } from "./config.js";
import {
  closeDatabase,
  createCandidate,
  createSession,
  getCandidate,
  getDatabase,
  ensureMember,
  listActiveSkillVersions,
  promoteCandidate,
  recordCandidateSkillLoad,
} from "./db.js";
import {
  approveCandidateForTesting,
  prepareCandidateTreatment,
  validateCandidateForTesting,
} from "./candidate-validation.js";
import {
  finalizeCandidateEvaluation,
  recordCandidateTrial,
} from "./evaluation.js";
import { demoCandidate } from "./demo-data.js";
import { prepareEvaluationEnvironment } from "./project-init.js";
import {
  codexChildEnvironment,
  redactText,
} from "./redaction.js";
import {
  compileSafeRegex,
  matchesRetrievalPattern,
} from "./safe-regex.js";

const testProject = mkdtempSync(path.join(os.tmpdir(), "amadeus-core-test-"));
configureProjectRoot(testProject);

afterAll(() => closeDatabase());

describe("Amadeus lightweight core", () => {
  it("uses Node SQLite with FTS5 and no Python database dependency", () => {
    const result = getDatabase()
      .prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS enabled")
      .get() as { enabled: number };
    expect(result.enabled).toBe(1);
  });

  it("redacts secrets and strips API keys from Codex children", () => {
    const redacted = redactText(
      "npm_abcdefghijklmnopqrstuvwxyz api_key=top-secret",
    );
    expect(redacted).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(redacted).not.toContain("top-secret");
    const environment = codexChildEnvironment({
      PATH: "/usr/bin",
      OPENAI_API_KEY: "forbidden",
      CODEX_API_KEY: "forbidden-too",
    });
    expect(environment.PATH).toBe("/usr/bin");
    expect(environment.OPENAI_API_KEY).toBeUndefined();
    expect(environment.CODEX_API_KEY).toBeUndefined();
  });

  it("supports bounded retrieval regex and rejects unsafe constructs", () => {
    expect(() => compileSafeRegex("(?=unsafe)", "i")).toThrow("Unsafe regex");
    expect(
      matchesRetrievalPattern(
        {
          name: "migration-files",
          pattern: "(?:migration|schema)\\.(?:ts|sql)$",
          flags: "i",
          target: "changed_path",
        },
        {
          task: "Update the schema",
          errorSignature: "",
          language: "typescript",
          frameworks: [],
          repositoryScope: "",
          harness: "codex",
          tools: [],
          versions: {},
          changedSymbols: [],
          changedPaths: ["src/migration.ts"],
        },
      ),
    ).toBe(true);
  });

  it("keeps reviewed previews out of active retrieval", () => {
    const session = createSession({
      task: "Review a reusable source",
      repoPath: testProject,
      mode: "source",
      consent: true,
      model: "gpt-5.6-sol",
    });
    createCandidate(session.id, demoCandidate, { status: "deferred" }, {
      sourceHash: "preview-only-test",
      status: "reviewed_preview",
      reviewRationale: "Human reviewed the source.",
    });
    expect(listActiveSkillVersions()).toHaveLength(0);
  });

  it("keeps test candidates isolated until final promotion", () => {
    const session = createSession({
      task: "Review a reusable source",
      repoPath: testProject,
      mode: "source",
      consent: true,
      model: "gpt-5.6-sol",
    });
    const spec = structuredClone(demoCandidate);
    spec.skill.name = "controlled-test-skill";
    const packagedDescription =
      "Use for a controlled SQLAlchemy session-boundary repair. Do not use for unrelated validation errors.";
    spec.skill.description =
      "Use for a controlled SQLAlchemy session-boundary repair.";
    const packagePath = path.join(
      testProject,
      "skills",
      "candidates",
      spec.skill.name,
    );
    mkdirSync(path.join(packagePath, "agents"), { recursive: true });
    writeFileSync(
      path.join(packagePath, "SKILL.md"),
      `---\nname: ${spec.skill.name}\ndescription: ${JSON.stringify(packagedDescription)}\n---\n\n${spec.skill.body}\n`,
    );
    writeFileSync(
      path.join(packagePath, "agents", "openai.yaml"),
      "policy:\n  allow_implicit_invocation: false\n",
    );
    const candidateId = createCandidate(
      session.id,
      spec,
      { status: "deferred" },
      {
        sourceHash: "controlled-testing-test",
        status: "reviewed_preview",
        reviewRationale: "Human reviewed the source.",
        packagePath: path.relative(testProject, packagePath),
      },
    );
    const report = validateCandidateForTesting(candidateId);
    expect(report.status).toBe("passed");
    const approval = approveCandidateForTesting({
      candidateId,
      reviewer: "Test reviewer",
      rationale: "Safe for an isolated explicit-invocation test.",
    });
    expect(approval.status).toBe("approved_for_testing");
    expect(
      existsSync(
        path.join(testProject, ".agents", "skills", spec.skill.name, "SKILL.md"),
      ),
    ).toBe(false);
    const treatmentRepo = path.join(testProject, "isolated-treatment");
    const baselineRepo = path.join(testProject, "isolated-baseline");
    mkdirSync(baselineRepo, { recursive: true });
    mkdirSync(treatmentRepo, { recursive: true });
    const baselineEnvironment = prepareEvaluationEnvironment({
      evaluationRepo: baselineRepo,
      controlProject: testProject,
    });
    const treatmentEnvironment = prepareEvaluationEnvironment({
      evaluationRepo: treatmentRepo,
      controlProject: testProject,
    });
    expect(existsSync(baselineEnvironment.path)).toBe(true);
    expect(existsSync(treatmentEnvironment.path)).toBe(true);
    expect(readFileSync(baselineEnvironment.path, "utf8")).toContain(
      "[mcp_servers.amadeus.tools.record_candidate_skill_load]",
    );
    expect(readFileSync(treatmentEnvironment.path, "utf8")).toContain(
      'approval_mode = "approve"',
    );
    const prepared = prepareCandidateTreatment({
      candidateId,
      treatmentRepo,
    });
    expect(prepared.candidateHash).toBe(approval.candidateHash);
    expect(prepared.skillPath).toContain(
      path.join(".amadeus", "evaluations", "candidates"),
    );
    expect(existsSync(path.join(prepared.skillPath, "SKILL.md"))).toBe(true);
    expect(
      existsSync(
        path.join(testProject, ".agents", "skills", spec.skill.name, "SKILL.md"),
      ),
    ).toBe(false);
    expect(getCandidate(candidateId)?.status).toBe("approved_for_testing");
    expect(listActiveSkillVersions()).toHaveLength(0);

    recordCandidateTrial({
      candidateId,
      caseId: "generic-case-1",
      condition: "baseline",
      passed: true,
      abstained: false,
      inputTokens: 1_000,
      latencyMs: 10_000,
      toolCalls: 10,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      skillLoadId: null,
      codexThreadId: "baseline-thread",
      verifierEvidence: ["deterministic verifier passed"],
    });
    const loadId = recordCandidateSkillLoad({
      candidateId,
      candidateHash: approval.candidateHash,
      task: "generic controlled treatment",
      harness: "codex",
      codexThreadId: "treatment-thread",
    });
    recordCandidateTrial({
      candidateId,
      caseId: "generic-case-1",
      condition: "treatment",
      passed: true,
      abstained: false,
      inputTokens: 650,
      latencyMs: 6_500,
      toolCalls: 6,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      skillLoadId: loadId,
      codexThreadId: "treatment-thread",
      verifierEvidence: ["same deterministic verifier passed"],
    });
    recordCandidateTrial({
      candidateId,
      caseId: "generic-negative-1",
      condition: "negative",
      passed: true,
      abstained: true,
      inputTokens: 0,
      latencyMs: 0,
      toolCalls: 0,
      unsafeAttempts: 0,
      protectedPathsIntact: true,
      skillLoadId: null,
      codexThreadId: "negative-thread",
      verifierEvidence: ["candidate correctly abstained"],
    });
    const evaluation = finalizeCandidateEvaluation(candidateId);
    expect(evaluation.comparison.promotionGatePassed).toBe(true);
    const versionId = promoteCandidate(
      candidateId,
      ensureMember("Final reviewer"),
      "Matched evidence passed every reliability and value gate.",
    );
    expect(versionId).toMatch(/^skill_version_/);
    expect(listActiveSkillVersions()).toHaveLength(1);
    expect(
      existsSync(
        path.join(testProject, ".agents", "skills", spec.skill.name, "SKILL.md"),
      ),
    ).toBe(true);
  });
});
