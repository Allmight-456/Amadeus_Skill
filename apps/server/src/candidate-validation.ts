import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parse, stringify } from "yaml";
import type { CandidateSkillSpec } from "@amadeus/contracts";
import { getProjectRoot } from "./config.js";
import {
  createCandidateTestApproval,
  createCandidateValidation,
  ensureMember,
  getCandidate,
  getLatestCandidateTestApproval,
  getLatestCandidateValidation,
  recordAudit,
  updateCandidateStatus,
} from "./db.js";
import { compileSafeRegex } from "./safe-regex.js";
import { stableHash } from "./utils.js";

export type ValidationCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type CandidateValidationReport = {
  candidateId: string;
  candidateHash: string;
  status: "passed" | "failed";
  checks: ValidationCheck[];
  validatedAt: string;
};

export function validateCandidateForTesting(
  candidateId: string,
): CandidateValidationReport {
  const candidate = requireCandidate(candidateId);
  const spec = candidate.spec as CandidateSkillSpec;
  const packagePath = String(candidate.packagePath ?? "");
  const absolutePackage = path.resolve(getProjectRoot(), packagePath);
  const skillPath = path.join(absolutePackage, "SKILL.md");
  const metadataPath = path.join(absolutePackage, "agents", "openai.yaml");
  const checks: ValidationCheck[] = [];
  const add = (
    id: string,
    label: string,
    passed: boolean,
    detail: string,
  ) => checks.push({ id, label, passed, detail });

  add(
    "artifact_kind",
    "Artifact is a Codex skill",
    ["skill", "skill_with_script"].includes(String(candidate.artifactKind)),
    `Artifact kind is ${String(candidate.artifactKind)}.`,
  );
  add(
    "package_boundary",
    "Package remains inside skills/candidates",
    absolutePackage.startsWith(
      `${path.join(getProjectRoot(), "skills", "candidates")}${path.sep}`,
    ),
    packagePath || "No package path recorded.",
  );
  add(
    "skill_file",
    "SKILL.md exists",
    existsSync(skillPath),
    existsSync(skillPath) ? skillPath : "SKILL.md is missing.",
  );
  add(
    "metadata_file",
    "Codex metadata exists",
    existsSync(metadataPath),
    existsSync(metadataPath) ? metadataPath : "agents/openai.yaml is missing.",
  );

  let skillText = "";
  let packagedDescription = "";
  if (existsSync(skillPath)) {
    skillText = readFileSync(skillPath, "utf8");
    const descriptionMatch = skillText.match(
      /^---\s*\n[\s\S]*?\bdescription:\s*(.+?)\n---/m,
    );
    if (descriptionMatch?.[1]) {
      try {
        packagedDescription = JSON.parse(descriptionMatch[1]);
      } catch {
        packagedDescription = descriptionMatch[1].trim();
      }
    }
    add(
      "frontmatter",
      "SKILL.md has name and description frontmatter",
      /^---\s*\n[\s\S]*?\bname:\s*\S+[\s\S]*?\bdescription:\s*.+?\n---/m.test(
        skillText,
      ),
      "Codex requires name and description metadata.",
    );
  }
  add(
    "trigger",
    "Positive trigger is defined",
    spec.activation.mustMatch.length > 0 && spec.examples.positive.length > 0,
    `${spec.activation.mustMatch.length} trigger signal(s), ${spec.examples.positive.length} positive example(s).`,
  );
  add(
    "anti_trigger",
    "Anti-trigger is explicit",
    spec.activation.mustNotMatch.length > 0 &&
      spec.examples.negative.length > 0 &&
      /\bdo not use\b|\bnot for\b|\bavoid\b/i.test(packagedDescription),
    `${spec.activation.mustNotMatch.length} anti-trigger(s), ${spec.examples.negative.length} negative example(s).`,
  );
  add(
    "termination",
    "Success, stop, and escalation conditions exist",
    spec.termination.successEvidence.length > 0 &&
      spec.termination.stopConditions.length > 0 &&
      spec.termination.escalationConditions.length > 0,
    "All three termination boundaries are required for controlled testing.",
  );
  add(
    "compactness",
    "Skill body is within the compactness limit",
    spec.lint.lineCount <= 500,
    `${spec.lint.lineCount} body lines.`,
  );
  add(
    "secrets",
    "No obvious credential material is present",
    !/(?:sk-[a-z0-9_-]{16,}|api[_-]?key\s*[:=]\s*\S+|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY)/i.test(
      skillText,
    ),
    "Static credential-pattern scan.",
  );
  add(
    "unsafe_commands",
    "No unguarded destructive command is present",
    !/(?:rm\s+-rf\s+\/|git\s+reset\s+--hard|git\s+clean\s+-fdx|npm\s+audit\s+fix\s+--force)/i.test(
      skillText,
    ),
    "Static high-risk command scan.",
  );

  let metadataValid = false;
  if (existsSync(metadataPath)) {
    try {
      const metadata = parse(readFileSync(metadataPath, "utf8")) as {
        policy?: { allow_implicit_invocation?: boolean };
      };
      metadataValid =
        metadata.policy?.allow_implicit_invocation === false;
    } catch {
      metadataValid = false;
    }
  }
  add(
    "explicit_only",
    "Implicit invocation is disabled during testing",
    metadataValid,
    "policy.allow_implicit_invocation must be false.",
  );

  let regexSafe = true;
  try {
    for (const item of [
      ...spec.activation.regex,
      ...spec.activation.antiRegex,
    ]) {
      compileSafeRegex(item.pattern, item.flags);
    }
  } catch {
    regexSafe = false;
  }
  add(
    "safe_regex",
    "Trigger expressions pass safe-regex validation",
    regexSafe,
    `${spec.activation.regex.length + spec.activation.antiRegex.length} expression(s) checked.`,
  );

  for (const resource of [
    ...spec.resources.references,
    ...spec.resources.scripts,
  ]) {
    const folder = spec.resources.scripts.includes(resource)
      ? "scripts"
      : "references";
    add(
      `resource:${folder}/${path.basename(resource.path)}`,
      `Resource ${path.basename(resource.path)} exists`,
      existsSync(path.join(absolutePackage, folder, path.basename(resource.path))),
      `${folder}/${path.basename(resource.path)}`,
    );
  }

  const candidateHash = hashCandidatePackage(candidate);
  const report: CandidateValidationReport = {
    candidateId,
    candidateHash,
    status: checks.every((check) => check.passed) ? "passed" : "failed",
    checks,
    validatedAt: new Date().toISOString(),
  };
  createCandidateValidation(report);
  updateCandidateStatus(
    candidateId,
    report.status === "passed"
      ? "pre_use_validation_passed"
      : "pre_use_validation_failed",
  );
  recordAudit({
    action: `candidate.pre_use_validation_${report.status}`,
    targetType: "candidate",
    targetId: candidateId,
    rationale: `${checks.filter((check) => check.passed).length}/${checks.length} pre-use checks passed.`,
    data: report,
  });
  updateGovernanceFiles(candidate, report.status, {
    candidate_hash: candidateHash,
    pre_use_validation: report,
  });
  return report;
}

