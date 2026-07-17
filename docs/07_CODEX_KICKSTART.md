# 7. Native Codex CLI operation

## Goal

Run Amadeus through the installed native Codex CLI, using the user’s existing
ChatGPT login and no OpenAI API key.

## Verify the boundary

```bash
codex --version
codex login status
npm run amadeus -- doctor
```

Live mode is ready only when the final command reports:

```text
installed: true
authenticated: true
authMethod: chatgpt
apiKeyUsed: false
```

If Codex is unavailable or not logged in with ChatGPT, use replay mode. Amadeus
must not fall back to an API key.

## Bootstrap

With Node 24 LTS, npm 12, Git, `uv`, and Codex installed:

```bash
npm run bootstrap
npm run dev
```

The bootstrap is local-first: npm workspaces, compiled TypeScript, SQLite/FTS5,
seed replay, and a workspace-cached quantized embedding model. Failure to
download the embedding model does not block setup because deterministic local
retrieval remains available.

## Captured live session

The target must be a Git repository. Capture requires an explicit consent flag:

```bash
npm run amadeus -- run \
  --repo /absolute/path/to/repository \
  --task "Describe the repository task" \
  --consent
```

Amadeus invokes the equivalent of:

```bash
codex exec \
  -m gpt-5.6-sol \
  --json \
  --ephemeral \
  --sandbox workspace-write \
  -C /absolute/path/to/repository \
  "Describe the repository task"
```

The child environment removes `OPENAI_API_KEY` and `CODEX_API_KEY`. Amadeus
normalizes observable task, command, tool, file-change, message, failure, and
usage events after redaction. It intentionally does not persist reasoning
items.

## Distillation

A completed run is not automatically learnable. A reviewer must attach verified
success evidence before invoking distillation. GPT-5.6 then receives the
redacted session and a strict candidate JSON schema. The resulting candidate
still requires human review and matched evaluation.

## Evaluation

Portable replay:

```bash
npm run amadeus -- eval \
  --candidate candidate_detached_instance
```

Six live GPT-5.6 trials:

```bash
npm run amadeus -- eval \
  --candidate candidate_detached_instance \
  --live \
  --confirm-credit-use
```

The explicit confirmation prevents accidental Codex allowance use. Live
evaluation creates three clean baseline Git workspaces and three clean
candidate-enabled workspaces. Each trial runs the deterministic verifier and
checks that protected test and project files remain unchanged.

## MCP server

After a build, run:

```bash
node apps/server/dist/mcp.js
```

The stdio server exposes a deliberately small surface:

- `search_procedures`
- `explain_retrieval`
- `mark_resolution`
- `record_feedback`
- `get_skill`
- `report_outcome`

MCP is the portable retrieval and control surface; it is not the sole telemetry
source.

## Replay and portability

```bash
npm run demo:replay
```

Replay never invokes Codex, never uses credits, and does not need network
access. macOS is the supported live hackathon host; the compiled local web app
and replay are intended to remain portable.

## `/feedback` and commits

At the appropriate handoff, the user submits `/feedback` in the Codex session
where most core functionality was built. Only the receipt/session ID returned
after that submission belongs in the hackathon form. It is not interchangeable
with a `codex exec` thread ID.

The published hackathon requirement asks for one majority-work Session ID; it
does not require `/feedback` after every session or before every commit. Git
commits still require explicit user authorization. A
`Codex-Session-ID: <feedback-receipt-id>` trailer may be added for provenance
after the receipt exists, but it is optional and does not replace the required
submission-form field. Never commit credentials.
