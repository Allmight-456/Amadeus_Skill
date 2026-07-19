import { rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import serverPackage from "../apps/server/package.json" with { type: "json" };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverRoot = path.join(root, "apps", "server");
const outdir = path.join(serverRoot, "dist");

rmSync(outdir, { recursive: true, force: true });

await build({
  absWorkingDir: serverRoot,
  alias: {
    "@amadeus/contracts": path.join(
      root,
      "packages",
      "contracts",
      "src",
      "index.ts",
    ),
  },
  bundle: true,
  entryPoints: {
    cli: "src/cli.ts",
    index: "src/index.ts",
    mcp: "src/mcp.ts",
  },
  entryNames: "[name]",
  external: Object.keys(serverPackage.dependencies),
  format: "esm",
  legalComments: "none",
  logLevel: "info",
  outdir,
  platform: "node",
  sourcemap: true,
  target: "node24",
});
