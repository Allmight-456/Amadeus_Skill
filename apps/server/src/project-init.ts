import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { PACKAGE_ROOT, getProjectRoot, getRuntimePaths } from "./config.js";
import { getDatabase } from "./db.js";
import { initializeProjectConfig } from "./project-config.js";

const MCP_START = "# >>> amadeus managed MCP";
const MCP_END = "# <<< amadeus managed MCP";

export function initializeProject(): {
  projectRoot: string;
  database: string;
  config: { path: string; created: boolean };
  mcp: { path: string; changed: boolean; command: string };
  gitignoreChanged: boolean;
} {
  const paths = getRuntimePaths();
  getDatabase();
  const config = initializeProjectConfig();
  const mcp = installProjectMcpConfig();
  const gitignoreChanged = ensureRuntimeIgnored();
  return {
    projectRoot: getProjectRoot(),
    database: paths.database,
    config,
    mcp,
    gitignoreChanged,
  };
}

export function projectMcpConfigured(): boolean {
  const configPath = getRuntimePaths().codexConfig;
  if (!existsSync(configPath)) return false;
  return readFileSync(configPath, "utf8").includes(MCP_START);
}

export function prepareEvaluationEnvironment(input: {
  evaluationRepo: string;
  controlProject?: string;
}): { path: string; changed: boolean; command: string } {
  const evaluationRepo = path.resolve(input.evaluationRepo);
  const controlProject = path.resolve(input.controlProject ?? getProjectRoot());
  if (!existsSync(evaluationRepo)) {
    throw new Error(`Evaluation repository does not exist: ${evaluationRepo}`);
  }
  return writeMcpConfig({
    configPath: path.join(evaluationRepo, ".codex", "config.toml"),
    controlProject,
    cwd: evaluationRepo,
    approveSkillLoadReceipt: true,
  });
}

function installProjectMcpConfig(): {
  path: string;
  changed: boolean;
  command: string;
} {
  const paths = getRuntimePaths();
  return writeMcpConfig({
    configPath: paths.codexConfig,
    controlProject: paths.projectRoot,
    cwd: paths.projectRoot,
  });
}

function writeMcpConfig(input: {
  configPath: string;
  controlProject: string;
  cwd: string;
  approveSkillLoadReceipt?: boolean;
}): { path: string; changed: boolean; command: string } {
  const mcpEntry = path.join(PACKAGE_ROOT, "dist", "mcp.js");
  const block = [
    MCP_START,
    "[mcp_servers.amadeus]",
    `command = ${JSON.stringify(process.execPath)}`,
    `args = [${[
      mcpEntry,
      "--project",
      input.controlProject,
    ]
      .map((value) => JSON.stringify(value))
      .join(", ")}]`,
    `cwd = ${JSON.stringify(input.cwd)}`,
    ...(input.approveSkillLoadReceipt
      ? [
          "",
          "[mcp_servers.amadeus.tools.record_candidate_skill_load]",
          'approval_mode = "approve"',
        ]
      : []),
    MCP_END,
  ].join("\n");
  mkdirSync(path.dirname(input.configPath), { recursive: true });
  const current = existsSync(input.configPath)
    ? readFileSync(input.configPath, "utf8")
    : "";
  const escapedStart = escapeRegExp(MCP_START);
  const escapedEnd = escapeRegExp(MCP_END);
  const managed = new RegExp(`${escapedStart}[\\s\\S]*?${escapedEnd}`, "m");
  const existingTable =
    /^\[mcp_servers\.amadeus\]\s*$[\s\S]*?(?=^\[(?!mcp_servers\.amadeus\])|\s*$)/m;
  const next = managed.test(current)
    ? current.replace(managed, block)
    : existingTable.test(current)
      ? current.replace(existingTable, `${block}\n`)
      : `${current.trimEnd()}${current.trim() ? "\n\n" : ""}${block}\n`;
  const changed = next !== current;
  if (changed) writeFileSync(input.configPath, next);
  return {
    path: input.configPath,
    changed,
    command: `${process.execPath} ${mcpEntry}`,
  };
}

function ensureRuntimeIgnored(): boolean {
  const gitignore = path.join(getProjectRoot(), ".gitignore");
  const current = existsSync(gitignore) ? readFileSync(gitignore, "utf8") : "";
  if (
    current
      .split(/\r?\n/)
      .map((line) => line.trim())
      .includes(".amadeus/")
  ) {
    return false;
  }
  const next = `${current.trimEnd()}${current.trim() ? "\n" : ""}.amadeus/\n`;
  writeFileSync(gitignore, next);
  return true;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
