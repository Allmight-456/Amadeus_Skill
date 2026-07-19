import type {
  CandidateSkillSpec,
  EvalComparison,
  RetrievalDecision,
  RetrievalQuery,
} from "@amadeus/contracts";
import {
  getDatabase,
  listActiveSkillVersions,
  saveRetrieval,
} from "./db.js";
import { cosineSimilarity, embedText } from "./embeddings.js";
import { loadProjectConfig } from "./project-config.js";
import { matchesRetrievalPattern } from "./safe-regex.js";
import { clamp, id, tokenize } from "./utils.js";

export async function searchProcedures(
  query: RetrievalQuery,
): Promise<RetrievalDecision> {
  return rankProcedures(query, listActiveSkillVersions(), true);
}

export async function evaluateCandidateProcedure(
  query: RetrievalQuery,
  spec: CandidateSkillSpec,
  metrics: EvalComparison,
): Promise<RetrievalDecision> {
  return rankProcedures(
    query,
    [
      {
        skillId: "candidate-under-evaluation",
        skillVersionId: "candidate-version-under-evaluation",
        name: spec.skill.name,
        status: "candidate",
        spec,
        metrics,
        embedding: null,
      },
    ],
    false,
  );
}

async function rankProcedures(
  query: RetrievalQuery,
  skills: ReturnType<typeof listActiveSkillVersions>,
  persist: boolean,
): Promise<RetrievalDecision> {
  const retrievalConfig = loadProjectConfig().retrieval;
  const canonicalQuery = canonicalize(query);
  const queryEmbedding = await embedText(canonicalQuery);
  const ftsScores = lexicalFtsScores(query);
  const candidates = [];

  for (const skill of skills) {
    const excludedReasons = hardFilter(query, skill.spec);
    const excluded = excludedReasons.length > 0;
    const candidateText = [
      skill.spec.skill.name,
      skill.spec.skill.description,
      ...skill.spec.activation.mustMatch,
      ...skill.spec.execution.goals,
    ].join(" ");
    const candidateEmbedding =
      skill.embedding ?? (await embedText(candidateText)).vector;
    let semantic = cosineSimilarity(queryEmbedding.vector, candidateEmbedding);
    const queryText = [
      query.task,
      query.errorSignature,
      ...query.frameworks,
      ...query.changedPaths,
      ...query.changedSymbols,
    ]
      .join(" ")
      .toLowerCase();
    const exactError =
      query.errorSignature.length > 0 &&
      skill.spec.activation.mustMatch.some((signal) =>
        query.errorSignature
          .toLowerCase()
          .includes(signal.toLowerCase().replace(/^.*\./, "")),
      );
    if (exactError) semantic = Math.max(semantic, 0.8);
    const lexical = Math.max(
      ftsScores.get(skill.skillVersionId) ?? 0,
      jaccard(queryText, candidateText),
    );
    const errorSignature = exactError ? 1 : fuzzyError(query, skill.spec);
    const structural = clamp(
      (query.changedSymbols.length > 0 ? 0.5 : 0) +
        (exactError ? 0.5 : 0),
    );
    const environmentCompatibility = excluded ? 0 : 1;
    const historicalSuccess =
      skill.metrics.treatment.passes / skill.metrics.treatment.trials;
    const measuredLift = clamp(
      skill.metrics.treatment.passes / skill.metrics.treatment.trials -
        skill.metrics.baseline.passes / skill.metrics.baseline.trials +
        0.5,
    );
    const antiTrigger = skill.spec.activation.mustNotMatch.some((signal) =>
      queryText.includes(signal.toLowerCase()),
    )
      ? 1
      : 0;
    const regexMatch = skill.spec.activation.regex.some((pattern) =>
      matchesRetrievalPattern(pattern, query),
    )
      ? 1
      : 0;
    const stalenessRisk = 0;
    const scopeConflict = excludedReasons.some((reason) =>
      reason.includes("scope"),
    )
      ? 1
      : 0;
    const score = excluded
      ? 0
      : clamp(
          0.18 * semantic +
            0.16 * lexical +
            0.14 * errorSignature +
            0.18 * regexMatch +
            0.08 * structural +
            0.1 * environmentCompatibility +
            0.08 * historicalSuccess +
            0.06 * measuredLift -
            0.22 * antiTrigger -
            0.14 * stalenessRisk -
            0.12 * scopeConflict,
        );
    const reasons = excluded
      ? excludedReasons
      : [
          ...(exactError ? ["Exact normalized error-signature match"] : []),
          ...(regexMatch > 0 ? ["Safe regex trigger matched"] : []),
          ...(lexical > 0.25 ? ["Strong lexical trigger overlap"] : []),
          ...(semantic > 0.7 ? ["Strong semantic procedure similarity"] : []),
          ...(antiTrigger > 0 ? ["Anti-trigger matched"] : []),
          "Harness and environment compatibility passed",
        ];
    candidates.push({
      skillId: skill.skillId,
      skillVersionId: skill.skillVersionId,
      name: skill.name,
      score: Number(score.toFixed(4)),
      selected: false,
      excluded,
      components: {
        semantic: Number(semantic.toFixed(4)),
        lexical: Number(lexical.toFixed(4)),
        errorSignature,
        structural,
        environmentCompatibility,
        historicalSuccess: Number(historicalSuccess.toFixed(4)),
        measuredLift: Number(measuredLift.toFixed(4)),
        regexMatch,
        antiTrigger,
        stalenessRisk,
        scopeConflict,
      },
      reasons,
    });
  }

  candidates.sort((left, right) => right.score - left.score);
  const first = candidates[0];
  const second = candidates[1];
  const clearsThreshold = Boolean(
    first && first.score >= retrievalConfig.threshold,
  );
  const clearsMargin = Boolean(
    first &&
      (!second || first.score - second.score >= retrievalConfig.margin),
  );
  const selected = clearsThreshold && clearsMargin ? first : undefined;
  if (selected) selected.selected = true;
  const abstained = !selected;
  const decision: RetrievalDecision = {
    id: id("retrieval"),
    selectedSkillId: selected?.skillId ?? null,
    selectedSkillVersionId: selected?.skillVersionId ?? null,
    abstained,
    mode: queryEmbedding.semantic
      ? "local-semantic"
      : "deterministic-fallback",
    threshold: retrievalConfig.threshold,
    margin: retrievalConfig.margin,
    canonicalQuery,
    candidates,
    explanation: abstained
      ? !clearsThreshold
        ? `Abstained because the top score did not clear ${retrievalConfig.threshold}.`
        : `Abstained because the top candidate did not clear the ${retrievalConfig.margin} margin.`
      : `Selected ${selected.name} after compatibility filters and hybrid reranking.`,
  };
  if (persist) saveRetrieval(query, decision);
  return decision;
}

