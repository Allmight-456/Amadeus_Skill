import { existsSync } from "node:fs";
import path from "node:path";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import {
  LifecycleStatusSchema,
  RetrievalQuerySchema,
} from "@amadeus/contracts";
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
import { WEB_DIST } from "./config.js";
import { doctorCodex } from "./codex.js";
import { distillSession } from "./distillation.js";
import { runLiveEvaluation, runReplayEvaluation } from "./evaluation.js";
import { subscribeToSession } from "./events.js";
import { transitionSkill } from "./lifecycle.js";
import { replayGoldenPath } from "./replay.js";
import { searchProcedures } from "./retrieval.js";
import { startLiveSession } from "./session-runner.js";

export async function buildServer() {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test" });
  await app.register(cors, { origin: true });

  app.get("/api/health", async () => ({
    status: "ok",
    product: "Amadeus",
    tagline:
      "Amadeus turns verified Codex runs into agent skills that earn their place.",
    codex: doctorCodex(),
    storage: "sqlite",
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

  app.post<{ Params: { id: string } }>(
    "/api/sessions/:id/distill",
    async (request, reply) => {
      try {
        return reply
          .code(202)
          .send({ candidateId: await distillSession(request.params.id) });
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
  );

  app.post("/api/replay", async (_request, reply) =>
    reply.code(202).send({ sessionId: await replayGoldenPath() }),
  );

  app.get("/api/candidates", async () => listCandidates());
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

  app.post<{
    Params: { id: string };
    Body: { mode?: "replay" | "live"; confirmCreditUse?: boolean };
  }>("/api/candidates/:id/evaluate", async (request, reply) => {
    try {
      const evaluationId =
        request.body?.mode === "live"
          ? await runLiveEvaluation({
              candidateId: request.params.id,
              confirmCreditUse: request.body.confirmCreditUse === true,
            })
          : await runReplayEvaluation(request.params.id);
      return reply.code(202).send({ evaluationId });
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.get("/api/evaluations", async () => listEvaluations());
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

  if (existsSync(WEB_DIST)) {
    await app.register(fastifyStatic, {
      root: WEB_DIST,
      wildcard: false,
    });
    app.setNotFoundHandler((_request, reply) =>
      reply.sendFile("index.html"),
    );
  }
  return app;
}
