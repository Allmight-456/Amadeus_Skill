import { loadProjectConfig } from "./project-config.js";
import { compileSafeRegex } from "./safe-regex.js";

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_OPENAI_KEY]"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[REDACTED_GITHUB_TOKEN]"],
  [/\bnpm_[A-Za-z0-9]{24,}\b/g, "[REDACTED_NPM_TOKEN]"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, "[REDACTED_SLACK_TOKEN]"],
  [/\bAKIA[A-Z0-9]{16}\b/g, "[REDACTED_AWS_ACCESS_KEY]"],
  [/\b(api[_-]?key|token|password|secret)\s*[:=]\s*["']?[^"'\s,;]+/gi, "$1=[REDACTED]"],
  [/Authorization:\s*Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Authorization: Bearer [REDACTED]"],
  [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    "[REDACTED_PRIVATE_KEY]",
  ],
];

const SENSITIVE_ENV_KEYS = new Set([
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "ANTHROPIC_API_KEY",
  "GITHUB_TOKEN",
  "AWS_SECRET_ACCESS_KEY",
]);

export function redactText(input: string): string {
  const defaultsApplied = SECRET_PATTERNS.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    input,
  );
  return loadProjectConfig().redaction.patterns.reduce((value, pattern) => {
    const validated = compileSafeRegex(pattern.pattern, pattern.flags);
    const expression = new RegExp(validated.source, `${validated.flags}g`);
    return value.replace(expression, pattern.replacement);
  }, defaultsApplied);
}

export function redactUnknown<T>(input: T): T {
  if (typeof input === "string") return redactText(input) as T;
  if (Array.isArray(input)) return input.map(redactUnknown) as T;
  if (input && typeof input === "object") {
    return Object.fromEntries(
      Object.entries(input as Record<string, unknown>).map(([key, value]) => [
        key,
        SENSITIVE_ENV_KEYS.has(key.toUpperCase())
          ? "[REDACTED]"
          : redactUnknown(value),
      ]),
    ) as T;
  }
  return input;
}

export function codexChildEnvironment(
  source: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const environment = { ...source };
  delete environment.OPENAI_API_KEY;
  delete environment.CODEX_API_KEY;
  return environment;
}