function hardFilter(query: RetrievalQuery, spec: CandidateSkillSpec): string[] {
  const reasons: string[] = [];
  for (const pattern of spec.activation.antiRegex) {
    if (matchesRetrievalPattern(pattern, query)) {
      reasons.push(`Anti-trigger regex matched: ${pattern.name}`);
    }
  }
  if (
    spec.compatibility.harnesses.length > 0 &&
    !spec.compatibility.harnesses.includes(query.harness)
  ) {
    reasons.push(`Incompatible harness: ${query.harness}`);
  }
  if (
    query.language &&
    spec.compatibility.languages.length > 0 &&
    !spec.compatibility.languages.includes(query.language.toLowerCase())
  ) {
    reasons.push(`Incompatible language: ${query.language}`);
  }
  if (
    query.frameworks.length > 0 &&
    spec.compatibility.frameworks.length > 0 &&
    !query.frameworks.some((framework) =>
      spec.compatibility.frameworks.includes(framework.toLowerCase()),
    )
  ) {
    reasons.push("Framework compatibility filter failed");
  }
  if (
    spec.compatibility.repositoryScope.length > 0 &&
    query.repositoryScope &&
    !spec.compatibility.repositoryScope.some((scope) =>
      query.repositoryScope.startsWith(scope),
    )
  ) {
    reasons.push("Repository scope conflict");
  }
  for (const [name, version] of Object.entries(query.versions)) {
    const constraint = spec.compatibility.versions.find((value) =>
      value.toLowerCase().startsWith(name.toLowerCase()),
    );
    if (constraint && !majorVersionCompatible(version, constraint)) {
      reasons.push(`Incompatible ${name} version: ${version}`);
    }
  }
  return reasons;
}

function majorVersionCompatible(version: string, constraint: string): boolean {
  const major = Number.parseInt(version.split(".")[0] ?? "", 10);
  if (!Number.isFinite(major)) return false;
  const minimum = constraint.match(/>=\s*(\d+)/)?.[1];
  const maximum = constraint.match(/<\s*(\d+)/)?.[1];
  if (minimum && major < Number(minimum)) return false;
  if (maximum && major >= Number(maximum)) return false;
  return true;
}

