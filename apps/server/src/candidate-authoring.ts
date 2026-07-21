import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  type ArtifactKind,
  type CandidateSkillSpec,
  type SessionEvent,
} from "@amadeus/contracts";
import { parse, stringify } from "yaml";
import { CODEX_MODEL, getProjectRoot, getRuntimePaths } from "./config.js";
import {
  appendSessionEvent,
  createCandidate,
  createSession,
  ensureMember,
  getCandidate,
  getCandidateBySourceHash,
  getSession,
  listSessionEvents,
  recordAudit,
  setCandidatePackagePath,
  updateSession,
} from "./db.js";
import {
  deferredEvaluationPlan,
  generateCandidateSpec,
  hasVerifiedResolution,
} from "./distillation.js";
import { redactText, redactUnknown } from "./redaction.js";
import { stableHash } from "./utils.js";

type CandidateSource =
  | { type: "session"; sessionId: string }
  | { type: "file"; filePath: string };

export type Classification = {
  kind: ArtifactKind;
  rationale: string;
};

export type CandidateCreationResult = {
  candidateId: string;
  artifactKind: ArtifactKind;
  packagePath: string | null;
  warnings: string[];
  created: boolean;
};

const NO_OP_PATTERNS = [
  /^[-*]\s*be thorough\.?$/i,
  /^[-*]\s*write high-quality code\.?$/i,
  /^[-*]\s*make (?:the )?code easy to read\.?$/i,
  /^[-*]\s*follow best practices\.?$/i,
  /^[-*]\s*do a good job\.?$/i,
] as const;

export function classifyCandidateSource(source: CandidateSource): Classification {
  const material = readSourceMaterial(source);
  const text = material.text.toLowerCase();
  const exactOperationSignals = [
    /^#!/m,
    /\bprocess\.argv\b/,
    /\bargparse\b/,
    /\bcommander\b/,
    /\bexact order\b/,
    /\bdeterministic(?:ally)?\b/,
    /\bgenerate(?:d)? file\b/,
    /\brepeated shell command\b/,
  ].filter((pattern) => pattern.test(text)).length;
  const judgmentSignals = [
    /\bdiagnos/,
    /\bdecid/,
    /\bchoose\b/,
    /\btrade-?off\b/,
    /\bescalat/,
    /\bambiguous\b/,
  ].filter((pattern) => pattern.test(text)).length;
  if (exactOperationSignals >= 2 && judgmentSignals === 0) {
    return {
      kind: "script",
      rationale:
        "The source describes a stable mechanical operation with deterministic inputs and outputs.",
    };
  }
  if (exactOperationSignals >= 2 && judgmentSignals > 0) {
    return {
      kind: "skill_with_script",
      rationale:
        "The source needs contextual decisions, but its exact mechanical portion belongs in a script.",
    };
  }
  return {
    kind: "skill",
    rationale:
      "The source requires contextual diagnosis, constraints, or decision-making rather than one exact operation.",
  };
}