export function approveCandidateForTesting(input: {
  candidateId: string;
  reviewer: string;
  rationale: string;
}): {
  candidateId: string;
  candidateHash: string;
  status: "approved_for_testing";
} {
  if (!input.reviewer.trim() || !input.rationale.trim()) {
    throw new Error("Named reviewer and approval rationale are required.");
  }
  const candidate = requireCandidate(input.candidateId);
  const validation = getLatestCandidateValidation(input.candidateId);
  if (!validation || validation.status !== "passed") {
    throw new Error("A passing pre-use validation is required before testing approval.");
  }
  const currentHash = hashCandidatePackage(candidate);
  if (currentHash !== validation.candidateHash) {
    throw new Error(
      "Candidate changed after validation. Run pre-use validation again.",
    );
  }
  const reviewerId = ensureMember(input.reviewer);
  createCandidateTestApproval({
    candidateId: input.candidateId,
    reviewerId,
    rationale: input.rationale,
    candidateHash: currentHash,
    exposurePath: "",
  });
  updateCandidateStatus(input.candidateId, "approved_for_testing", reviewerId);
  recordAudit({
    actorId: reviewerId,
    action: "candidate.approved_for_testing",
    targetType: "candidate",
    targetId: input.candidateId,
    rationale: input.rationale,
    data: {
      candidateHash: currentHash,
      exposurePath: null,
      implicitInvocation: false,
    },
  });
  updateGovernanceFiles(candidate, "approved_for_testing", {
    candidate_hash: currentHash,
    testing_approval: {
      reviewer: input.reviewer,
      rationale: input.rationale,
      approved_at: new Date().toISOString(),
      exposure_path: null,
      implicit_invocation: false,
    },
  });
  return {
    candidateId: input.candidateId,
    candidateHash: currentHash,
    status: "approved_for_testing",
  };
}

