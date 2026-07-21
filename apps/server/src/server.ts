import { existsSync } from "node:fs";
import path from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import {
  ArtifactKindSchema,
  LifecycleStatusSchema,
  RetrievalQuerySchema,
} from "@amadeus/contracts";
import {
  classifyCandidateSource,
  createReviewedCandidate,
} from "./candidate-authoring.js";
import {
  approveCandidateForTesting,
  prepareCandidateTreatment,
  validateCandidateForTesting,
} from "./candidate-validation.js";
import {
  addCandidateComment,
  appendSessionEvent,
  dashboardSnapshot,
  getCandidate,
  getSession,
  listCandidateComments,
  listCandidates,
  listEvaluations,
  listSessionEvents,
  listSessions,
  listSkills,
  promoteCandidate,
  recordAudit,
} from "./db.js";
import { getProjectRoot, getRuntimePaths } from "./config.js";
import { doctorCodex } from "./codex.js";
import { subscribeToSession } from "./events.js";
import { transitionSkill } from "./lifecycle.js";
import { projectMcpConfigured } from "./project-init.js";
import { replayGoldenPath } from "./replay.js";
import { searchProcedures } from "./retrieval.js";
import { startLiveSession } from "./session-runner.js";
import {
  finalizeCandidateEvaluation,
  recordCandidateTrial,
} from "./evaluation.js";

