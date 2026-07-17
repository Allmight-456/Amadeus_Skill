const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_OPENAI_KEY]"],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "[REDACTED_GITHUB_TOKEN]"],
  [/\b(api[_-]?key|token|password|secret)\s*[:=]\s*["']?[^"'\s,;]+/gi, "$1=[REDACTED]"],
  [/Authorization:\s*Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Authorization: Bearer [REDACTED]"],
];

const SENSITIVE_ENV_KEYS = new Set([
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "ANTHROPIC_API_KEY",
  "GITHUB_TOKEN",
  "AWS_SECRET_ACCESS_KEY",
]);

export function redactText(input: string): string {
  return SECRET_PATTERNS.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    input,
  );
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
