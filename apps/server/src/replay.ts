import { CODEX_MODEL, getProjectRoot } from "./config.js";
import { demoEvents } from "./demo-data.js";
import {
  appendSessionEvent,
  createSession,
  updateSession,
} from "./db.js";
import { publishSessionEvent } from "./events.js";

export async function replayGoldenPath(): Promise<string> {
  const session = createSession({
    task: "Replay: Fix DetachedInstanceError during SQLAlchemy response serialization",
    repoPath: getProjectRoot(),
    mode: "replay",
    consent: true,
    model: CODEX_MODEL,
  });
  updateSession(session.id, { status: "running" });
  for (const source of demoEvents) {
    const event = appendSessionEvent({
      sessionId: session.id,
      type: source.type,
      title: source.title,
      detail: source.detail,
      data: { ...source.data, replay: true },
    });
    publishSessionEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  updateSession(session.id, {
    status: "completed",
    threadId: "replay-no-live-thread",
    summary:
      "Deterministic replay completed without network or Codex credit usage.",
    endedAt: new Date().toISOString(),
  });
  return session.id;
}
