import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { configureProjectRoot } from "./config.js";
import {
  closeDatabase,
  createCandidate,
  createSession,
  getDatabase,
  listActiveSkillVersions,
} from "./db.js";
import { demoCandidate } from "./demo-data.js";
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
});
