#!/usr/bin/env node
import { Command } from "commander";
import { CODEX_MODEL, SERVER_HOST, SERVER_PORT } from "./config.js";
import { doctorCodex } from "./codex.js";
import { getDatabase } from "./db.js";
import { prepareEmbeddingModel } from "./embeddings.js";
import { runLiveEvaluation, runReplayEvaluation } from "./evaluation.js";
import { replayGoldenPath } from "./replay.js";
import { buildServer } from "./server.js";
import { startLiveSession } from "./session-runner.js";

const program = new Command()
  .name("amadeus")
  .description(
    "Turn verified Codex runs into agent skills that earn their place.",
  )
  .version("1.0.0");

program
  .command("doctor")
  .description("Verify local storage and the native Codex CLI boundary")
  .action(() => {
    getDatabase();
    process.stdout.write(
      `${JSON.stringify(
        {
          product: "Amadeus",
          codex: doctorCodex(),
          model: CODEX_MODEL,
          apiKeyUsed: false,
          replayReady: true,
        },
        null,
        2,
      )}\n`,
    );
  });

program
  .command("setup")
  .description("Initialize SQLite, seed replay data, and cache local embeddings")
  .option("--offline", "Do not download the local embedding model")
  .action(async (options: { offline?: boolean }) => {
    getDatabase();
    const model = await prepareEmbeddingModel(!options.offline);
    process.stdout.write(
      `${JSON.stringify({ storage: "ready", replay: "ready", model }, null, 2)}\n`,
    );
  });

program
  .command("serve")
  .description("Start the local Amadeus API and dashboard")
  .action(async () => {
    const app = await buildServer();
    await app.listen({ host: SERVER_HOST, port: SERVER_PORT });
  });

program
  .command("replay")
  .description("Replay the deterministic SQLAlchemy golden path")
  .action(async () => {
    const sessionId = await replayGoldenPath();
    process.stdout.write(
      `${JSON.stringify({ sessionId, creditUsed: false, networkUsed: false })}\n`,
    );
  });

program
  .command("run")
  .description("Start an opted-in captured native Codex session")
  .requiredOption("--repo <path>", "Target Git repository")
  .requiredOption("--task <text>", "Task for Codex")
  .option("--consent", "Confirm session-scoped capture consent")
  .action(
    async (options: { repo: string; task: string; consent?: boolean }) => {
      const sessionId = await startLiveSession({
        task: options.task,
        repoPath: options.repo,
        consent: options.consent === true,
      });
      process.stdout.write(`${JSON.stringify({ sessionId })}\n`);
    },
  );

program
  .command("eval")
  .description("Run a candidate evaluation")
  .requiredOption("--candidate <id>", "Candidate id")
  .option("--live", "Run six real GPT-5.6 Sol trials")
  .option(
    "--confirm-credit-use",
    "Explicitly confirm six live trials consume Codex allowance",
  )
  .action(
    async (options: {
      candidate: string;
      live?: boolean;
      confirmCreditUse?: boolean;
    }) => {
      const evaluationId = options.live
        ? await runLiveEvaluation({
            candidateId: options.candidate,
            confirmCreditUse: options.confirmCreditUse === true,
          })
        : await runReplayEvaluation(options.candidate);
      process.stdout.write(`${JSON.stringify({ evaluationId })}\n`);
    },
  );

await program.parseAsync(process.argv);
