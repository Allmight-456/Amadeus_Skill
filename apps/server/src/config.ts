import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const PACKAGE_ROOT = path.resolve(here, "..");
export const SOURCE_REPO_ROOT = path.resolve(PACKAGE_ROOT, "../..");
export const SERVER_HOST = process.env.AMADEUS_HOST ?? "127.0.0.1";
export const SERVER_PORT = Number(process.env.AMADEUS_PORT ?? 8787);
export const CODEX_MODEL =
  process.env.AMADEUS_CODEX_MODEL ?? "gpt-5.6-sol";

let projectRoot = detectProjectRoot(
  process.env.AMADEUS_PROJECT ?? process.cwd(),
);

export type RuntimePaths = {
  projectRoot: string;
  home: string;
  database: string;
  artifacts: string;
  trials: string;
  skillCandidates: string;
  skillReviews: string;
  scriptCandidates: string;
  webDist: string;
  candidateSchema: string;
  projectConfig: string;
  codexConfig: string;
};

export function configureProjectRoot(input: string): string {
  projectRoot = detectProjectRoot(input);
  process.env.AMADEUS_PROJECT = projectRoot;
  return projectRoot;
}

export function getProjectRoot(): string {
  return projectRoot;
}

export function getRuntimePaths(): RuntimePaths {
  const home = path.resolve(
    process.env.AMADEUS_HOME ?? path.join(projectRoot, ".amadeus"),
  );
  const packagedDashboard = path.join(PACKAGE_ROOT, "dashboard");
  const sourceDashboard = path.join(SOURCE_REPO_ROOT, "apps", "web", "dist");
  const packagedSchema = path.join(
    PACKAGE_ROOT,
    "assets",
    "candidate-skill.json",
  );
  const sourceSchema = path.join(
    SOURCE_REPO_ROOT,
    "fixtures",
    "schemas",
    "candidate-skill.json",
  );
  return {
    projectRoot,
    home,
    database: path.resolve(
      process.env.AMADEUS_DATABASE ?? path.join(home, "amadeus.db"),
    ),
    artifacts: path.join(home, "artifacts"),
    trials: path.join(home, "trials"),
    skillCandidates: path.join(projectRoot, "skills", "candidates"),
    skillReviews: path.join(projectRoot, "skills", "reviews"),
    scriptCandidates: path.join(projectRoot, "scripts", "candidates"),
    webDist: existsSync(packagedDashboard)
      ? packagedDashboard
      : sourceDashboard,
    candidateSchema: existsSync(packagedSchema) ? packagedSchema : sourceSchema,
    projectConfig: path.join(projectRoot, "amadeus.config.json"),
    codexConfig: path.join(projectRoot, ".codex", "config.toml"),
  };
}

export function ensureRuntimeDirectories(): RuntimePaths {
  const paths = getRuntimePaths();
  for (const directory of [
    paths.home,
    paths.artifacts,
    paths.trials,
    paths.skillCandidates,
    paths.skillReviews,
    paths.scriptCandidates,
  ]) {
    mkdirSync(directory, { recursive: true });
  }
  return paths;
}

function detectProjectRoot(input: string): string {
  const resolved = path.resolve(input);
  const result = spawnSync(
    "git",
    ["-C", resolved, "rev-parse", "--show-toplevel"],
    { encoding: "utf8" },
  );
  if (result.status === 0 && result.stdout.trim()) {
    return path.resolve(result.stdout.trim());
  }
  return resolved;
}