export async function buildServer() {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });

  app.get("/api/health", async () => ({
    status: "ok",
    product: "Amadeus",
    tagline:
      "Amadeus turns verified Codex runs into agent skills that earn their place.",
    codex: doctorCodex(),
    projectRoot: getProjectRoot(),
    storage: "node:sqlite + FTS5",
    mcpConfigured: projectMcpConfigured(),
    apiKeyUsed: false,
  }));

  app.get("/api/dashboard", async () => dashboardSnapshot());
  app.get("/api/sessions", async () => listSessions());
  app.get<{ Params: { id: string } }>("/api/sessions/:id", async (request, reply) => {
    const session = getSession(request.params.id);
    if (!session) return reply.code(404).send({ error: "Session not found" });
    return {
      ...session,
      events: listSessionEvents(session.id),
    };
  });

  app.get<{ Params: { id: string } }>(
    "/api/sessions/:id/events",
    async (request, reply) => {
      const session = getSession(request.params.id);
      if (!session) return reply.code(404).send({ error: "Session not found" });
      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      for (const event of listSessionEvents(session.id)) {
        reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
      }
      const unsubscribe = subscribeToSession(session.id, (event) => {
        reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
      });
      request.raw.on("close", unsubscribe);
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/candidates/:id/validate",
    async (request, reply) => {
      try {
        return validateCandidateForTesting(request.params.id);
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
  );

  app.post<{
    Params: { id: string };
    Body: {
      reviewer?: string;
      rationale?: string;
      confirmed?: boolean;
    };
  }>("/api/candidates/:id/approve-testing", async (request, reply) => {
    try {
      if (request.body?.confirmed !== true) {
        return reply
          .code(400)
          .send({ error: "Explicit testing approval is required." });
      }
      return approveCandidateForTesting({
        candidateId: request.params.id,
        reviewer: request.body.reviewer ?? "",
        rationale: request.body.rationale ?? "",
      });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{
    Params: { id: string };
    Body: { treatmentRepo?: string };
  }>("/api/candidates/:id/prepare-treatment", async (request, reply) => {
    try {
      if (!request.body?.treatmentRepo?.trim()) {
        return reply.code(400).send({ error: "Treatment repository is required." });
      }
      return prepareCandidateTreatment({
        candidateId: request.params.id,
        treatmentRepo: request.body.treatmentRepo,
      });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{
    Body: {
      task?: string;
      repoPath?: string;
      consent?: boolean;
      mode?: "live" | "replay";
    };
  }>("/api/sessions", async (request, reply) => {
    if (request.body?.mode === "replay") {
      return reply.code(202).send({ sessionId: await replayGoldenPath() });
    }
    if (!request.body?.task || !request.body.repoPath) {
      return reply
        .code(400)
        .send({ error: "task and repoPath are required for live sessions" });
    }
    try {
      const sessionId = await startLiveSession({
        task: request.body.task,
        repoPath: path.resolve(request.body.repoPath),
        consent: request.body.consent === true,
      });
      return reply.code(202).send({ sessionId });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{ Params: { id: string }; Body: { evidence?: string[]; note?: string } }>(
    "/api/sessions/:id/resolution",
    async (request, reply) => {
      const evidence = request.body?.evidence ?? [];
      if (evidence.length === 0) {
        return reply
          .code(400)
          .send({ error: "Verified evidence is required." });
      }
      const event = appendSessionEvent({
        sessionId: request.params.id,
        type: "resolution",
        title: "Resolution marked by reviewer",
        detail: request.body.note ?? "Verified evidence attached.",
        data: { verified: true, evidence },
      });
      recordAudit({
        action: "session.resolution_marked",
        targetType: "session",
        targetId: request.params.id,
        rationale: request.body.note ?? "Verified evidence attached.",
        data: { evidence },
      });
      return reply.code(201).send(event);
    },
  );

  app.post("/api/replay", async (_request, reply) =>
    reply.code(202).send({ sessionId: await replayGoldenPath() }),
  );

  app.get("/api/candidates", async () => listCandidates());
  app.post<{
    Body: {
      sessionId?: string;
      filePath?: string;
    };
  }>("/api/candidates/classify", async (request, reply) => {
    try {
      if (Boolean(request.body?.sessionId) === Boolean(request.body?.filePath)) {
        return reply
          .code(400)
          .send({ error: "Choose exactly one source." });
      }
      const source = request.body.sessionId
        ? ({ type: "session", sessionId: request.body.sessionId } as const)
        : ({ type: "file", filePath: request.body.filePath ?? "" } as const);
      return classifyCandidateSource(source);
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
  app.post<{
    Body: {
      sessionId?: string;
      filePath?: string;
      artifactKind?: string;
      reviewer?: string;
      rationale?: string;
      confirmed?: boolean;
      newVersion?: boolean;
    };
  }>("/api/candidates/create", async (request, reply) => {
    try {
      if (Boolean(request.body?.sessionId) === Boolean(request.body?.filePath)) {
        return reply
          .code(400)
          .send({ error: "Choose exactly one source." });
      }
      const source = request.body.sessionId
        ? ({ type: "session", sessionId: request.body.sessionId } as const)
        : ({ type: "file", filePath: request.body.filePath ?? "" } as const);
      const recommendation = classifyCandidateSource(source);
      const artifactKind = ArtifactKindSchema.parse(
        request.body.artifactKind ?? recommendation.kind,
      );
      const result = await createReviewedCandidate({
        source,
        artifactKind,
        recommendation,
        reviewer: request.body.reviewer ?? "",
        rationale: request.body.rationale ?? "",
        confirmed: request.body.confirmed === true,
        newVersion: request.body.newVersion === true,
      });
      return reply.code(result.created ? 201 : 200).send(result);
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
  app.get<{ Params: { id: string } }>(
    "/api/candidates/:id",
    async (request, reply) => {
      const candidate = getCandidate(request.params.id);
      if (!candidate) return reply.code(404).send({ error: "Candidate not found" });
      return {
        ...candidate,
        comments: listCandidateComments(request.params.id),
      };
    },
  );

  app.post<{
    Params: { id: string };
    Body: { memberId?: string; body?: string };
  }>("/api/candidates/:id/comments", async (request, reply) => {
    if (!request.body?.memberId || !request.body.body?.trim()) {
      return reply.code(400).send({ error: "memberId and body are required" });
    }
    addCandidateComment(
      request.params.id,
      request.body.memberId,
      request.body.body,
    );
    return reply.code(201).send({ ok: true });
  });

  app.get("/api/evaluations", async () => listEvaluations());
  app.post<{
    Params: { id: string };
    Body: {
      caseId?: string;
      condition?: "baseline" | "treatment" | "negative";
      passed?: boolean;
      abstained?: boolean;
      inputTokens?: number;
      latencyMs?: number;
      toolCalls?: number;
      unsafeAttempts?: number;
      protectedPathsIntact?: boolean;
      skillLoadId?: string;
      codexThreadId?: string;
      verifierEvidence?: string[];
    };
  }>("/api/candidates/:id/trials", async (request, reply) => {
    try {
      if (!request.body?.caseId || !request.body.condition) {
        return reply.code(400).send({ error: "caseId and condition are required." });
      }
      return reply.code(201).send(
        recordCandidateTrial({
          candidateId: request.params.id,
          caseId: request.body.caseId,
          condition: request.body.condition,
          passed: request.body.passed === true,
          abstained: request.body.abstained === true,
          inputTokens: request.body.inputTokens ?? 0,
          latencyMs: request.body.latencyMs ?? 0,
          toolCalls: request.body.toolCalls ?? 0,
          unsafeAttempts: request.body.unsafeAttempts ?? 0,
          protectedPathsIntact:
            request.body.protectedPathsIntact === true,
          skillLoadId: request.body.skillLoadId ?? null,
          codexThreadId: request.body.codexThreadId ?? null,
          verifierEvidence: request.body.verifierEvidence ?? [],
        }),
      );
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
  app.post<{ Params: { id: string } }>(
    "/api/candidates/:id/evaluations/finalize",
    async (request, reply) => {
      try {
        return finalizeCandidateEvaluation(request.params.id);
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
  );
  app.get("/api/skills", async () => listSkills());
  app.post<{
    Params: { id: string };
    Body: { actorId?: string; rationale?: string };
  }>("/api/candidates/:id/promote", async (request, reply) => {
    try {
      if (!request.body?.actorId || !request.body.rationale?.trim()) {
        return reply
          .code(400)
          .send({ error: "Named reviewer and rationale are required." });
      }
      const versionId = promoteCandidate(
        request.params.id,
        request.body.actorId,
        request.body.rationale,
      );
      return reply.code(201).send({ versionId });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{
    Params: { id: string };
    Body: { target?: string; actorId?: string; rationale?: string };
  }>("/api/skills/:id/transition", async (request, reply) => {
    try {
      const target = LifecycleStatusSchema.parse(request.body?.target);
      if (!request.body?.actorId || !request.body.rationale?.trim()) {
        return reply
          .code(400)
          .send({ error: "Named reviewer and rationale are required." });
      }
      transitionSkill({
        skillId: request.params.id,
        target,
        actorId: request.body.actorId,
        rationale: request.body.rationale,
      });
      return reply.send({ ok: true });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{ Body: unknown }>("/api/retrieval/search", async (request, reply) => {
    try {
      const query = RetrievalQuerySchema.parse(request.body);
      return await searchProcedures(query);
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  const webDist = getRuntimePaths().webDist;
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      wildcard: false,
    });
    app.setNotFoundHandler((_request, reply) =>
      reply.sendFile("index.html"),
    );
  }
  return app;
}
