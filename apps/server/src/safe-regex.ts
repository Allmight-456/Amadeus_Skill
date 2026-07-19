import type { RegexPattern, RetrievalQuery } from "@amadeus/contracts";

const MAX_INPUT_LENGTH = 20_000;
const UNSUPPORTED = [
  {
    pattern: /\(\?(?:[=!<]|P<)/,
    reason: "lookarounds and named groups are not supported",
  },
  { pattern: /\\[1-9]/, reason: "backreferences are not supported" },
  {
    pattern: /\([^)]*[*+][^)]*\)[*+{]/,
    reason: "nested repetition is not supported",
  },
  {
    pattern: /(?:[*+]|\{\d+(?:,\d*)?\})[*+{]/,
    reason: "stacked repetition is not supported",
  },
] as const;

export function compileSafeRegex(
  pattern: string,
  flags = "i",
): RegExp {
  if (!pattern || pattern.length > 256) {
    throw new Error("Regex patterns must contain 1 to 256 characters.");
  }
  if (!/^[imu]*$/.test(flags)) {
    throw new Error("Only the i, m, and u regex flags are supported.");
  }
  for (const rule of UNSUPPORTED) {
    if (rule.pattern.test(pattern)) {
      throw new Error(`Unsafe regex rejected: ${rule.reason}.`);
    }
  }
  return new RegExp(pattern, [...new Set(flags)].join(""));
}

export function validateRegexPatterns(patterns: RegexPattern[]): string[] {
  const errors: string[] = [];
  for (const value of patterns) {
    try {
      compileSafeRegex(value.pattern, value.flags);
    } catch (error) {
      errors.push(
        `${value.name}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return errors;
}

export function matchesRetrievalPattern(
  value: RegexPattern,
  query: RetrievalQuery,
): boolean {
  const expression = compileSafeRegex(value.pattern, value.flags);
  return patternInputs(value, query).some((input) =>
    expression.test(input.slice(0, MAX_INPUT_LENGTH)),
  );
}

function patternInputs(
  value: RegexPattern,
  query: RetrievalQuery,
): string[] {
  if (value.target === "task") return [query.task];
  if (value.target === "error_signature") return [query.errorSignature];
  if (value.target === "changed_path") return query.changedPaths;
  if (value.target === "changed_symbol") return query.changedSymbols;
  return [
    query.task,
    query.errorSignature,
    ...query.changedPaths,
    ...query.changedSymbols,
  ];
}
