import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = path.resolve(here, "../../..");
export const AMADEUS_HOME = path.resolve(
  process.env.AMADEUS_HOME ?? path.join(REPO_ROOT, ".amadeus"),
);
export const DATABASE_PATH =
  process.env.AMADEUS_DATABASE ?? path.join(AMADEUS_HOME, "amadeus.db");
export const ARTIFACTS_DIR = path.join(AMADEUS_HOME, "artifacts");
export const MODEL_CACHE_DIR = path.join(AMADEUS_HOME, "models");
export const TRIALS_DIR = path.join(AMADEUS_HOME, "trials");
export const SKILL_CANDIDATES_DIR = path.join(REPO_ROOT, "skills", "candidates");
export const SERVER_HOST = process.env.AMADEUS_HOST ?? "127.0.0.1";
export const SERVER_PORT = Number(process.env.AMADEUS_PORT ?? 8787);
export const WEB_DIST = path.join(REPO_ROOT, "apps/web/dist");
export const CODEX_MODEL =
  process.env.AMADEUS_CODEX_MODEL ?? "gpt-5.6-sol";

export function ensureRuntimeDirectories(): void {
  for (const directory of [
    AMADEUS_HOME,
    ARTIFACTS_DIR,
    MODEL_CACHE_DIR,
    TRIALS_DIR,
  ]) {
    mkdirSync(directory, { recursive: true });
  }
}
