import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import type { SessionEvent } from "@amadeus/contracts";
import { CODEX_MODEL } from "./config.js";
import { codexChildEnvironment, redactText, redactUnknown } from "./redaction.js";
import { id, now } from "./utils.js";

export type CodexDoctor = {
  installed: boolean;
  version: string | null;
  authenticated: boolean;
  authMethod: "chatgpt" | "api-key" | "unknown" | "none";
  model: string;
  modelAvailable: boolean | null;
  liveReady: boolean;
  messages: string[];
};

export type CodexJsonEvent = Record<string, unknown> & { type?: string };

export type CodexRunResult = {
  exitCode: number;
  threadId: string | null;
  events: CodexJsonEvent[];
  normalized: Array<Omit<SessionEvent, "id" | "sequence" | "createdAt">>;
  finalMessage: string;
  usage: {
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
  };
  stderr: string;
};

type CommandInvocation = {
  command: string;
  args: string[];
};

export function doctorCodex(): CodexDoctor {
  const codex = codexCommand(["--version"]);
  const versionResult = spawnSync(codex.command, codex.args, {
    encoding: "utf8",
    env: codexChildEnvironment(),
  });
  const installed = versionResult.status === 0;
  const version = installed
    ? redactText((versionResult.stdout || versionResult.stderr).trim())
    : null;
  if (!installed) {
    return {
      installed: false,
      version,
      authenticated: false,
      authMethod: "none",
      model: CODEX_MODEL,
      modelAvailable: null,
      liveReady: false,
      messages: ["Codex CLI was not found on PATH. Replay mode remains available."],
    };
  }

  const auth = codexCommand(["login", "status"]);
  const authResult = spawnSync(auth.command, auth.args, {
    encoding: "utf8",
    env: codexChildEnvironment(),
  });
  const authText = `${authResult.stdout}\n${authResult.stderr}`;
  const authenticated = authResult.status === 0;
  const authMethod = /using ChatGPT/i.test(authText)
    ? "chatgpt"
    : /API key/i.test(authText)
      ? "api-key"
      : authenticated
        ? "unknown"
        : "none";
  const modelAvailable = configuredModelAvailable();
  const liveReady =
    installed &&
    authenticated &&
    authMethod === "chatgpt" &&
    modelAvailable !== false;
  const messages: string[] = [];
  if (authMethod === "api-key") {
    messages.push(
      "API-key authentication is intentionally disabled. Run `codex login` and sign in with ChatGPT.",
    );
  } else if (!authenticated) {
    messages.push(
      "Codex is not authenticated. Run `codex login`; replay mode remains available.",
    );
  } else if (authMethod === "chatgpt") {
    messages.push("Native Codex CLI is authenticated with ChatGPT.");
  }
  if (modelAvailable === false) {
    messages.push(
      `Configured model ${CODEX_MODEL} is not advertised by this Codex installation.`,
    );
  }

  return {
    installed,
    version,
    authenticated,
    authMethod,
    model: CODEX_MODEL,
    modelAvailable,
    liveReady,
    messages,
  };
}

function configuredModelAvailable(): boolean | null {
  const codexHome =
    process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");
  const cachePath = path.join(codexHome, "models_cache.json");
  if (!existsSync(cachePath)) return null;
  try {
    const payload = JSON.parse(readFileSync(cachePath, "utf8")) as {
      models?: Array<{ slug?: string }>;
    };
    return Boolean(
      payload.models?.some((model) => model.slug === CODEX_MODEL),
    );
  } catch {
    return null;
  }
}