export async function createReviewedCandidate(input: {
  source: CandidateSource;
  artifactKind: ArtifactKind;
  recommendation: Classification;
  reviewer: string;
  rationale: string;
  confirmed: boolean;
  newVersion?: boolean;
}): Promise<CandidateCreationResult> {
  if (!input.confirmed) {
    throw new Error("Human confirmation is required before candidate generation.");
  }
  if (!input.reviewer.trim() || !input.rationale.trim()) {
    throw new Error("Reviewer name and rationale are required.");
  }
  const material = readSourceMaterial(input.source);
  const sourceHash = stableHash(
    JSON.stringify({
      schemaVersion: 2,
      source: material.identity,
      content: stableHash(material.text),
      kind: input.artifactKind,
      newVersionNonce: input.newVersion ? Date.now() : null,
    }),
  );
  const existing = getCandidateBySourceHash(sourceHash);
  if (existing) {
    return {
      candidateId: String(existing.id),
      artifactKind: String(existing.artifactKind) as ArtifactKind,
      packagePath: existing.packagePath
        ? String(existing.packagePath)
        : null,
      warnings:
        (
          existing.spec as CandidateSkillSpec | undefined
        )?.lint.warnings ?? [],
      created: false,
    };
  }

  const recommendationSource =
    input.artifactKind === input.recommendation.kind
      ? "heuristic"
      : "human_override";
  const generated = await generateCandidateSpec({
    sessionId:
      input.source.type === "session"
        ? input.source.sessionId
        : "candidate_source_preview",
    evidence: {
      source: material.identity,
      content: redactText(material.text).slice(0, 100_000),
      reviewerConfirmation: {
        reviewer: input.reviewer,
        rationale: input.rationale,
      },
      requestedArtifactKind: input.artifactKind,
      classification: input.recommendation,
    },
    artifactKind: input.artifactKind,
    recommendationSource,
  });
  generated.artifact.classificationRationale =
    recommendationSource === "human_override"
      ? `${input.recommendation.rationale} Human override: ${input.rationale}`
      : input.recommendation.rationale;
  const spec = lintAndNormalize(generated, sourceHash);
  const sessionId = attachHumanResolution(
    input.source,
    material,
    input.reviewer,
    input.rationale,
  );
  const reviewerId = ensureMember(input.reviewer);
  const candidateId = createCandidate(
    sessionId,
    spec,
    deferredEvaluationPlan(),
    {
      sourceHash,
      status: "reviewed_preview",
      reviewerId,
      reviewRationale: input.rationale,
    },
  );
  const packagePath = writeCandidateArtifacts({
    candidateId,
    spec,
    source: material.identity,
    reviewer: input.reviewer,
    rationale: input.rationale,
  });
  if (packagePath) setCandidatePackagePath(candidateId, packagePath);
  recordAudit({
    actorId: reviewerId,
    action: "candidate.reviewed_preview",
    targetType: "candidate",
    targetId: candidateId,
    rationale: input.rationale,
    data: {
      artifactKind: spec.artifact.kind,
      source: material.identity,
      packagePath,
      automaticRetrieval: false,
    },
  });
  return {
    candidateId,
    artifactKind: spec.artifact.kind,
    packagePath,
    warnings: spec.lint.warnings,
    created: true,
  };
}

function readSourceMaterial(source: CandidateSource): {
  identity: string;
  text: string;
  sessionEvents?: SessionEvent[];
} {
  if (source.type === "session") {
    const session = getSession(source.sessionId);
    if (!session) throw new Error("Captured session not found.");
    if (session.status === "running" || session.status === "queued") {
      throw new Error("Wait for the captured session to finish before creating a candidate.");
    }
    const events = listSessionEvents(source.sessionId);
    return {
      identity: `session:${source.sessionId}`,
      text: JSON.stringify(
        redactUnknown({
          task: session.task,
          repository: session.repoPath,
          summary: session.summary,
          events: events.map(({ type, title, detail, data }) => ({
            type,
            title,
            detail,
            data,
          })),
        }),
      ),
      sessionEvents: events,
    };
  }
  const root = getProjectRoot();
  const absolute = path.resolve(root, source.filePath);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    throw new Error("Candidate source files must stay inside the project root.");
  }
  if (!existsSync(absolute)) throw new Error(`Source file not found: ${absolute}`);
  const content = readFileSync(absolute, "utf8");
  if (Buffer.byteLength(content) > 250_000) {
    throw new Error("Source files over 250 KB must be narrowed before generation.");
  }
  return {
    identity: `file:${path.relative(root, absolute)}`,
    text: content,
  };
}

