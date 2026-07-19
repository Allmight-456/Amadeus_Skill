import {
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = path.join(root, "apps", "server");
const webDist = path.join(root, "apps", "web", "dist");
const serverDist = path.join(server, "dist");

if (!existsSync(serverDist) || !existsSync(webDist)) {
  throw new Error("Build the server and dashboard before preparing the npm package.");
}

const dashboard = path.join(server, "dashboard");
const assets = path.join(server, "assets");
rmSync(dashboard, { recursive: true, force: true });
rmSync(assets, { recursive: true, force: true });
mkdirSync(dashboard, { recursive: true });
mkdirSync(assets, { recursive: true });
cpSync(webDist, dashboard, { recursive: true });
cpSync(
  path.join(root, "fixtures", "schemas", "candidate-skill.json"),
  path.join(assets, "candidate-skill.json"),
);

process.stderr.write(
  `Prepared @amadeus/cli assets in ${path.relative(root, server)}.\n`,
);