export async function runCodexJson(input: {
  sessionId: string;
  cwd: string;
  prompt: string;
  sandbox?: "read-only" | "workspace-write";
  outputSchemaPath?: string;
  stdinContext?: string;
  onEvent?: (
    event: Omit<SessionEvent, "id" | "sequence" | "createdAt">,
  ) => void;
}): Promise<CodexRunResult> {
  if (!existsSync(input.cwd)) {
    throw new Error(`Codex working directory does not exist: ${input.cwd}`);
  }
  const doctor = doctorCodex();
  if (!doctor.liveReady) {
    throw new Error(doctor.messages.join(" ") || "Codex live mode is not ready.");
  }

  const args = [
    "exec",
    "-m",
    CODEX_MODEL,
    "--json",
    "--ephemeral",
    "--sandbox",
    input.sandbox ?? "workspace-write",
    "-C",
    input.cwd,
  ];
  if (input.outputSchemaPath) {
    args.push("--output-schema", input.outputSchemaPath);
  }
  args.push(input.prompt);
  const codex = codexCommand(args);

  return await new Promise<CodexRunResult>((resolve, reject) => {
    const child = spawn(codex.command, codex.args, {
      cwd: input.cwd,
      env: codexChildEnvironment(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    const events: CodexJsonEvent[] = [];
    const normalized: Array<
      Omit<SessionEvent, "id" | "sequence" | "createdAt">
    > = [];
    let threadId: string | null = null;
    let finalMessage = "";
    let stderr = "";
    let usage = {
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
    };

    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      if (!line.trim()) return;
      try {
        const event = redactUnknown(JSON.parse(line)) as CodexJsonEvent;
        events.push(event);
        if (event.type === "thread.started") {
          threadId = String(event.thread_id ?? "");
        }
        if (event.type === "turn.completed") {
          const eventUsage = (event.usage ?? {}) as Record<string, unknown>;
          usage = {
            inputTokens: Number(eventUsage.input_tokens ?? 0),
            cachedInputTokens: Number(eventUsage.cached_input_tokens ?? 0),
            outputTokens: Number(eventUsage.output_tokens ?? 0),
          };
        }
        const item = event.item as Record<string, unknown> | undefined;
        if (
          event.type === "item.completed" &&
          item?.type === "agent_message" &&
          typeof item.text === "string"
        ) {
          finalMessage = redactText(item.text);
        }
        const normalizedEvent = normalizeCodexEvent(input.sessionId, event);
        if (normalizedEvent) {
          normalized.push(normalizedEvent);
          input.onEvent?.(normalizedEvent);
        }
      } catch {
        stderr += `Ignored non-JSON Codex output: ${redactText(line)}\n`;
      }
    });

    child.stderr.on("data", (chunk) => {
      stderr += redactText(String(chunk));
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        threadId,
        events,
        normalized,
        finalMessage,
        usage,
        stderr: stderr.trim(),
      });
    });

    if (input.stdinContext) child.stdin.write(input.stdinContext);
    child.stdin.end();
  });
}

function codexCommand(args: string[]): CommandInvocation {
  const resolved = resolveCodexExecutable();
  if (process.platform === "win32" && resolved?.toLowerCase().endsWith(".ps1")) {
    return {
      command: "powershell.exe",
      args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolved, ...args],
    };
  }
  return {
    command: resolved ?? "codex",
    args,
  };
}

function resolveCodexExecutable(): string | null {
  const pathEntries = (process.env.PATH ?? "")
    .split(path.delimiter)
    .filter(Boolean);
  const names =
    process.platform === "win32"
      ? ["codex.ps1", "codex.cmd", "codex.exe"]
      : ["codex"];
  for (const entry of pathEntries) {
    for (const name of names) {
      const candidate = path.join(entry, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function normalizeCodexEvent(
  sessionId: string,
  event: CodexJsonEvent,
): Omit<SessionEvent, "id" | "sequence" | "createdAt"> | null {
  const type = String(event.type ?? "");
  const item = (event.item ?? {}) as Record<string, unknown>;
  const base = { sessionId, data: redactUnknown(event) };

  if (type === "thread.started") {
    return {
      ...base,
      type: "task_started",
      title: "Codex thread started",
      detail: `Native ${CODEX_MODEL} thread ${String(event.thread_id ?? "")}`,
    };
  }
  if (type === "item.started" && item.type === "command_execution") {
    return {
      ...base,
      type: "command",
      title: "Command started",
      detail: redactText(String(item.command ?? "")),
    };
  }
  if (type === "item.completed" && item.type === "command_execution") {
    return {
      ...base,
      type: "command",
      title:
        String(item.status) === "completed"
          ? "Command completed"
          : "Command failed",
      detail: redactText(String(item.command ?? "")),
    };
  }
  if (type === "item.completed" && item.type === "file_change") {
    return {
      ...base,
      type: "file_change",
      title: "Files changed",
      detail: "Codex produced a workspace patch.",
    };
  }
  if (type === "item.started" && item.type === "mcp_tool_call") {
    return {
      ...base,
      type: "tool_call",
      title: `MCP tool: ${String(item.tool ?? item.name ?? "unknown")}`,
    };
  }
  if (type === "item.completed" && item.type === "mcp_tool_call") {
    return {
      ...base,
      type: "tool_result",
      title: `MCP result: ${String(item.tool ?? item.name ?? "unknown")}`,
    };
  }
  if (type === "item.completed" && item.type === "agent_message") {
    return {
      ...base,
      type: "agent_message",
      title: "Codex response",
      detail: redactText(String(item.text ?? "")).slice(0, 2_000),
    };
  }
  if (type === "turn.completed") {
    return {
      ...base,
      type: "usage",
      title: "Codex turn completed",
      detail: "Usage and completion evidence captured.",
    };
  }
  if (type === "turn.failed" || type === "error") {
    return {
      ...base,
      type: "failed",
      title: "Codex turn failed",
      detail: redactText(String(event.message ?? "Unknown failure")),
    };
  }

  // Reasoning items are intentionally excluded from persistence.
  return null;
}
