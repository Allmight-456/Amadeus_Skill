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

runNpm(["run", "package:prepare"], {
  cwd: root,
  env: npmEnvironment,
  stdio: "inherit",
});
const packOutput = runNpm(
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
runNpm(["init", "-y"], {
  cwd: temp,
  env: npmEnvironment,
  stdio: "ignore",
});
runNpm(["install", tarball], {
  cwd: temp,
  env: npmEnvironment,
  stdio: "inherit",
});
execFileSync(
  process.execPath,
  [
    path.join(temp, "node_modules", "@amadeus", "cli", "dist", "cli.js"),
    "--project",
    temp,
    "init",
  ],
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

function runNpm(args, options) {
  if (process.platform !== "win32") {
    return execFileSync("npm", args, options);
  }
  return execFileSync("cmd.exe", ["/d", "/s", "/c", ["npm", ...args].join(" ")], options);
}
