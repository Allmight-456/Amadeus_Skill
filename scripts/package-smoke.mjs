import {
  mkdtempSync,
  readFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const temp = mkdtempSync(path.join(os.tmpdir(), "amadeus-package-smoke-"));
const npmEnvironment = {
  ...process.env,
  npm_config_cache: path.join(temp, "npm-cache"),
};

execFileSync("npm", ["run", "package:prepare"], {
  cwd: root,
  env: npmEnvironment,
  stdio: "inherit",
});
const packOutput = execFileSync(
  "npm",
  [
    "pack",
    "--workspace",
    "@amadeus/cli",
    "--json",
    "--pack-destination",
    temp,
  ],
  { cwd: root, encoding: "utf8", env: npmEnvironment },
);
const packed = JSON.parse(packOutput);
const packRecord = Array.isArray(packed)
  ? packed[0]
  : packed["@amadeus/cli"];
const filename = packRecord?.filename;
if (!filename) throw new Error("npm pack did not return a package filename.");
const tarball = path.join(temp, filename);

execFileSync("git", ["init", "-q", temp]);
execFileSync("npm", ["init", "-y"], {
  cwd: temp,
  env: npmEnvironment,
  stdio: "ignore",
});
execFileSync("npm", ["install", tarball], {
  cwd: temp,
  env: npmEnvironment,
  stdio: "inherit",
});
execFileSync(
  path.join(temp, "node_modules", ".bin", "amadeus"),
  ["--project", temp, "init"],
  { cwd: temp, stdio: "inherit" },
);

const codexConfig = readFileSync(
  path.join(temp, ".codex", "config.toml"),
  "utf8",
);
if (!codexConfig.includes("[mcp_servers.amadeus]")) {
  throw new Error("Package smoke failed: MCP configuration was not generated.");
}
process.stdout.write(`Package smoke passed in ${temp}.\n`);
