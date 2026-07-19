import type { SessionEvent } from "@amadeus/contracts";

export type HarnessRunResult = {
  exitCode: number;
  threadId: string | null;
  finalMessage: string;
  usage: {
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
  };
  stderr: string;
};

export type HarnessRunInput = {
  sessionId: string;
  cwd: string;
  prompt: string;
  onEvent?: (
    event: Omit<SessionEvent, "id" | "sequence" | "createdAt">,
  ) => void;
};

export interface HarnessAdapter {
  readonly id: string;
  doctor(): {
    installed: boolean;
    authenticated: boolean;
    liveReady: boolean;
    messages: string[];
  };
  run(input: HarnessRunInput): Promise<HarnessRunResult>;
}
