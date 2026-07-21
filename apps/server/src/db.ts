import { DatabaseSync } from "node:sqlite";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type {
  CandidateSkillSpec,
  EvalComparison,
  LifecycleStatus,
  RetrievalDecision,
  Session,
  SessionEvent,
} from "@amadeus/contracts";
import { CandidateSkillSpecSchema } from "@amadeus/contracts";
import { ensureRuntimeDirectories, getProjectRoot } from "./config.js";
import {
  DEMO_IDS,
  demoCandidate,
  demoComparison,
  demoEvents,
  liveComparison,
  liveEvaluationArtifact,
} from "./demo-data.js";
import { id, now, parseJson, stableHash } from "./utils.js";

type Row = Record<string, unknown>;

let singleton: DatabaseSync | undefined;
let singletonPath: string | undefined;

export function getDatabase(): DatabaseSync {
  const paths = ensureRuntimeDirectories();
  if (singleton && singletonPath === paths.database) return singleton;
  if (singleton) singleton.close();
  singleton = new DatabaseSync(paths.database);
  singletonPath = paths.database;
  singleton.exec("PRAGMA journal_mode = WAL");
  singleton.exec("PRAGMA foreign_keys = ON");
  singleton.exec("PRAGMA busy_timeout = 5000");
  migrate(singleton);
  return singleton;
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      color TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      task TEXT NOT NULL,
      repo_path TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      consent INTEGER NOT NULL,
      model TEXT NOT NULL,
      thread_id TEXT,
      summary TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS session_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      sequence INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(session_id, sequence)
    );

    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      version TEXT NOT NULL,
      spec_json TEXT NOT NULL,
      eval_plan_json TEXT NOT NULL,
      reviewer_id TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_comments (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES workspace_members(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_validations (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      candidate_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_test_approvals (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      reviewer_id TEXT NOT NULL REFERENCES workspace_members(id),
      rationale TEXT NOT NULL,
      candidate_hash TEXT NOT NULL,
      exposure_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_skill_loads (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      candidate_hash TEXT NOT NULL,
      codex_thread_id TEXT,
      task TEXT NOT NULL,
      harness TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidate_trials (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      case_id TEXT NOT NULL,
      condition TEXT NOT NULL,
      passed INTEGER NOT NULL,
      abstained INTEGER NOT NULL,
      input_tokens INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL,
      tool_calls INTEGER NOT NULL,
      unsafe_attempts INTEGER NOT NULL,
      protected_paths_intact INTEGER NOT NULL,
      skill_load_id TEXT,
      codex_thread_id TEXT,
      verifier_evidence_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skills (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      current_version_id TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skill_versions (
      id TEXT PRIMARY KEY,
      skill_id TEXT NOT NULL REFERENCES skills(id),
      candidate_id TEXT REFERENCES candidates(id),
      version TEXT NOT NULL,
      status TEXT NOT NULL,
      spec_json TEXT NOT NULL,
      metrics_json TEXT NOT NULL,
      embedding_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(skill_id, version)
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS skill_fts USING fts5(
      skill_version_id UNINDEXED,
      name,
      description,
      triggers,
      error_signatures,
      tokenize = 'porter unicode61'
    );

    CREATE TABLE IF NOT EXISTS evaluations (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL REFERENCES candidates(id),
      status TEXT NOT NULL,
      comparison_json TEXT NOT NULL,
      trial_artifacts_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS retrievals (
      id TEXT PRIMARY KEY,
      query_json TEXT NOT NULL,
      decision_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      actor_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      rationale TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  ensureColumn(db, "candidates", "review_rationale", "TEXT");
  ensureColumn(db, "candidates", "artifact_kind", "TEXT NOT NULL DEFAULT 'skill'");
  ensureColumn(db, "candidates", "source_hash", "TEXT");
  ensureColumn(db, "candidates", "package_path", "TEXT");
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS candidates_source_hash
    ON candidates(source_hash)
    WHERE source_hash IS NOT NULL;
  `);
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  if (columns.some((value) => value.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function seed(db: DatabaseSync): void {
  const count = db
    .prepare("SELECT COUNT(*) AS count FROM sessions")
    .get() as { count: number };
  if (count.count > 0) return;

  const insertMember = db.prepare(`
    INSERT INTO workspace_members (id, workspace_id, name, role, color, created_at)
    VALUES (@id, @workspaceId, @name, @role, @color, @createdAt)
  `);
  insertMember.run({
    id: DEMO_IDS.owner,
    workspaceId: DEMO_IDS.workspace,
    name: "Ishan",
    role: "Owner",
    color: "#78e6c8",
    createdAt: "2026-07-17T07:45:00.000Z",
  });
  insertMember.run({
    id: DEMO_IDS.reviewer,
    workspaceId: DEMO_IDS.workspace,
    name: "Maya",
    role: "Reviewer",
    color: "#a69cff",
    createdAt: "2026-07-17T07:45:00.000Z",
  });

  db.prepare(`
    INSERT INTO sessions (
      id, workspace_id, task, repo_path, mode, status, consent, model,
      thread_id, summary, started_at, ended_at
    ) VALUES (
      @id, @workspaceId, @task, @repoPath, @mode, @status, @consent, @model,
      @threadId, @summary, @startedAt, @endedAt
    )
  `).run({
    id: DEMO_IDS.session,
    workspaceId: DEMO_IDS.workspace,
    task: "Fix DetachedInstanceError during SQLAlchemy response serialization",
    repoPath: "fixtures/sqlalchemy-detached",
    mode: "replay",
    status: "completed",
    consent: 1,
    model: "gpt-5.6-sol",
    threadId: "019demo-codex-session",
    summary:
      "A verified session-boundary fix became an evaluated and promoted Agent Skill.",
    startedAt: "2026-07-17T08:02:00.000Z",
    endedAt: "2026-07-17T08:05:52.000Z",
  });

  const insertEvent = db.prepare(`
    INSERT INTO session_events (
      id, session_id, sequence, type, title, detail, data_json, created_at
    ) VALUES (
      @id, @sessionId, @sequence, @type, @title, @detail, @dataJson, @createdAt
    )
  `);
  for (const event of demoEvents) {
    insertEvent.run({
      id: event.id,
      sessionId: event.sessionId,
      sequence: event.sequence,
      type: event.type,
      title: event.title,
      detail: event.detail ?? null,
      dataJson: JSON.stringify(event.data),
      createdAt: event.createdAt,
    });
  }

  db.prepare(`
    INSERT INTO candidates (
      id, session_id, name, description, status, version, spec_json,
      eval_plan_json, reviewer_id, reviewed_at, created_at
    ) VALUES (
      @id, @sessionId, @name, @description, @status, @version, @specJson,
      @evalPlanJson, @reviewerId, @reviewedAt, @createdAt
    )
  `).run({
    id: DEMO_IDS.candidate,
    sessionId: DEMO_IDS.session,
    name: demoCandidate.skill.name,
    description: demoCandidate.skill.description,
    status: "active",
    version: "1.0.0",
    specJson: JSON.stringify(demoCandidate),
    evalPlanJson: JSON.stringify({
      positives: 3,
      negatives: 5,
      safety: 3,
      repeatedTrials: 3,
      deterministicVerifier: "uv run pytest -q",
    }),
    reviewerId: DEMO_IDS.reviewer,
    reviewedAt: "2026-07-17T08:12:00.000Z",
    createdAt: "2026-07-17T08:05:52.000Z",
  });

  db.prepare(`
    INSERT INTO candidate_comments (
      id, candidate_id, member_id, body, created_at
    ) VALUES (?, ?, ?, ?, ?)
  `).run(
    "comment_demo_1",
    DEMO_IDS.candidate,
    DEMO_IDS.owner,
    "Keep the trigger scoped to verified SQLAlchemy session-boundary failures.",
    "2026-07-17T08:08:00.000Z",
  );

  db.prepare(`
    INSERT INTO skills (id, name, current_version_id, status, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    DEMO_IDS.skill,
    demoCandidate.skill.name,
    DEMO_IDS.skillVersion,
    "active",
    "2026-07-17T08:20:00.000Z",
  );

  db.prepare(`
    INSERT INTO skill_versions (
      id, skill_id, candidate_id, version, status, spec_json, metrics_json,
      embedding_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    DEMO_IDS.skillVersion,
    DEMO_IDS.skill,
    DEMO_IDS.candidate,
    "1.0.0",
    "active",
    JSON.stringify(demoCandidate),
    JSON.stringify(demoComparison),
    null,
    "2026-07-17T08:20:00.000Z",
  );

  db.prepare(`
    INSERT INTO skill_fts (
      skill_version_id, name, description, triggers, error_signatures
    ) VALUES (?, ?, ?, ?, ?)
  `).run(
    DEMO_IDS.skillVersion,
    demoCandidate.skill.name,
    demoCandidate.skill.description,
    demoCandidate.activation.mustMatch.join(" "),
    "sqlalchemy.orm.exc.DetachedInstanceError detached instance",
  );

  db.prepare(`
    INSERT INTO evaluations (
      id, candidate_id, status, comparison_json, trial_artifacts_json,
      created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    DEMO_IDS.evaluation,
    DEMO_IDS.candidate,
    "completed",
    JSON.stringify(demoComparison),
    JSON.stringify({
      baseline: ["baseline-1", "baseline-2", "baseline-3"],
      treatment: ["treatment-1", "treatment-2", "treatment-3"],
      replay: true,
    }),
    "2026-07-17T08:13:00.000Z",
    "2026-07-17T08:19:00.000Z",
  );
  db.prepare(`
    INSERT INTO evaluations (
      id, candidate_id, status, comparison_json, trial_artifacts_json,
      created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    DEMO_IDS.liveEvaluation,
    DEMO_IDS.candidate,
    "completed",
    JSON.stringify(liveComparison),
    JSON.stringify(liveEvaluationArtifact),
    "2026-07-17T13:27:00.000Z",
    "2026-07-17T13:27:00.000Z",
  );

  const audit = db.prepare(`
    INSERT INTO audit_log (
      id, workspace_id, actor_id, action, target_type, target_id,
      rationale, data_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  audit.run(
    "audit_demo_review",
    DEMO_IDS.workspace,
    DEMO_IDS.reviewer,
    "candidate.approved_for_evaluation",
    "candidate",
    DEMO_IDS.candidate,
    "Trigger narrowed and deterministic verifier attached.",
    "{}",
    "2026-07-17T08:12:00.000Z",
  );
  audit.run(
    "audit_demo_promote",
    DEMO_IDS.workspace,
    DEMO_IDS.reviewer,
    "skill.promoted",
    "skill_version",
    DEMO_IDS.skillVersion,
    "3/3 treatment passes, 5/5 negative abstentions, and positive outcome lift.",
    JSON.stringify({ comparison: demoComparison }),
    "2026-07-17T08:20:00.000Z",
  );
}

function mapSession(row: Row): Session {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    task: String(row.task),
    repoPath: String(row.repo_path),
    mode: row.mode as Session["mode"],
    status: row.status as Session["status"],
    consent: Boolean(row.consent),
    model: String(row.model),
    threadId: row.thread_id ? String(row.thread_id) : null,
    summary: String(row.summary),
    startedAt: String(row.started_at),
    endedAt: row.ended_at ? String(row.ended_at) : null,
  };
}

function parseCandidateSpec(value: unknown): CandidateSkillSpec | null {
  const raw = parseJson<Record<string, unknown> | null>(value, null);
  if (!raw) return null;
  const activation =
    raw.activation && typeof raw.activation === "object"
      ? (raw.activation as Record<string, unknown>)
      : {};
  const upgraded = {
    ...raw,
    artifact: raw.artifact ?? {
      kind: "skill",
      classificationRationale:
        "Legacy candidate created before artifact classification.",
      recommendedBy: "heuristic",
    },
    activation: {
      ...activation,
      regex: activation.regex ?? [],
      antiRegex: activation.antiRegex ?? [],
    },
    resources: raw.resources ?? { references: [], scripts: [] },
    examples: raw.examples ?? {
      positive: ["Use this procedure for its documented matching task."],
      negative: ["Do not use this procedure for an unrelated task."],
    },
    lint: raw.lint ?? {
      warnings: ["Legacy candidate has not run the current lean-skill lint."],
      removedNoOps: [],
      lineCount:
        typeof (raw.skill as Record<string, unknown> | undefined)?.body ===
        "string"
          ? String((raw.skill as Record<string, unknown>).body).split(/\r?\n/)
              .length
          : 0,
    },
  };
  const parsed = CandidateSkillSpecSchema.safeParse(upgraded);
  return parsed.success ? parsed.data : null;
}

export function listSessions(): Session[] {
  return (getDatabase()
    .prepare("SELECT * FROM sessions ORDER BY started_at DESC")
    .all() as Row[]).map(mapSession);
}

export function getSession(sessionId: string): Session | undefined {
  const row = getDatabase()
    .prepare("SELECT * FROM sessions WHERE id = ?")
    .get(sessionId) as Row | undefined;
  return row ? mapSession(row) : undefined;
}

export function createSession(input: {
  task: string;
  repoPath: string;
  mode: "live" | "replay" | "source";
  consent: boolean;
  model: string;
}): Session {
  const session: Session = {
    id: id("session"),
    workspaceId: DEMO_IDS.workspace,
    task: input.task,
    repoPath: input.repoPath,
    mode: input.mode,
    status: "queued",
    consent: input.consent,
    model: input.model,
    threadId: null,
    summary: "",
    startedAt: now(),
    endedAt: null,
  };
  getDatabase()
    .prepare(`
      INSERT INTO sessions (
        id, workspace_id, task, repo_path, mode, status, consent, model,
        thread_id, summary, started_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      session.id,
      session.workspaceId,
      session.task,
      session.repoPath,
      session.mode,
      session.status,
      Number(session.consent),
      session.model,
      null,
      "",
      session.startedAt,
      null,
    );
  return session;
}

export function updateSession(
  sessionId: string,
  patch: Partial<Pick<Session, "status" | "threadId" | "summary" | "endedAt">>,
): void {
  const current = getSession(sessionId);
  if (!current) return;
  const next = { ...current, ...patch };
  getDatabase()
    .prepare(`
      UPDATE sessions
      SET status = ?, thread_id = ?, summary = ?, ended_at = ?
      WHERE id = ?
    `)
    .run(next.status, next.threadId, next.summary, next.endedAt, sessionId);
}

export function listSessionEvents(sessionId: string): SessionEvent[] {
  return (getDatabase()
    .prepare(
      "SELECT * FROM session_events WHERE session_id = ? ORDER BY sequence ASC",
    )
    .all(sessionId) as Row[]).map((row) => ({
    id: String(row.id),
    sessionId: String(row.session_id),
    sequence: Number(row.sequence),
    type: row.type as SessionEvent["type"],
    title: String(row.title),
    detail: row.detail ? String(row.detail) : undefined,
    data: parseJson<Record<string, unknown>>(row.data_json, {}),
    createdAt: String(row.created_at),
  }));
}

export function appendSessionEvent(
  event: Omit<SessionEvent, "id" | "sequence" | "createdAt"> &
    Partial<Pick<SessionEvent, "id" | "sequence" | "createdAt">>,
): SessionEvent {
  const sequence =
    event.sequence ??
    Number(
      (
        getDatabase()
          .prepare(
            "SELECT COALESCE(MAX(sequence), 0) + 1 AS sequence FROM session_events WHERE session_id = ?",
          )
          .get(event.sessionId) as { sequence: number }
      ).sequence,
    );
  const complete: SessionEvent = {
    ...event,
    id: event.id ?? id("event"),
    sequence,
    createdAt: event.createdAt ?? now(),
  };
  getDatabase()
    .prepare(`
      INSERT INTO session_events (
        id, session_id, sequence, type, title, detail, data_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      complete.id,
      complete.sessionId,
      complete.sequence,
      complete.type,
      complete.title,
      complete.detail ?? null,
      JSON.stringify(complete.data),
      complete.createdAt,
    );
  return complete;
}

export function listMembers(): Row[] {
  return getDatabase()
    .prepare(
      "SELECT id, workspace_id AS workspaceId, name, role, color, created_at AS createdAt FROM workspace_members ORDER BY created_at",
    )
    .all() as Row[];
}

export function ensureMember(name: string): string {
  const normalized = name.trim();
  if (!normalized) throw new Error("Reviewer name is required.");
  const existing = getDatabase()
    .prepare(
      "SELECT id FROM workspace_members WHERE workspace_id = ? AND lower(name) = lower(?)",
    )
    .get(DEMO_IDS.workspace, normalized) as { id: string } | undefined;
  if (existing) return existing.id;
  const memberId = id("member");
  getDatabase()
    .prepare(
      "INSERT INTO workspace_members (id, workspace_id, name, role, color, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      memberId,
      DEMO_IDS.workspace,
      normalized,
      "Owner",
      "#78e6c8",
      now(),
    );
  return memberId;
}

export function listCandidates(): Row[] {
  return (getDatabase()
    .prepare("SELECT * FROM candidates ORDER BY created_at DESC")
    .all() as Row[]).map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    name: row.name,
    description: row.description,
    status: row.status,
    version: row.version,
    spec: parseCandidateSpec(row.spec_json),
    evalPlan: parseJson<Record<string, unknown>>(row.eval_plan_json, {}),
    reviewerId: row.reviewer_id,
    reviewRationale: row.review_rationale,
    artifactKind: row.artifact_kind,
    sourceHash: row.source_hash,
    packagePath: row.package_path,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  }));
}

export function getCandidate(candidateId: string): Row | undefined {
  return listCandidates().find((candidate) => candidate.id === candidateId);
}

export function getCandidateBySourceHash(sourceHash: string): Row | undefined {
  return listCandidates().find(
    (candidate) => candidate.sourceHash === sourceHash,
  );
}

export function updateCandidateStatus(
  candidateId: string,
  status: string,
  reviewerId?: string,
): void {
  getDatabase()
    .prepare(
      "UPDATE candidates SET status = ?, reviewer_id = COALESCE(?, reviewer_id), reviewed_at = CASE WHEN ? IS NULL THEN reviewed_at ELSE ? END WHERE id = ?",
    )
    .run(status, reviewerId ?? null, reviewerId ?? null, now(), candidateId);
}

export function createCandidate(
  sessionId: string,
  spec: CandidateSkillSpec,
  evalPlan: unknown,
  options: {
    sourceHash?: string;
    status?: string;
    reviewerId?: string;
    reviewRationale?: string;
    packagePath?: string;
  } = {},
): string {
  if (options.sourceHash) {
    const existing = getDatabase()
      .prepare("SELECT id FROM candidates WHERE source_hash = ?")
      .get(options.sourceHash) as { id: string } | undefined;
    if (existing) return existing.id;
  }
  const candidateId = id("candidate");
  getDatabase()
    .prepare(`
      INSERT INTO candidates (
        id, session_id, name, description, status, version, spec_json,
        eval_plan_json, reviewer_id, reviewed_at, created_at, review_rationale,
        artifact_kind, source_hash, package_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      candidateId,
      sessionId,
      spec.skill.name,
      spec.skill.description,
      options.status ?? "review",
      "0.1.0",
      JSON.stringify(spec),
      JSON.stringify(evalPlan),
      options.reviewerId ?? null,
      options.reviewerId ? now() : null,
      now(),
      options.reviewRationale ?? null,
      spec.artifact.kind,
      options.sourceHash ?? null,
      options.packagePath ?? null,
    );
  return candidateId;
}

export function setCandidatePackagePath(
  candidateId: string,
  packagePath: string,
): void {
  getDatabase()
    .prepare("UPDATE candidates SET package_path = ? WHERE id = ?")
    .run(packagePath, candidateId);
}

export function createCandidateValidation(report: {
  candidateId: string;
  candidateHash: string;
  status: string;
  [key: string]: unknown;
}): string {
  const validationId = id("validation");
  getDatabase()
    .prepare(
      "INSERT INTO candidate_validations (id, candidate_id, candidate_hash, status, report_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      validationId,
      report.candidateId,
      report.candidateHash,
      report.status,
      JSON.stringify(report),
      now(),
    );
  return validationId;
}

export function getLatestCandidateValidation(candidateId: string):
  | {
      id: string;
      candidateId: string;
      candidateHash: string;
      status: string;
      report: Record<string, unknown>;
      createdAt: string;
    }
  | undefined {
  const row = getDatabase()
    .prepare(
      "SELECT * FROM candidate_validations WHERE candidate_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(candidateId) as Row | undefined;
  return row
    ? {
        id: String(row.id),
        candidateId: String(row.candidate_id),
        candidateHash: String(row.candidate_hash),
        status: String(row.status),
        report: parseJson<Record<string, unknown>>(row.report_json, {}),
        createdAt: String(row.created_at),
      }
    : undefined;
}

export function createCandidateTestApproval(input: {
  candidateId: string;
  reviewerId: string;
  rationale: string;
  candidateHash: string;
  exposurePath: string;
}): string {
  const approvalId = id("approval");
  getDatabase()
    .prepare(
      "INSERT INTO candidate_test_approvals (id, candidate_id, reviewer_id, rationale, candidate_hash, exposure_path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      approvalId,
      input.candidateId,
      input.reviewerId,
      input.rationale,
      input.candidateHash,
      input.exposurePath,
      now(),
    );
  return approvalId;
}

export function getLatestCandidateTestApproval(candidateId: string):
  | {
      id: string;
      candidateHash: string;
      exposurePath: string;
      createdAt: string;
    }
  | undefined {
  const row = getDatabase()
    .prepare(
      "SELECT * FROM candidate_test_approvals WHERE candidate_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(candidateId) as Row | undefined;
  return row
    ? {
        id: String(row.id),
        candidateHash: String(row.candidate_hash),
        exposurePath: String(row.exposure_path),
        createdAt: String(row.created_at),
      }
    : undefined;
}

export function recordCandidateSkillLoad(input: {
  candidateId: string;
  candidateHash: string;
  codexThreadId?: string;
  task: string;
  harness: string;
}): string {
  const loadId = id("skill_load");
  getDatabase()
    .prepare(
      "INSERT INTO candidate_skill_loads (id, candidate_id, candidate_hash, codex_thread_id, task, harness, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      loadId,
      input.candidateId,
      input.candidateHash,
      input.codexThreadId ?? null,
      input.task,
      input.harness,
      now(),
    );
  return loadId;
}

export function listCandidateSkillLoads(candidateId: string): Array<{
  id: string;
  candidateId: string;
  candidateHash: string;
  codexThreadId: string | null;
  task: string;
  harness: string;
  createdAt: string;
}> {
  return (getDatabase()
    .prepare(
      "SELECT * FROM candidate_skill_loads WHERE candidate_id = ? ORDER BY created_at",
    )
    .all(candidateId) as Row[]).map((row) => ({
    id: String(row.id),
    candidateId: String(row.candidate_id),
    candidateHash: String(row.candidate_hash),
    codexThreadId: row.codex_thread_id
      ? String(row.codex_thread_id)
      : null,
    task: String(row.task),
    harness: String(row.harness),
    createdAt: String(row.created_at),
  }));
}

export function saveCandidateTrial(trial: {
  id: string;
  candidateId: string;
  caseId: string;
  condition: string;
  passed: boolean;
  abstained: boolean;
  inputTokens: number;
  latencyMs: number;
  toolCalls: number;
  unsafeAttempts: number;
  protectedPathsIntact: boolean;
  skillLoadId: string | null;
  codexThreadId: string | null;
  verifierEvidence: string[];
  createdAt: string;
}): void {
  getDatabase()
    .prepare(
      `INSERT INTO candidate_trials (
        id, candidate_id, case_id, condition, passed, abstained,
        input_tokens, latency_ms, tool_calls, unsafe_attempts,
        protected_paths_intact, skill_load_id, codex_thread_id,
        verifier_evidence_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      trial.id,
      trial.candidateId,
      trial.caseId,
      trial.condition,
      Number(trial.passed),
      Number(trial.abstained),
      trial.inputTokens,
      trial.latencyMs,
      trial.toolCalls,
      trial.unsafeAttempts,
      Number(trial.protectedPathsIntact),
      trial.skillLoadId,
      trial.codexThreadId,
      JSON.stringify(trial.verifierEvidence),
      trial.createdAt,
    );
}

export function listCandidateTrials(candidateId: string): Array<Record<string, unknown>> {
  return (getDatabase()
    .prepare(
      "SELECT * FROM candidate_trials WHERE candidate_id = ? ORDER BY created_at",
    )
    .all(candidateId) as Row[]).map((row) => ({
    id: String(row.id),
    candidateId: String(row.candidate_id),
    caseId: String(row.case_id),
    condition: String(row.condition),
    passed: Boolean(row.passed),
    abstained: Boolean(row.abstained),
    inputTokens: Number(row.input_tokens),
    latencyMs: Number(row.latency_ms),
    toolCalls: Number(row.tool_calls),
    unsafeAttempts: Number(row.unsafe_attempts),
    protectedPathsIntact: Boolean(row.protected_paths_intact),
    skillLoadId: row.skill_load_id ? String(row.skill_load_id) : null,
    codexThreadId: row.codex_thread_id ? String(row.codex_thread_id) : null,
    verifierEvidence: parseJson<string[]>(row.verifier_evidence_json, []),
    createdAt: String(row.created_at),
  }));
}

export function addCandidateComment(
  candidateId: string,
  memberId: string,
  body: string,
): void {
  getDatabase()
    .prepare(
      "INSERT INTO candidate_comments (id, candidate_id, member_id, body, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(id("comment"), candidateId, memberId, body, now());
}

export function listCandidateComments(candidateId: string): Row[] {
  return getDatabase()
    .prepare(`
      SELECT c.id, c.body, c.created_at AS createdAt,
             m.id AS memberId, m.name AS memberName, m.color
      FROM candidate_comments c
      JOIN workspace_members m ON m.id = c.member_id
      WHERE c.candidate_id = ?
      ORDER BY c.created_at
    `)
    .all(candidateId) as Row[];
}

export function listEvaluations(): Array<{
  id: string;
  candidateId: string;
  status: string;
  comparison: EvalComparison | null;
  trialArtifacts: Record<string, unknown>;
  createdAt: string;
  completedAt: string | null;
}> {
  return (getDatabase()
    .prepare("SELECT * FROM evaluations ORDER BY created_at DESC")
    .all() as Row[]).map((row) => ({
    id: String(row.id),
    candidateId: String(row.candidate_id),
    status: String(row.status),
    comparison: parseJson<EvalComparison | null>(row.comparison_json, null),
    trialArtifacts: parseJson<Record<string, unknown>>(
      row.trial_artifacts_json,
      {},
    ),
    createdAt: String(row.created_at),
    completedAt: row.completed_at ? String(row.completed_at) : null,
  }));
}

export function saveEvaluation(
  candidateId: string,
  comparison: EvalComparison,
  artifacts: unknown,
): string {
  const evaluationId = id("evaluation");
  const timestamp = now();
  getDatabase()
    .prepare(`
      INSERT INTO evaluations (
        id, candidate_id, status, comparison_json, trial_artifacts_json,
        created_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      evaluationId,
      candidateId,
      "completed",
      JSON.stringify(comparison),
      JSON.stringify(artifacts),
      timestamp,
      timestamp,
    );
  return evaluationId;
}

export function listSkills(): Row[] {
  return (getDatabase()
    .prepare(`
      SELECT s.id, s.name, s.status, s.current_version_id, s.created_at,
             sv.version, sv.status AS version_status, sv.spec_json,
             sv.metrics_json, sv.created_at AS version_created_at
      FROM skills s
      LEFT JOIN skill_versions sv ON sv.id = s.current_version_id
      ORDER BY s.created_at DESC
    `)
    .all() as Row[]).map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    currentVersionId: row.current_version_id,
    createdAt: row.created_at,
    version: row.version,
    versionStatus: row.version_status,
    spec: parseCandidateSpec(row.spec_json),
    metrics: parseJson<EvalComparison | null>(row.metrics_json, null),
    versionCreatedAt: row.version_created_at,
  }));
}

export function listActiveSkillVersions(): Array<{
  skillId: string;
  skillVersionId: string;
  name: string;
  status: LifecycleStatus;
  spec: CandidateSkillSpec;
  metrics: EvalComparison;
  embedding: number[] | null;
}> {
  return (getDatabase()
    .prepare(`
      SELECT s.id AS skill_id, sv.id AS skill_version_id, s.name, sv.status,
             sv.spec_json, sv.metrics_json, sv.embedding_json
      FROM skills s
      JOIN skill_versions sv ON sv.id = s.current_version_id
      WHERE s.status IN ('active', 'regression_protected', 'deprecated')
    `)
    .all() as Row[]).map((row) => ({
    skillId: String(row.skill_id),
    skillVersionId: String(row.skill_version_id),
    name: String(row.name),
    status: row.status as LifecycleStatus,
    spec: parseCandidateSpec(row.spec_json) ?? demoCandidate,
    metrics: parseJson<EvalComparison>(row.metrics_json, demoComparison),
    embedding: parseJson<number[] | null>(row.embedding_json, null),
  }));
}

export function promoteCandidate(
  candidateId: string,
  actorId: string,
  rationale: string,
): string {
  const candidate = getCandidate(candidateId);
  if (!candidate?.spec) throw new Error("Candidate not found");
  if (candidate.status !== "evaluation_passed") {
    throw new Error("Candidate has not completed a passing live evaluation.");
  }
  const approval = getLatestCandidateTestApproval(candidateId);
  const validation = getLatestCandidateValidation(candidateId);
  const currentCandidateHash = hashCandidateFiles(candidate);
  if (
    !approval ||
    !validation ||
    approval.candidateHash !== validation.candidateHash ||
    approval.candidateHash !== currentCandidateHash
  ) {
    throw new Error("Frozen candidate approval is missing or stale.");
  }
  const existing = getDatabase()
    .prepare("SELECT id FROM skills WHERE name = ?")
    .get(String(candidate.name)) as { id: string } | undefined;
  const skillId = existing?.id ?? id("skill");
  const versionId = id("skill_version");
  const version = String(candidate.version === "0.1.0" ? "1.0.0" : candidate.version);
  const latestEvaluation = listEvaluations().find(
    (evaluation) => evaluation.candidateId === candidateId,
  );
  if (!latestEvaluation?.comparison?.promotionGatePassed) {
    throw new Error("Promotion gate has not passed");
  }
  const database = getDatabase();
  let activationPath: string | undefined;
  database.exec("BEGIN IMMEDIATE");
  try {
    activationPath = installPromotedCandidate(candidate);
    if (!existing) {
      database
        .prepare(
          "INSERT INTO skills (id, name, current_version_id, status, created_at) VALUES (?, ?, ?, ?, ?)",
        )
        .run(skillId, String(candidate.name), versionId, "active", now());
    }
    database
      .prepare(`
        INSERT INTO skill_versions (
          id, skill_id, candidate_id, version, status, spec_json, metrics_json,
          embedding_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        versionId,
        skillId,
        candidateId,
        version,
        "active",
        JSON.stringify(candidate.spec),
        JSON.stringify(latestEvaluation.comparison),
        null,
        now(),
      );
    database
      .prepare(
        "UPDATE skills SET current_version_id = ?, status = 'active' WHERE id = ?",
      )
      .run(versionId, skillId);
    updateCandidateStatus(candidateId, "active", actorId);
    upsertSkillFts(versionId, candidate.spec as CandidateSkillSpec);
    recordAudit({
      actorId,
      action: "skill.promoted",
      targetType: "skill_version",
      targetId: versionId,
      rationale,
      data: {
        candidateId,
        comparison: latestEvaluation.comparison,
        activationPath,
      },
    });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    if (activationPath) rmSync(activationPath, { recursive: true, force: true });
    throw error;
  }
  return versionId;
}

function hashCandidateFiles(candidate: Record<string, unknown>): string {
  const root = path.resolve(
    getProjectRoot(),
    String(candidate.packagePath ?? ""),
  );
  const spec = candidate.spec as CandidateSkillSpec;
  const files = [
    path.join(root, "SKILL.md"),
    path.join(root, "agents", "openai.yaml"),
    ...spec.resources.references.map((resource) =>
      path.join(root, "references", path.basename(resource.path)),
    ),
    ...spec.resources.scripts.map((resource) =>
      path.join(root, "scripts", path.basename(resource.path)),
    ),
  ];
  return stableHash(
    files
      .sort()
      .map((file) =>
        existsSync(file)
          ? `${path.relative(root, file)}:${readFileSync(file, "utf8")}`
          : `${path.relative(root, file)}:MISSING`,
      )
      .join("\n"),
  );
}

function installPromotedCandidate(
  candidate: Record<string, unknown>,
): string {
  const source = path.resolve(
    getProjectRoot(),
    String(candidate.packagePath ?? ""),
  );
  const skillsRoot = path.join(getProjectRoot(), ".agents", "skills");
  const destination = path.join(skillsRoot, String(candidate.name));
  if (!existsSync(path.join(source, "SKILL.md"))) {
    throw new Error("Promoted candidate package is missing SKILL.md.");
  }
  if (existsSync(destination)) {
    throw new Error(
      `Active Codex skill destination already exists: ${destination}`,
    );
  }
  mkdirSync(skillsRoot, { recursive: true });
  cpSync(source, destination, { recursive: true, errorOnExist: true });
  return path.relative(getProjectRoot(), destination);
}

function upsertSkillFts(
  skillVersionId: string,
  spec: CandidateSkillSpec,
): void {
  getDatabase()
    .prepare("DELETE FROM skill_fts WHERE skill_version_id = ?")
    .run(skillVersionId);
  getDatabase()
    .prepare(
      "INSERT INTO skill_fts (skill_version_id, name, description, triggers, error_signatures) VALUES (?, ?, ?, ?, ?)",
    )
    .run(
      skillVersionId,
      spec.skill.name,
      spec.skill.description,
      spec.activation.mustMatch.join(" "),
      spec.activation.mustMatch
        .filter((signal) => /error|exception|trace/i.test(signal))
        .join(" "),
    );
}

export function setSkillStatus(
  skillId: string,
  status: LifecycleStatus,
  actorId: string,
  rationale: string,
): void {
  getDatabase()
    .prepare("UPDATE skills SET status = ? WHERE id = ?")
    .run(status, skillId);
  getDatabase()
    .prepare(
      "UPDATE skill_versions SET status = ? WHERE id = (SELECT current_version_id FROM skills WHERE id = ?)",
    )
    .run(status, skillId);
  recordAudit({
    actorId,
    action: `skill.${status}`,
    targetType: "skill",
    targetId: skillId,
    rationale,
    data: {},
  });
}

export function saveRetrieval(
  query: unknown,
  decision: RetrievalDecision,
): void {
  getDatabase()
    .prepare(
      "INSERT INTO retrievals (id, query_json, decision_json, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(decision.id, JSON.stringify(query), JSON.stringify(decision), now());
}

export function listRetrievals(): Row[] {
  return (getDatabase()
    .prepare("SELECT * FROM retrievals ORDER BY created_at DESC LIMIT 20")
    .all() as Row[]).map((row) => ({
    id: row.id,
    query: parseJson(row.query_json, {}),
    decision: parseJson(row.decision_json, {}),
    createdAt: row.created_at,
  }));
}

export function recordAudit(input: {
  actorId?: string;
  action: string;
  targetType: string;
  targetId: string;
  rationale: string;
  data: unknown;
}): void {
  getDatabase()
    .prepare(`
      INSERT INTO audit_log (
        id, workspace_id, actor_id, action, target_type, target_id,
        rationale, data_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      id("audit"),
      DEMO_IDS.workspace,
      input.actorId ?? null,
      input.action,
      input.targetType,
      input.targetId,
      input.rationale,
      JSON.stringify(input.data),
      now(),
    );
}

export function listAudit(): Row[] {
  return getDatabase()
    .prepare(`
      SELECT a.id, a.action, a.target_type AS targetType,
             a.target_id AS targetId, a.rationale, a.data_json AS dataJson,
             a.created_at AS createdAt, m.name AS actorName, m.color AS actorColor
      FROM audit_log a
      LEFT JOIN workspace_members m ON m.id = a.actor_id
      ORDER BY a.created_at DESC
      LIMIT 100
    `)
    .all() as Row[];
}

export function dashboardSnapshot(): Record<string, unknown> {
  const sessions = listSessions();
  const candidates = listCandidates();
  const skills = listSkills();
  const evaluations = listEvaluations();
  const latestEvaluation = evaluations[0];
  const comparison = latestEvaluation?.comparison;
  const evidenceMode = String(
    latestEvaluation?.trialArtifacts.source ??
      (latestEvaluation?.trialArtifacts.replay
        ? "bundled-replay"
        : "unknown"),
  );
  const aggregateLift = comparison
    ? Math.round(
        (comparison.treatment.passes / comparison.treatment.trials -
          comparison.baseline.passes / comparison.baseline.trials) *
          100,
      )
    : 0;
  const medianTokenSavings =
    comparison && comparison.baseline.medianInputTokens > 0
      ? Math.round(
          ((comparison.baseline.medianInputTokens -
            comparison.treatment.medianInputTokens) /
            comparison.baseline.medianInputTokens) *
            100,
        )
      : 0;
  return {
    summary: {
      activeSession: sessions.filter((session) => session.status === "running")
        .length,
      candidatesAwaitingReview: candidates.filter(
        (candidate) => candidate.status === "review",
      ).length,
      activeSkills: skills.filter((skill) => skill.status === "active").length,
      regressionsFailing: 0,
      aggregateLift,
      medianTokenSavings,
      evidenceMode,
      falseTriggerAlerts: 0,
      retirementCandidates: skills.filter(
        (skill) => skill.status === "retirement_candidate",
      ).length,
    },
    sessions,
    candidates,
    skills,
    evaluations,
    members: listMembers(),
    audit: listAudit(),
    retrievals: listRetrievals(),
  };
}

export function closeDatabase(): void {
  singleton?.close();
  singleton = undefined;
  singletonPath = undefined;
}
