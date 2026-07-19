#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ArtifactKindSchema, type ArtifactKind } from "@amadeus/contracts";
import { Command } from "commander";
import {
  classifyCandidateSource,
  createReviewedCandidate,
} from "./candidate-authoring.js";
import {
  CODEX_MODEL,
  SERVER_HOST,
  SERVER_PORT,
  configureProjectRoot,
  getProjectRoot,
} from "./config.js";
import { doctorCodex } from "./codex.js";
import { getDatabase } from "./db.js";
import { prepareEmbeddingModel } from "./embeddings.js";
import { initializeProject } from "./project-init.js";
import { buildServer } from "./server.js";
import { startLiveSession } from "./session-runner.js";

configureFromArguments(process.argv);

const program = new Command()
  .name("amadeus")
  .description(
    "Turn verified Codex runs into agent skills that earn their place.",
  )
  .version("1.1.0")
  .option(
    "--project <path>",
    "Project root; defaults to the nearest Git repository",
  );

program
  .command("doctor")
  .description("Verify local storage, MCP setup, and native Codex")
  .action(async () => {
    getDatabase();
    process.stdout.write(
      `${JSON.stringify(
        {
          product: "Amadeus",
          projectRoot: getProjectRoot(),
          codex: doctorCodex(),
          model: CODEX_MODEL,
          retrieval: await prepareEmbeddingModel(),
          apiKeyUsed: false,
        },
        null,
        2,
      )}\n`,
    );
  });

program
  .command("init")
  .description("Initialize project-local storage and Codex MCP configuration")
  .action(() => {
    const result = initializeProject();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.stdout.write(
      "Restart Codex, then run `codex mcp list` to confirm the Amadeus stdio server.\n",
    );
  });

program
  .command("dashboard")
  .alias("serve")
  .description("Start the single local dashboard and API process")
  .action(async () => {
    if (await dashboardIsRunning()) {
      process.stdout.write(
        `Amadeus is already running at http://${SERVER_HOST}:${SERVER_PORT}\n`,
      );
      return;
    }
    const app = await buildServer();
    await app.listen({ host: SERVER_HOST, port: SERVER_PORT });
  });

program
  .command("run")
  .description("Start a human-consented captured native Codex session")
  .requiredOption("--task <text>", "Task for Codex")
  .option("--repo <path>", "Target Git repository; defaults to project root")
  .option("--consent", "Confirm session-scoped capture consent")
  .action(
    async (options: { repo?: string; task: string; consent?: boolean }) => {
      const sessionId = await startLiveSession({
        task: options.task,
        repoPath: options.repo ?? getProjectRoot(),
        consent: options.consent === true,
      });
      process.stdout.write(
        `${JSON.stringify({
          sessionId,
          next: `amadeus skill create --from-session ${sessionId}`,
        })}\n`,
      );
    },
  );

const skill = program
  .command("skill")
  .description("Create and inspect local skill or script candidates");

skill
  .command("create")
  .description("Classify, generate, review, and save a local preview candidate")
  .option("--from-session <id>", "Captured Amadeus session")
  .option("--from-file <path>", "Project-local source file")
  .option(
    "--kind <kind>",
    "skill, script, skill_with_script, reference, or episodic",
  )
  .option("--reviewer <name>", "Named human reviewer")
  .option("--reason <text>", "Human rationale for candidate generation")
  .option("--confirm", "Confirm the selected source outcome is valid")
  .option("--new-version", "Create a new candidate even when the source matches")
  .action(
    async (options: {
      fromSession?: string;
      fromFile?: string;
      kind?: string;
      reviewer?: string;
      reason?: string;
      confirm?: boolean;
      newVersion?: boolean;
    }) => {
      if (Boolean(options.fromSession) === Boolean(options.fromFile)) {
        throw new Error(
          "Choose exactly one source: --from-session or --from-file.",
        );
      }
      const source = options.fromSession
        ? ({ type: "session", sessionId: options.fromSession } as const)
        : ({ type: "file", filePath: options.fromFile ?? "" } as const);
      const recommendation = classifyCandidateSource(source);
      process.stdout.write(
        `Recommended artifact: ${recommendation.kind}\n${recommendation.rationale}\n`,
      );

      const interactive = process.stdin.isTTY && process.stdout.isTTY;
      const prompt = interactive
        ? createInterface({ input, output })
        : undefined;
      try {
        const kind = ArtifactKindSchema.parse(
          options.kind ??
            (await ask(
              prompt,
              `Artifact kind [${recommendation.kind}]: `,
              recommendation.kind,
            )),
        );
        const reviewer =
          options.reviewer ??
          (await ask(prompt, "Reviewer name: ", ""));
        const rationale =
          options.reason ??
          (await ask(prompt, "Why is this reusable or worth keeping? ", ""));
        const confirmed =
          options.confirm === true ||
          (await ask(prompt, "Confirm the source outcome is valid? [y/N]: ", "n"))
            .toLowerCase()
            .startsWith("y");
        const result = await createReviewedCandidate({
          source,
          artifactKind: kind as ArtifactKind,
          recommendation,
          reviewer,
          rationale,
          confirmed,
          newVersion: options.newVersion === true,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } finally {
        prompt?.close();
      }
    },
  );

await program.parseAsync(process.argv);

async function ask(
  prompt: ReturnType<typeof createInterface> | undefined,
  question: string,
  fallback: string,
): Promise<string> {
  if (!prompt) {
    if (fallback) return fallback;
    throw new Error(
      "Non-interactive candidate creation requires --reviewer, --reason, --confirm, and optionally --kind.",
    );
  }
  const value = (await prompt.question(question)).trim();
  return value || fallback;
}

async function dashboardIsRunning(): Promise<boolean> {
  try {
    const response = await fetch(
      `http://${SERVER_HOST}:${SERVER_PORT}/api/health`,
      { signal: AbortSignal.timeout(500) },
    );
    return response.ok;
  } catch {
    return false;
  }
}

function configureFromArguments(args: string[]): void {
  const index = args.indexOf("--project");
  const value = args[index + 1];
  if (index >= 0 && value) {
    configureProjectRoot(value);
  }
}
