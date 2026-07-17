import { describe, expect, it } from "vitest";
import {
  codexChildEnvironment,
  redactText,
  redactUnknown,
} from "./redaction.js";

describe("capture redaction", () => {
  it("redacts common credentials before persistence", () => {
    const input =
      'api_key="top-secret" Authorization: Bearer abc.def.ghi password=hunter2';
    const output = redactText(input);

    expect(output).not.toContain("top-secret");
    expect(output).not.toContain("abc.def.ghi");
    expect(output).not.toContain("hunter2");
    expect(output).toContain("api_key=[REDACTED]");
  });

  it("redacts nested sensitive environment fields", () => {
    expect(
      redactUnknown({
        safe: "visible",
        nested: { OPENAI_API_KEY: "must-not-survive" },
      }),
    ).toEqual({
      safe: "visible",
      nested: { OPENAI_API_KEY: "[REDACTED]" },
    });
  });

  it("never forwards API keys to the native Codex child process", () => {
    const environment = codexChildEnvironment({
      PATH: "/usr/bin",
      OPENAI_API_KEY: "forbidden",
      CODEX_API_KEY: "forbidden-too",
    });

    expect(environment.PATH).toBe("/usr/bin");
    expect(environment.OPENAI_API_KEY).toBeUndefined();
    expect(environment.CODEX_API_KEY).toBeUndefined();
  });
});
