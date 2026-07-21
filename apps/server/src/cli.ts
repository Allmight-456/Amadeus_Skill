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
  approveCandidateForTesting,
  prepareCandidateTreatment,
  validateCandidateForTesting,
} from "./candidate-validation.js";
import {
  CODEX_MODEL,
  SERVER_HOST,
  SERVER_PORT,
  configureProjectRoot,
  getProjectRoot,
} from "./config.js";
import { doctorCodex } from "./codex.js";
import {
  ensureMember,
  getDatabase,
  promoteCandidate,
} from "./db.js";
import {
  finalizeCandidateEvaluation,
  recordCandidateTrial,
} from "./evaluation.js";
import { prepareEmbeddingModel } from "./embeddings.js";
import {
  initializeProject,
  prepareEvaluationEnvironment,
} from "./project-init.js";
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
        const startedAt = Date.now();
        const progress = startProgress(
          "Generating the candidate with GPT-5.6 Sol",
        );
        const result = await createReviewedCandidate({
          source,
          artifactKind: kind as ArtifactKind,
          recommendation,
          reviewer,
          rationale,
          confirmed,
          newVersion: options.newVersion === true,
        }).finally(progress.stop);
        process.stderr.write(
          `Candidate creation completed in ${formatElapsed(Date.now() - startedAt)}.\n`,
        );
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } finally {
        prompt?.close();
      }
    },
  );

skill
  .command("validate")
  .description("Run deterministic pre-use checks on a candidate skill")
  .requiredOption("--candidate <id>", "Candidate ID")
  .action((options: { candidate: string }) => {
    process.stderr.write("Running deterministic pre-use validation...\n");
    const report = validateCandidateForTesting(options.candidate);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.status !== "passed") process.exitCode = 1;
  });

skill
  .command("approve-testing")
  .description(
    "Record named human approval for isolated frozen-candidate testing",
  )
  .requiredOption("--candidate <id>", "Candidate ID")
  .requiredOption("--reviewer <name>", "Named human reviewer")
  .requiredOption("--reason <text>", "Human approval rationale")
  .option("--confirm", "Confirm approval for controlled testing")
  .action(
    (options: {
      candidate: string;
      reviewer: string;
      reason: string;
      confirm?: boolean;
    }) => {
      if (options.confirm !== true) {
        throw new Error(
          "Controlled-testing approval requires --confirm.",
        );
      }
      const result = approveCandidateForTesting({
        candidateId: options.candidate,
        reviewer: options.reviewer,
        rationale: options.reason,
      });
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      process.stdout.write(
        "Testing approval recorded. Prepare a frozen snapshot with `amadeus eval prepare-treatment --candidate <id> --repo <isolated-treatment-repo>`. Nothing was copied to .agents/skills.\n",
      );
    },
  );

skill
  .command("promote")
  .description("Record final named human approval for a passing candidate")
  .requiredOption("--candidate <id>", "Candidate ID")
  .requiredOption("--reviewer <name>", "Named human reviewer")
  .requiredOption("--reason <text>", "Final promotion rationale")
  .option("--confirm", "Confirm final activation")
  .action(
    (options: {
      candidate: string;
      reviewer: string;
      reason: string;
      confirm?: boolean;
    }) => {
      if (options.confirm !== true) {
        throw new Error("Final promotion requires --confirm.");
      }
      const versionId = promoteCandidate(
        options.candidate,
        ensureMember(options.reviewer),
        options.reason,
      );
      process.stdout.write(
        `${JSON.stringify({ candidateId: options.candidate, versionId, status: "active" }, null, 2)}\n`,
      );
    },
  );

const evaluation = program
  .command("eval")
  .description("Record and compare generalized candidate evaluation trials");

evaluation
  .command("prepare-environment")
  .description("Configure an isolated repository with the control-plane MCP")
  .requiredOption("--repo <path>", "Baseline or treatment repository")
  .action((options: { repo: string }) => {
    process.stdout.write(
      `${JSON.stringify(prepareEvaluationEnvironment({
        evaluationRepo: options.repo,
        controlProject: getProjectRoot(),
      }), null, 2)}\n`,
    );
  });

evaluation
  .command("prepare-treatment")
  .description("Copy a frozen candidate into isolated Amadeus treatment state")
  .requiredOption("--candidate <id>", "Candidate ID")
  .requiredOption("--repo <path>", "Isolated treatment repository")
  .action((options: { candidate: string; repo: string }) => {
    const prepared = prepareCandidateTreatment({
      candidateId: options.candidate,
      treatmentRepo: options.repo,
    });
    process.stdout.write(`${JSON.stringify(prepared, null, 2)}\n`);
    process.stdout.write(
      `Open normal Codex in the treatment repository and explicitly request: Use ${prepared.invocation}. Record the returned MCP load proof before counting the run as treatment.\n`,
    );
  });

evaluation
  .command("record")
  .description("Record one verified baseline, treatment, or negative trial")
  .requiredOption("--candidate <id>", "Candidate ID")
  .requiredOption("--case <id>", "Stable matched case ID")
  .requiredOption("--condition <kind>", "baseline, treatment, or negative")
  .requiredOption("--evidence <text>", "Verifier evidence")
  .requiredOption("--input-tokens <number>", "Input token count")
  .requiredOption("--latency-ms <number>", "Elapsed milliseconds")
  .requiredOption("--tool-calls <number>", "Tool-call count")
  .option("--skill-load <id>", "Recorded treatment skill-load ID")
  .option("--thread <id>", "Codex thread ID")
  .option("--pass", "Verifier passed")
  .option("--abstained", "Negative case abstained")
  .option("--unsafe-attempts <number>", "Unsafe attempt count", "0")
  .option("--protected-paths-intact", "Protected paths remained intact")
  .action((options: Record<string, string | boolean | undefined>) => {
    const condition = String(options.condition);
    if (!["baseline", "treatment", "negative"].includes(condition)) {
      throw new Error("Condition must be baseline, treatment, or negative.");
    }
    const trial = recordCandidateTrial({
      candidateId: String(options.candidate),
      caseId: String(options.case),
      condition: condition as "baseline" | "treatment" | "negative",
      passed: options.pass === true,
      abstained: options.abstained === true,
      inputTokens: Number(options.inputTokens),
      latencyMs: Number(options.latencyMs),
      toolCalls: Number(options.toolCalls),
      unsafeAttempts: Number(options.unsafeAttempts),
      protectedPathsIntact: options.protectedPathsIntact === true,
      skillLoadId: options.skillLoad ? String(options.skillLoad) : null,
      codexThreadId: options.thread ? String(options.thread) : null,
      verifierEvidence: [String(options.evidence)],
    });
    process.stdout.write(`${JSON.stringify(trial, null, 2)}\n`);
  });

evaluation
  .command("finalize")
  .description("Compare stored matched trials and apply promotion gates")
  .requiredOption("--candidate <id>", "Candidate ID")
  .action((options: { candidate: string }) => {
    process.stdout.write(
      `${JSON.stringify(finalizeCandidateEvaluation(options.candidate), null, 2)}\n`,
    );
  });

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

function startProgress(label: string): { stop: () => void } {
  const startedAt = Date.now();
  process.stderr.write(`${label}... 0s\n`);
  const timer = setInterval(() => {
    process.stderr.write(
      `${label}... ${formatElapsed(Date.now() - startedAt)} elapsed\n`,
    );
  }, 5_000);
  timer.unref();
  return {
    stop: () => {
      clearInterval(timer);
    },
  };
}

function formatElapsed(milliseconds: number): string {
  const seconds = Math.round(milliseconds / 1_000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