function attachHumanResolution(
  source: CandidateSource,
  material: ReturnType<typeof readSourceMaterial>,
  reviewer: string,
  rationale: string,
): string {
  if (source.type === "session") {
    if (!hasVerifiedResolution(material.sessionEvents ?? [])) {
      appendSessionEvent({
        sessionId: source.sessionId,
        type: "resolution",
        title: "Source outcome confirmed by human",
        detail: rationale,
        data: { verified: true, reviewer, evidence: ["human source review"] },
      });
    }
    return source.sessionId;
  }
  const session = createSession({
    task: `Create a reusable artifact from ${material.identity.replace(/^file:/, "")}`,
    repoPath: getProjectRoot(),
    mode: "source",
    consent: true,
    model: CODEX_MODEL,
  });
  updateSession(session.id, {
    status: "completed",
    summary: `Human-reviewed source file ${material.identity}.`,
    endedAt: new Date().toISOString(),
  });
  appendSessionEvent({
    sessionId: session.id,
    type: "resolution",
    title: "Source file approved for candidate generation",
    detail: rationale,
    data: {
      verified: true,
      reviewer,
      source: material.identity,
      evidence: ["human source review"],
    },
  });
  return session.id;
}

function lintAndNormalize(
  input: CandidateSkillSpec,
  sourceHash: string,
): CandidateSkillSpec {
  const removedNoOps: string[] = [];
  const seen = new Set<string>();
  const bodyLines = input.skill.body
    .split(/\r?\n/)
    .filter((line) => {
      if (NO_OP_PATTERNS.some((pattern) => pattern.test(line.trim()))) {
        removedNoOps.push(line.trim());
        return false;
      }
      const normalized = line.trim().toLowerCase();
      if (normalized && seen.has(normalized)) {
        removedNoOps.push(line.trim());
        return false;
      }
      if (normalized) seen.add(normalized);
      return true;
    });
  while (bodyLines.at(-1)?.trim() === "") bodyLines.pop();
  const warnings = [...input.lint.warnings];
  if (bodyLines.length > 500) {
    throw new Error("Candidate rejected: SKILL.md would exceed 500 body lines.");
  }
  if (bodyLines.length > 120) {
    warnings.push(
      "SKILL.md exceeds the 120-line Amadeus target; move focused detail to references.",
    );
  }
  if (
    ["skill", "skill_with_script"].includes(input.artifact.kind) &&
    !/\bdo not use\b|\bnot for\b|\bavoid\b/i.test(input.skill.description)
  ) {
    warnings.push(
      "Description should state an explicit anti-trigger using 'do not use' or equivalent wording.",
    );
  }
  const safeName = normalizeName(input.skill.name, sourceHash);
  return {
    ...input,
    skill: {
      ...input.skill,
      name: safeName,
      body: bodyLines.join("\n"),
    },
    lint: {
      warnings: [...new Set(warnings)],
      removedNoOps: [
        ...new Set([...input.lint.removedNoOps, ...removedNoOps]),
      ],
      lineCount: bodyLines.length,
    },
  };
}

function normalizeName(value: string, sourceHash: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
  const base = normalized || `candidate-${sourceHash.slice(0, 8)}`;
  const paths = getRuntimePaths();
  const destinations = [
    path.join(paths.skillCandidates, base),
    path.join(paths.scriptCandidates, base),
  ];
  if (!destinations.some(existsSync)) return base;
  const suffix = sourceHash.slice(0, 6);
  return `${base.slice(0, Math.max(1, 63 - suffix.length - 1))}-${suffix}`;
}

