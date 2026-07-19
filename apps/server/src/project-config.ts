import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getRuntimePaths } from "./config.js";
import { compileSafeRegex } from "./safe-regex.js";

const RedactionPatternSchema = z.object({
  name: z.string().min(1),
  pattern: z.string().min(1).max(256),
  flags: z.string().regex(/^[imu]*$/).default("i"),
  replacement: z.string().default("[REDACTED]"),
});

const ProjectConfigSchema = z.object({
  schemaVersion: z.literal(1),
  harness: z.string().default("codex"),
  capture: z.object({
    excludePaths: z.array(z.string()).default([
      ".git",
      ".amadeus",
      "node_modules",
    ]),
  }),
  retrieval: z.object({
    threshold: z.number().min(0).max(1).default(0.72),
    margin: z.number().min(0).max(1).default(0.1),
  }),
  redaction: z.object({
    patterns: z.array(RedactionPatternSchema).default([]),
  }),
});

export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;
export type CustomRedactionPattern = z.infer<typeof RedactionPatternSchema>;

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  schemaVersion: 1,
  harness: "codex",
  capture: {
    excludePaths: [".git", ".amadeus", "node_modules"],
  },
  retrieval: {
    threshold: 0.72,
    margin: 0.1,
  },
  redaction: {
    patterns: [],
  },
};

export function loadProjectConfig(): ProjectConfig {
  const configPath = getRuntimePaths().projectConfig;
  if (!existsSync(configPath)) return DEFAULT_PROJECT_CONFIG;
  try {
    const parsed = ProjectConfigSchema.parse(
      JSON.parse(readFileSync(configPath, "utf8")),
    );
    for (const value of parsed.redaction.patterns) {
      compileSafeRegex(value.pattern, value.flags);
    }
    return parsed;
  } catch (error) {
    throw new Error(
      `Invalid ${path.basename(configPath)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function initializeProjectConfig(): {
  path: string;
  created: boolean;
} {
  const configPath = getRuntimePaths().projectConfig;
  if (existsSync(configPath)) {
    loadProjectConfig();
    return { path: configPath, created: false };
  }
  mkdirSync(path.dirname(configPath), { recursive: true });
  writeFileSync(
    configPath,
    `${JSON.stringify(DEFAULT_PROJECT_CONFIG, null, 2)}\n`,
  );
  return { path: configPath, created: true };
}
