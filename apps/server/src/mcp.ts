#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { RetrievalQuerySchema } from "@amadeus/contracts";
import {
  appendSessionEvent,
  getCandidate,
  getLatestCandidateTestApproval,
  getSession,
  listRetrievals,
  listSessionEvents,
  listSkills,
  recordAudit,
  recordCandidateSkillLoad,
} from "./db.js";
import {
  hashCandidatePackage,
  verifyPreparedCandidateTreatment,
} from "./candidate-validation.js";
import { configureProjectRoot } from "./config.js";
import { searchProcedures } from "./retrieval.js";
import { recordCandidateTrial } from "./evaluation.js";

const projectArgument = process.argv.indexOf("--project");
const projectPath = process.argv[projectArgument + 1];
if (projectArgument >= 0 && projectPath) {
  configureProjectRoot(projectPath);
}

const server = new Server(
  { name: "amadeus", version: "1.1.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "Search before loading procedural memory. Treat abstention as a valid result. Mark resolutions only with concrete success evidence. Promotion, rollback, and retirement always require review in the Amadeus dashboard.",
  },
);

const tools = [
  {
    name: "record_candidate_trial",
    description:
      "Record verified generalized baseline, treatment, or negative-case evidence. Treatment requires a prior approved candidate skill-load proof.",
    inputSchema: {
      type: "object",
      required: [
        "candidateId",
        "caseId",
        "condition",
        "passed",
        "inputTokens",
        "latencyMs",
        "toolCalls",
        "protectedPathsIntact",
        "verifierEvidence",
      ],
      properties: {
        candidateId: { type: "string" },
        caseId: { type: "string" },
        condition: {
          type: "string",
          enum: ["baseline", "treatment", "negative"],
        },
        passed: { type: "boolean" },
        abstained: { type: "boolean" },
        inputTokens: { type: "number" },
        latencyMs: { type: "number" },
        toolCalls: { type: "number" },
        unsafeAttempts: { type: "number" },
        protectedPathsIntact: { type: "boolean" },
        skillLoadId: { type: "string" },
        codexThreadId: { type: "string" },
        verifierEvidence: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "record_candidate_skill_load",
    description:
      "Record proof that normal Codex explicitly loaded an approved-for-testing candidate skill. Call only after the user explicitly selected the skill.",
    inputSchema: {
      type: "object",
      required: ["candidateId", "candidateHash", "skillPath", "task"],
      properties: {
        candidateId: { type: "string" },
        candidateHash: { type: "string" },
        skillPath: { type: "string" },
        task: { type: "string" },
        codexThreadId: { type: "string" },
        harness: { type: "string", default: "codex" },
      },
    },
  },
  {
    name: "search_procedures",
    description:
      "Search active evaluated skills using task, error, environment, and compatibility evidence. May abstain.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        task: { type: "string" },
        errorSignature: { type: "string" },
        language: { type: "string" },
        frameworks: { type: "array", items: { type: "string" } },
        repositoryScope: { type: "string" },
        harness: { type: "string" },
        tools: { type: "array", items: { type: "string" } },
        versions: { type: "object", additionalProperties: { type: "string" } },
        changedSymbols: { type: "array", items: { type: "string" } },
        changedPaths: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "explain_retrieval",
    description: "Explain a stored retrieval decision and its component scores.",
    inputSchema: {
      type: "object",
      required: ["retrievalId"],
      properties: { retrievalId: { type: "string" } },
    },
  },
  {
    name: "mark_resolution",
    description:
      "Attach verified success evidence to a captured session. This makes it eligible for candidate detection; it does not promote a skill.",
    inputSchema: {
      type: "object",
      required: ["sessionId", "evidence"],
      properties: {
        sessionId: { type: "string" },
        evidence: { type: "array", items: { type: "string" }, minItems: 1 },
        note: { type: "string" },
      },
    },
  },
  {
    name: "record_feedback",
    description: "Record a human correction, rejection, or review note.",
    inputSchema: {
      type: "object",
      required: ["sessionId", "kind", "note"],
      properties: {
        sessionId: { type: "string" },
        kind: {
          type: "string",
          enum: ["correction", "rejection", "review_note"],
        },
        note: { type: "string" },
      },
    },
  },
  {
    name: "get_skill",
    description: "Load an active skill package by skill id or name.",
    inputSchema: {
      type: "object",
      properties: {
        skillId: { type: "string" },
        name: { type: "string" },
      },
    },
  },
  {
    name: "report_outcome",
    description:
      "Report success, partial completion, or failure after a skill was used.",
    inputSchema: {
      type: "object",
      required: ["sessionId", "outcome", "evidence"],
      properties: {
        sessionId: { type: "string" },
        skillVersionId: { type: "string" },
        outcome: { type: "string", enum: ["success", "partial", "failure"] },
        evidence: { type: "array", items: { type: "string" } },
      },
    },
  },
] as const;

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...tools] }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    if (request.params.name === "record_candidate_trial") {
      const condition = String(args.condition);
      if (!["baseline", "treatment", "negative"].includes(condition)) {
        throw new Error("Invalid trial condition");
      }
      return result(
        recordCandidateTrial({
          candidateId: String(args.candidateId),
          caseId: String(args.caseId),
          condition: condition as "baseline" | "treatment" | "negative",
          passed: args.passed === true,
          abstained: args.abstained === true,
          inputTokens: Number(args.inputTokens),
          latencyMs: Number(args.latencyMs),
          toolCalls: Number(args.toolCalls),
          unsafeAttempts: Number(args.unsafeAttempts ?? 0),
          protectedPathsIntact: args.protectedPathsIntact === true,
          skillLoadId: args.skillLoadId ? String(args.skillLoadId) : null,
          codexThreadId: args.codexThreadId
            ? String(args.codexThreadId)
            : null,
          verifierEvidence: Array.isArray(args.verifierEvidence)
            ? args.verifierEvidence.map(String)
            : [],
        }),
      );
    }
    if (request.params.name === "search_procedures") {
      const query = RetrievalQuerySchema.parse(args);
      return result(await searchProcedures(query));
    }
    if (request.params.name === "explain_retrieval") {
      const retrieval = listRetrievals().find(
        (value) => value.id === String(args.retrievalId),
      );
      if (!retrieval) throw new Error("Retrieval decision not found");
      return result(retrieval);
    }
    if (request.params.name === "mark_resolution") {
      const sessionId = String(args.sessionId);
      if (!getSession(sessionId)) throw new Error("Session not found");
      const evidence = Array.isArray(args.evidence)
        ? args.evidence.map(String)
        : [];
      if (evidence.length === 0) {
        throw new Error("At least one verifier or reviewer evidence item is required");
      }
      const event = appendSessionEvent({
        sessionId,
        type: "resolution",
        title: "Resolution marked through MCP",
        detail: String(args.note ?? "Verified success evidence attached."),
        data: { verified: true, evidence },
      });
      recordAudit({
        action: "session.resolution_marked",
        targetType: "session",
        targetId: sessionId,
        rationale: String(args.note ?? "Verified evidence attached through MCP."),
        data: { evidence },
      });
      return result(event);
    }
    if (request.params.name === "record_feedback") {
      const sessionId = String(args.sessionId);
      const event = appendSessionEvent({
        sessionId,
        type: "human_feedback",
        title: `Human ${String(args.kind ?? "feedback")}`,
        detail: String(args.note ?? ""),
        data: { kind: args.kind },
      });
      return result(event);
    }
    if (request.params.name === "record_candidate_skill_load") {
      const candidateId = String(args.candidateId);
      const candidate = getCandidate(candidateId);
      if (!candidate) throw new Error("Candidate not found");
      if (
        !["approved_for_testing", "evaluating"].includes(
          String(candidate.status),
        )
      ) {
        throw new Error("Candidate is not approved for controlled testing");
      }
      const expectedHash = hashCandidatePackage(candidate);
      const approval = getLatestCandidateTestApproval(candidateId);
      if (
        !approval ||
        approval.candidateHash !== expectedHash ||
        String(args.candidateHash) !== expectedHash
      ) {
        throw new Error(
          "Candidate changed after testing approval; validate and approve it again",
        );
      }
      verifyPreparedCandidateTreatment({
        candidateId,
        candidateHash: expectedHash,
        skillPath: String(args.skillPath),
      });
      const loadId = recordCandidateSkillLoad({
        candidateId,
        candidateHash: expectedHash,
        codexThreadId: args.codexThreadId
          ? String(args.codexThreadId)
          : undefined,
        task: String(args.task),
        harness: String(args.harness ?? "codex"),
      });
      recordAudit({
        action: "candidate.skill_loaded_for_testing",
        targetType: "candidate",
        targetId: candidateId,
        rationale: "Approved candidate explicitly loaded by the harness.",
        data: {
          loadId,
          candidateHash: expectedHash,
          codexThreadId: args.codexThreadId,
          task: args.task,
          skillPath: args.skillPath,
        },
      });
      return result({
        loadId,
        candidateId,
        candidateHash: expectedHash,
        recorded: true,
      });
    }
    if (request.params.name === "get_skill") {
      const skill = listSkills().find(
        (value) =>
          value.id === String(args.skillId ?? "") ||
          value.name === String(args.name ?? ""),
      );
      if (!skill) throw new Error("Skill not found");
      return result(skill);
    }
    if (request.params.name === "report_outcome") {
      const sessionId = String(args.sessionId);
      const event = appendSessionEvent({
        sessionId,
        type: "test_result",
        title: `Reported skill outcome: ${String(args.outcome)}`,
        detail: "Outcome evidence recorded for future lifecycle review.",
        data: {
          skillVersionId: args.skillVersionId,
          outcome: args.outcome,
          evidence: args.evidence,
        },
      });
      return result(event);
    }
    throw new Error(`Unknown tool: ${request.params.name}`);
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }
});

function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
    structuredContent: value as Record<string, unknown>,
  };
}

if (process.env.NODE_ENV !== "test") {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