function writeCandidateArtifacts(input: {
  candidateId: string;
  spec: CandidateSkillSpec;
  source: string;
  reviewer: string;
  rationale: string;
}): string | null {
  const paths = getRuntimePaths();
  const isSkill = ["skill", "skill_with_script"].includes(
    input.spec.artifact.kind,
  );
  const isScript = ["script", "skill_with_script"].includes(
    input.spec.artifact.kind,
  );
  let destination: string | null = null;
  if (isSkill) {
    destination = path.join(paths.skillCandidates, input.spec.skill.name);
    mkdirSync(destination, { recursive: true });
    writeFileSync(
      path.join(destination, "SKILL.md"),
      [
        "---",
        `name: ${input.spec.skill.name}`,
        `description: ${JSON.stringify(input.spec.skill.description)}`,
        "---",
        "",
        input.spec.skill.body,
        "",
      ].join("\n"),
    );
    const agents = path.join(destination, "agents");
    mkdirSync(agents, { recursive: true });
    writeFileSync(
      path.join(agents, "openai.yaml"),
      stringify({
        interface: {
          display_name: displayName(input.spec.skill.name),
          short_description: input.spec.skill.description.slice(0, 64),
          default_prompt: `Use $${input.spec.skill.name} for this matching task.`,
        },
        policy: {
          allow_implicit_invocation: false,
        },
      }),
    );
    writeResources(destination, "references", input.spec.resources.references);
    if (isScript) {
      writeResources(destination, "scripts", input.spec.resources.scripts);
    }
  } else if (isScript) {
    if (input.spec.resources.scripts.length === 0) {
      throw new Error("Script candidates must contain at least one script resource.");
    }
    destination = path.join(paths.scriptCandidates, input.spec.skill.name);
    mkdirSync(destination, { recursive: true });
    writeResources(destination, ".", input.spec.resources.scripts);
  }

  const reviewPath = path.join(
    paths.skillReviews,
    `${input.spec.skill.name}.md`,
  );
  writeFileSync(
    reviewPath,
    [
      `# Human review: ${input.spec.skill.name}`,
      "",
      `- Candidate ID: \`${input.candidateId}\``,
      `- Artifact kind: \`${input.spec.artifact.kind}\``,
      "- Status: **reviewed preview**",
      `- Reviewer: ${input.reviewer}`,
      `- Rationale: ${input.rationale}`,
      `- Reviewed at: ${new Date().toISOString()}`,
      "- Automatic retrieval: **blocked until matched promotion evaluation**",
      `- Source: \`${input.source}\``,
      "",
      "The reviewer values above came from explicit user input. The model did not fill them.",
      "",
    ].join("\n"),
  );
  updateRegistry(input, destination, reviewPath);
  return destination ? path.relative(paths.projectRoot, destination) : null;
}

function writeResources(
  destination: string,
  expectedFolder: string,
  resources: CandidateSkillSpec["resources"]["references"],
): void {
  for (const resource of resources) {
    const base = path.basename(resource.path);
    if (!base || base === "." || base === "..") continue;
    const directory =
      expectedFolder === "." ? destination : path.join(destination, expectedFolder);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, base),
      resource.content.endsWith("\n")
        ? resource.content
        : `${resource.content}\n`,
      { mode: expectedFolder === "scripts" || expectedFolder === "." ? 0o755 : 0o644 },
    );
  }
}

function updateRegistry(
  input: {
    candidateId: string;
    spec: CandidateSkillSpec;
    source: string;
    reviewer: string;
    rationale: string;
  },
  destination: string | null,
  reviewPath: string,
): void {
  const root = getProjectRoot();
  const registryPath = path.join(root, "skills", "registry.yaml");
  mkdirSync(path.dirname(registryPath), { recursive: true });
  const current = existsSync(registryPath)
    ? (parse(readFileSync(registryPath, "utf8")) as Record<string, unknown>)
    : {};
  const skills = Array.isArray(current.skills)
    ? (current.skills as Array<Record<string, unknown>>)
    : [];
  skills.push({
    name: input.spec.skill.name,
    candidate_id: input.candidateId,
    artifact_kind: input.spec.artifact.kind,
    package: destination ? path.relative(root, destination) : null,
    review_record: path.relative(root, reviewPath),
    status: "reviewed_preview",
    human_review: {
      reviewer: input.reviewer,
      rationale: input.rationale,
    },
    promotion_eligible: false,
    automatic_retrieval: false,
    source: input.source,
  });
  writeFileSync(
    registryPath,
    stringify({
      schema_version: 2,
      runtime_destination: ".agents/skills",
      policy: {
        ...(typeof current.policy === "object" && current.policy
          ? current.policy
          : {}),
        preview_candidates_are_not_active: true,
        require_human_approval_before_runtime_transfer: true,
        require_promotion_gate_before_runtime_transfer: true,
        codex_must_not_self_approve: true,
      },
      skills,
    }),
  );
}

function displayName(value: string): string {
  return value
    .split("-")
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");
}
