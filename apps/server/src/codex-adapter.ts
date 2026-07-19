import { doctorCodex, runCodexJson } from "./codex.js";
import type {
  HarnessAdapter,
  HarnessRunInput,
  HarnessRunResult,
} from "./harness.js";

export class CodexAdapter implements HarnessAdapter {
  readonly id = "codex";

  doctor() {
    return doctorCodex();
  }

  async run(input: HarnessRunInput): Promise<HarnessRunResult> {
    return await runCodexJson(input);
  }
}

const adapters = new Map<string, HarnessAdapter>([
  ["codex", new CodexAdapter()],
]);

export function getHarnessAdapter(id = "codex"): HarnessAdapter {
  const adapter = adapters.get(id);
  if (!adapter) {
    throw new Error(
      `Harness adapter '${id}' is not installed. Available adapters: ${
        [...adapters.keys()].join(", ") || "none"
      }.`,
    );
  }
  return adapter;
}

export function registerHarnessAdapter(adapter: HarnessAdapter): void {
  adapters.set(adapter.id, adapter);
}
