import { CODEX_MODEL } from "./config.js";
import { getHarnessAdapter } from "./codex-adapter.js";
import {
  appendSessionEvent,
  createSession,
  listActiveSkillVersions,
  updateSession,
} from "./db.js";
import { publishSessionEvent } from "./events.js";
import { searchProcedures } from "./retrieval.js";

export async function startLiveSession(input: {
  task: string;
  repoPath: string;
  consent: boolean;
}): Promise<string> {
  if (!input.consent) {
    throw new Error("Live capture requires explicit session-scoped consent.");
  }
  const session = createSession({
    task: input.task,
    repoPath: input.repoPath,
    mode: "live",
    consent: input.consent,
    model: CODEX_MODEL,
  });
  updateSession(session.id, { status: "running" });
  void execute(session.id, input.task, input.repoPath);
  return session.id;
}

async function execute(
  sessionId: string,
  task: string,
  repoPath: string,
): Promise<void> {
  try {
    const adapter = getHarnessAdapter("codex");
    const retrieval = await searchProcedures({
      task,
      errorSignature: "",
      language: "",
      frameworks: [],
      repositoryScope: repoPath,
      harness: "codex",
      tools: [],
      versions: {},
      changedSymbols: [],
      changedPaths: [],
    });
    const retrievalEvent = appendSessionEvent({
      sessionId,
      type: "retrieval",
      title: retrieval.abstained
        ? "Retrieval abstained"
        : "Active procedure selected",
      detail: retrieval.explanation,
      data: {
        retrievalId: retrieval.id,
        selectedSkillId: retrieval.selectedSkillId,
        selectedSkillVersionId: retrieval.selectedSkillVersionId,
        threshold: retrieval.threshold,
        margin: retrieval.margin,
      },
    });
    publishSessionEvent(retrievalEvent);
    const activeSkill = retrieval.selectedSkillVersionId
      ? listActiveSkillVersions().find(
          (value) =>
            value.skillVersionId === retrieval.selectedSkillVersionId,
        )
      : undefined;
    const result = await adapter.run({
      sessionId,
      cwd: repoPath,
      prompt: [
        task,
        "",
        "Work inside the selected repository only.",
        "Do not disable validation or modify protected tests to manufacture success.",
        "Run the relevant verifier and report concrete evidence.",
        ...(activeSkill
          ? [
              "",
              `Amadeus selected the active procedure ${activeSkill.name}:`,
              activeSkill.spec.skill.body,
            ]
          : []),
      ].join("\n"),
      onEvent: (source) => {
        const event = appendSessionEvent(source);
        publishSessionEvent(event);
      },
    });
    updateSession(sessionId, {
      status: result.exitCode === 0 ? "completed" : "failed",
      threadId: result.threadId,
      summary:
        result.finalMessage.slice(0, 500) ||
        (result.exitCode === 0
          ? "Codex run completed."
          : `Codex run failed: ${result.stderr}`),
      endedAt: new Date().toISOString(),
    });
    const completed = appendSessionEvent({
      sessionId,
      type: result.exitCode === 0 ? "completed" : "failed",
      title:
        result.exitCode === 0 ? "Captured session completed" : "Captured session failed",
      detail:
        result.exitCode === 0
          ? "Review verifier evidence before marking a resolution."
          : result.stderr,
      data: {
        threadId: result.threadId,
        usage: result.usage,
        exitCode: result.exitCode,
      },
    });
    publishSessionEvent(completed);
  } catch (error) {
    updateSession(sessionId, {
      status: "failed",
      summary: error instanceof Error ? error.message : String(error),
      endedAt: new Date().toISOString(),
    });
    const failed = appendSessionEvent({
      sessionId,
      type: "failed",
      title: "Live capture failed closed",
      detail: error instanceof Error ? error.message : String(error),
      data: {},
    });
    publishSessionEvent(failed);
  }
}