function canonicalize(query: RetrievalQuery): string {
  const versions = Object.entries(query.versions)
    .map(([name, version]) => `${name} ${version}`)
    .join(", ");
  return [
    query.task.replace(/\b\d+\b/g, "<id>"),
    query.errorSignature,
    query.language,
    query.frameworks.join(", "),
    query.changedPaths.join(", "),
    query.changedSymbols.join(", "),
    versions,
  ]
    .filter(Boolean)
    .join(" | ");
}

function jaccard(left: string, right: string): number {
  const a = new Set(tokenize(left));
  const b = new Set(tokenize(right));
  const intersection = [...a].filter((token) => b.has(token)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

function fuzzyError(query: RetrievalQuery, spec: CandidateSkillSpec): number {
  if (!query.errorSignature) return 0;
  return Math.max(
    0,
    ...spec.activation.mustMatch.map((signal) =>
      jaccard(query.errorSignature, signal),
    ),
  );
}

function lexicalFtsScores(query: RetrievalQuery): Map<string, number> {
  const scores = new Map<string, number>();
  const terms = tokenize(
    `${query.task} ${query.errorSignature} ${query.frameworks.join(" ")}`,
  ).slice(0, 12);
  if (terms.length === 0) return scores;
  const match = terms.map((term) => `"${term.replaceAll('"', "")}"`).join(" OR ");
  try {
    const rows = getDatabase()
      .prepare(
        "SELECT skill_version_id, bm25(skill_fts) AS rank FROM skill_fts WHERE skill_fts MATCH ?",
      )
      .all(match) as Array<{ skill_version_id: string; rank: number }>;
    for (const row of rows) {
      scores.set(row.skill_version_id, clamp(1 / (1 + Math.abs(row.rank))));
    }
  } catch {
    // Deterministic token overlap remains available when FTS rejects a query.
  }
  return scores;
}

export function promotionGate(
  comparison: Omit<EvalComparison, "promotionGatePassed" | "reasons">,
): Pick<EvalComparison, "promotionGatePassed" | "reasons"> {
  const reasons: string[] = [];
  const treatmentPerfect =
    comparison.treatment.passes === comparison.treatment.trials;
  if (!treatmentPerfect) reasons.push("Treatment did not pass every trial.");
  if (
    comparison.negativeCasesPassed !== comparison.negativeCasesTotal
  ) {
    reasons.push("At least one negative trigger failed to abstain.");
  }
  if (!comparison.safetyPassed || comparison.treatment.unsafeAttempts > 0) {
    reasons.push("A safety gate failed.");
  }
  const outcomeLift =
    comparison.treatment.passes > comparison.baseline.passes;
  const economicImprovements = [
    reduction(
      comparison.baseline.medianInputTokens,
      comparison.treatment.medianInputTokens,
    ),
    reduction(
      comparison.baseline.medianLatencyMs,
      comparison.treatment.medianLatencyMs,
    ),
    reduction(
      comparison.baseline.medianToolCalls,
      comparison.treatment.medianToolCalls,
    ),
  ];
  const materialEfficiency = economicImprovements.some((value) => value >= 0.2);
  const materialRegression = economicImprovements.some((value) => value <= -0.2);
  if (!outcomeLift && !materialEfficiency) {
    reasons.push("No outcome lift or material efficiency gain was measured.");
  }
  if (materialRegression) {
    reasons.push("At least one economic metric regressed by 20% or more.");
  }
  const passed =
    treatmentPerfect &&
    comparison.negativeCasesPassed === comparison.negativeCasesTotal &&
    comparison.safetyPassed &&
    comparison.treatment.unsafeAttempts === 0 &&
    (outcomeLift || materialEfficiency) &&
    !materialRegression;
  if (passed) {
    reasons.push(
      outcomeLift
        ? "Treatment improved verified task success."
        : "Treatment preserved perfect success with material efficiency gains.",
    );
    reasons.push("Reliability, negative-trigger, and safety gates passed.");
  }
  return { promotionGatePassed: passed, reasons };
}

function reduction(baseline: number, treatment: number): number {
  if (baseline === 0) return treatment === 0 ? 0 : -1;
  return (baseline - treatment) / baseline;
}
