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

function installProjectMcpConfig(): {
  path: string;
  changed: boolean;
  command: string;
} {
  const paths = getRuntimePaths();
  const mcpEntry = path.join(PACKAGE_ROOT, "dist", "mcp.js");
  const block = [
    MCP_START,
    "[mcp_servers.amadeus]",
    `command = ${JSON.stringify(process.execPath)}`,
    `args = [${[
      mcpEntry,
      "--project",
      paths.projectRoot,
    ]
      .map((value) => JSON.stringify(value))
      .join(", ")}]`,
    `cwd = ${JSON.stringify(paths.projectRoot)}`,
    MCP_END,
  ].join("\n");
  mkdirSync(path.dirname(paths.codexConfig), { recursive: true });
  const current = existsSync(paths.codexConfig)
    ? readFileSync(paths.codexConfig, "utf8")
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
  if (changed) writeFileSync(paths.codexConfig, next);
  return {
    path: paths.codexConfig,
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