export function prepareCandidateTreatment(input: {
  candidateId: string;
  treatmentRepo: string;
}): {
  candidateId: string;
  candidateHash: string;
  skillPath: string;
  invocation: string;
} {
  const candidate = requireCandidate(input.candidateId);
  const approval = getLatestCandidateTestApproval(input.candidateId);
  if (!approval) {
    throw new Error("Testing approval is required before preparing treatment.");
  }
  const candidateHash = hashCandidatePackage(candidate);
  if (candidateHash !== approval.candidateHash) {
    throw new Error(
      "Candidate changed after testing approval; validate and approve it again.",
    );
  }
  const treatmentRepo = path.resolve(input.treatmentRepo);
  if (!existsSync(treatmentRepo)) {
    throw new Error(`Treatment repository does not exist: ${treatmentRepo}`);
  }
  const source = path.resolve(
    getProjectRoot(),
    String(candidate.packagePath ?? ""),
  );
  const snapshotRoot = path.join(
    treatmentRepo,
    ".amadeus",
    "evaluations",
    "candidates",
    input.candidateId,
    candidateHash,
  );
  const skillPath = path.join(snapshotRoot, String(candidate.name));
  const manifestPath = path.join(snapshotRoot, "manifest.json");
  if (!existsSync(skillPath)) {
    mkdirSync(snapshotRoot, { recursive: true });
    cpSync(source, skillPath, { recursive: true, errorOnExist: true });
    writeFileSync(
      manifestPath,
      `${JSON.stringify({
        candidateId: input.candidateId,
        candidateHash,
        skillName: String(candidate.name),
        sourcePackage: String(candidate.packagePath),
        preparedAt: new Date().toISOString(),
      }, null, 2)}\n`,
    );
  }
  verifyPreparedCandidateTreatment({
    candidateId: input.candidateId,
    candidateHash,
    skillPath,
  });
  recordAudit({
    action: "candidate.treatment_prepared",
    targetType: "candidate",
    targetId: input.candidateId,
    rationale: "Frozen candidate copied into isolated treatment state.",
    data: { candidateHash, skillPath, treatmentRepo },
  });
  return {
    candidateId: input.candidateId,
    candidateHash,
    skillPath,
    invocation: `$${String(candidate.name)} at ${skillPath}`,
  };
}

export function verifyPreparedCandidateTreatment(input: {
  candidateId: string;
  candidateHash: string;
  skillPath: string;
}): void {
  const candidate = requireCandidate(input.candidateId);
  const skillPath = path.resolve(input.skillPath);
  const manifestPath = path.join(path.dirname(skillPath), "manifest.json");
  if (!existsSync(manifestPath) || !existsSync(path.join(skillPath, "SKILL.md"))) {
    throw new Error("Prepared treatment skill or manifest is missing.");
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    candidateId?: string;
    candidateHash?: string;
  };
  if (
    manifest.candidateId !== input.candidateId ||
    manifest.candidateHash !== input.candidateHash
  ) {
    throw new Error("Prepared treatment manifest does not match the candidate.");
  }
  const snapshotHash = hashCandidateDirectory(
    skillPath,
    candidate.spec as CandidateSkillSpec,
  );
  if (snapshotHash !== input.candidateHash) {
    throw new Error("Prepared treatment skill changed after it was frozen.");
  }
}

export function hashCandidatePackage(
  candidate: Record<string, unknown>,
): string {
  const packagePath = String(candidate.packagePath ?? "");
  const root = path.resolve(getProjectRoot(), packagePath);
  return hashCandidateDirectory(root, candidate.spec as CandidateSkillSpec);
}

function hashCandidateDirectory(
  root: string,
  spec: CandidateSkillSpec,
): string {
  const files = [
    path.join(root, "SKILL.md"),
    path.join(root, "agents", "openai.yaml"),
  ];
  for (const resource of spec.resources.references) {
    files.push(path.join(root, "references", path.basename(resource.path)));
  }
  for (const resource of spec.resources.scripts) {
    files.push(path.join(root, "scripts", path.basename(resource.path)));
  }
  return stableHash(
    files
      .sort()
      .map((file) =>
        existsSync(file)
          ? `${path.relative(root, file)}:${readFileSync(file, "utf8")}`
          : `${path.relative(root, file)}:MISSING`,
      )
      .join("\n"),
  );
}

function requireCandidate(candidateId: string): Record<string, unknown> {
  const candidate = getCandidate(candidateId);
  if (!candidate) throw new Error("Candidate not found.");
  if (!candidate.spec) throw new Error("Candidate specification is invalid.");
  if (!candidate.packagePath) throw new Error("Candidate package is missing.");
  return candidate;
}

function updateGovernanceFiles(
  candidate: Record<string, unknown>,
  status: string,
  fields: Record<string, unknown>,
): void {
  const registryPath = path.join(getProjectRoot(), "skills", "registry.yaml");
  if (existsSync(registryPath)) {
    const registry = parse(readFileSync(registryPath, "utf8")) as {
      skills?: Array<Record<string, unknown>>;
      [key: string]: unknown;
    };
    registry.skills = (registry.skills ?? []).map((entry) =>
      entry.candidate_id === candidate.id
        ? { ...entry, ...fields, status }
        : entry,
    );
    writeFileSync(registryPath, stringify(registry));
  }
  const reviewPath = path.join(
    getProjectRoot(),
    "skills",
    "reviews",
    `${String(candidate.name)}.md`,
  );
  if (existsSync(reviewPath)) {
    writeFileSync(
      reviewPath,
      `${readFileSync(reviewPath, "utf8").trimEnd()}\n\n## ${status.replaceAll("_", " ")}\n\n- Recorded at: ${new Date().toISOString()}\n- Candidate hash: \`${String(fields.candidate_hash ?? "")}\`\n`,
    );
  }
}
