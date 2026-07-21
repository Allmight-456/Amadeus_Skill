---
name: migrate-legacy-node-sass-to-dart-sass
description: "Migrate npm-based React or JavaScript repositories from Node Sass tooling or a handwritten SCSS compiler to maintained Dart Sass CLI commands while preserving build/watch behavior, generated styling, lockfile integrity, and unrelated worktree changes. Do not use for projects already using maintained Dart Sass correctly, non-Sass build failures, or framework migrations unrelated to Sass tooling."
---

# Migrate legacy Sass tooling

Use this skill when an npm project must replace `node-sass`, `node-sass-chokidar`, or a handwritten Sass compiler with the maintained `sass` package.

## Procedure

1. Read repository instructions and inspect `git status` before editing. Record protected paths and pre-existing changes.
2. Inspect `package.json`, the lockfile, Sass-related scripts, SCSS entry points, partials, imports, and generated CSS destinations.
3. Identify the rejected or obsolete path completely: dependencies, npm scripts, custom compiler files, and lockfile entries.
4. Add `sass` as a development dependency through npm so package metadata and the lockfile remain synchronized.
5. Replace build and watch commands with direct Sass CLI commands. Preserve the existing entry-point/output mapping and avoid standalone output for partials.
6. Remove a handwritten compiler only after no npm script or source reference uses it. Do not replace it with another custom parser.
7. Compile the SCSS and compare generated CSS with the prior tracked output. Investigate semantic differences; do not dismiss them as formatting without evidence.
8. Run `npm ci`, then `npm run build`. Run repository-relevant checks plus `git diff --check`.
9. Review the final diff and status. Confirm protected files and unrelated changes were not modified.

## Decisions

- Use directory mapping only when it recreates exactly the intended generated files; otherwise use explicit `input.scss:output.css` pairs.
- Preserve watch behavior with Sass CLI watch mode, including rebuilds caused by imported partials.
- Keep `sass` in `devDependencies` unless the deployment architecture compiles assets after production-only installation.
- Generate the lockfile with package-manager tooling. Never hand-construct an uncertain transitive dependency graph.
- If network access blocks dependency resolution, report the environmental blocker and retain only changes whose lockfile consistency can be proven.

## Examples

Positive: Replace `node-sass-chokidar` and `scripts/build-css.js` with the `sass` package and Sass CLI build/watch scripts, preserve generated CSS, then verify `npm ci` and `npm run build`.

Negative: Change product-card colors and spacing in SCSS. This is stylesheet authoring, not a compiler migration, so do not use this skill.
