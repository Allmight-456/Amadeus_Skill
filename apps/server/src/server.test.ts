import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { closeDatabase } from "./db.js";
import { buildServer } from "./server.js";

let app: FastifyInstance;

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  app = await buildServer();
});

afterAll(async () => {
  await app.close();
  closeDatabase();
});

describe("Amadeus local API", () => {
  it("reports native ChatGPT-authenticated Codex without an API key", async () => {
    const response = await app.inject({ method: "GET", url: "/api/health" });
    const health = response.json();

    expect(response.statusCode).toBe(200);
    expect(health.product).toBe("Amadeus");
    expect(health.apiKeyUsed).toBe(false);
    expect(health.codex.authMethod).not.toBe("api-key");
  });

  it("selects a compatible high-confidence procedure", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/retrieval/search",
      payload: {
        task: "Fix DetachedInstanceError when serializing an Order after its session closes",
        errorSignature: "sqlalchemy.orm.exc.DetachedInstanceError",
        language: "python",
        frameworks: ["sqlalchemy"],
        harness: "codex",
      },
    });
    const decision = response.json();

    expect(response.statusCode).toBe(200);
    expect(decision.abstained).toBe(false);
    expect(decision.candidates[0].name).toBe(
      "fix-sqlalchemy-detached-instance",
    );
  });

  it("abstains when hard compatibility filters fail", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/retrieval/search",
      payload: {
        task: "Fix a Django model serialization error",
        errorSignature: "django.core.exceptions.ValidationError",
        language: "python",
        frameworks: ["django"],
        harness: "codex",
      },
    });
    const decision = response.json();

    expect(response.statusCode).toBe(200);
    expect(decision.abstained).toBe(true);
    expect(decision.candidates[0].excluded).toBe(true);
  });

  it("replays the golden path without credit use", async () => {
    const response = await app.inject({ method: "POST", url: "/api/replay" });

    expect(response.statusCode).toBe(202);
    expect(response.json().sessionId).toMatch(/^session_/);
  });
});
