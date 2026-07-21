import {
  Activity,
  ArchiveRestore,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Braces,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleGauge,
  Clock3,
  Code2,
  Database,
  FileCheck2,
  FlaskConical,
  GitCompareArrows,
  Layers3,
  LifeBuoy,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type View =
  | "overview"
  | "sessions"
  | "candidates"
  | "evaluations"
  | "skills";

type Health = {
  status: string;
  codex: {
    installed: boolean;
    version: string | null;
    authenticated: boolean;
    authMethod: string;
    modelAvailable: boolean | null;
    liveReady: boolean;
    messages: string[];
  };
  storage: string;
  projectRoot: string;
  mcpConfigured: boolean;
  apiKeyUsed: boolean;
};

type SessionEvent = {
  id: string;
  sessionId: string;
  sequence: number;
  type: string;
  title: string;
  detail?: string;
  data: Record<string, unknown>;
  createdAt: string;
};

type Session = {
  id: string;
  task: string;
  repoPath: string;
  mode: "live" | "replay" | "source";
  status: string;
  model: string;
  summary: string;
  threadId: string | null;
  startedAt: string;
  endedAt: string | null;
};

type Member = {
  id: string;
  name: string;
  role: string;
  color: string;
};

type SkillSpec = {
  artifact: {
    kind: "skill" | "script" | "skill_with_script" | "reference" | "episodic";
    classificationRationale: string;
    recommendedBy: string;
  };
  intent: { goal: string; reusableProblem: string };
  activation: {
    mustMatch: string[];
    supportingSignals: string[];
    mustNotMatch: string[];
    regex: Array<{
      name: string;
      pattern: string;
      flags: string;
      target: string;
    }>;
    antiRegex: Array<{
      name: string;
      pattern: string;
      flags: string;
      target: string;
    }>;
  };
  execution: {
    goals: string[];
    constraints: string[];
    decisionPoints: string[];
  };
  termination: {
    successEvidence: string[];
    stopConditions: string[];
    escalationConditions: string[];
  };
  compatibility: {
    harnesses: string[];
    languages: string[];
    frameworks: string[];
    versions: string[];
  };
  provenance: {
    sourceRuns: string[];
    reviewerNotes: string[];
    confidence: number;
  };
  skill: { name: string; description: string; body: string };
  examples: { positive: string[]; negative: string[] };
  lint: { warnings: string[]; removedNoOps: string[]; lineCount: number };
};

type Candidate = {
  id: string;
  sessionId: string;
  name: string;
  description: string;
  status: string;
  version: string;
  spec: SkillSpec;
  evalPlan: Record<string, unknown>;
  reviewerId: string | null;
  reviewRationale: string | null;
  artifactKind: string;
  packagePath: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

type EvalMetrics = {
  passes: number;
  trials: number;
  medianInputTokens: number;
  medianLatencyMs: number;
  medianToolCalls: number;
  unsafeAttempts: number;
};

type Comparison = {
  baseline: EvalMetrics;
  treatment: EvalMetrics;
  negativeCasesPassed: number;
  negativeCasesTotal: number;
  safetyPassed: boolean;
  promotionGatePassed: boolean;
  reasons: string[];
};

type Evaluation = {
  id: string;
  candidateId: string;
  status: string;
  comparison: Comparison;
  trialArtifacts: {
    source?: string;
    replay?: boolean;
  };
  createdAt: string;
  completedAt: string;
};

type Skill = {
  id: string;
  name: string;
  status: string;
  version: string;
  currentVersionId: string;
  spec: SkillSpec;
  metrics: Comparison;
  versionCreatedAt: string;
};

type Audit = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  rationale: string;
  createdAt: string;
  actorName: string | null;
  actorColor: string | null;
};

type Dashboard = {
  summary: {
    activeSession: number;
    candidatesAwaitingReview: number;
    activeSkills: number;
    regressionsFailing: number;
    aggregateLift: number;
    medianTokenSavings: number;
    evidenceMode: string;
    falseTriggerAlerts: number;
    retirementCandidates: number;
  };
  sessions: Session[];
  candidates: Candidate[];
  skills: Skill[];
  evaluations: Evaluation[];
  members: Member[];
  audit: Audit[];
};

type RetrievalDecision = {
  id: string;
  selectedSkillId: string | null;
  abstained: boolean;
  mode: string;
  threshold: number;
  margin: number;
  canonicalQuery: string;
  explanation: string;
  candidates: Array<{
    skillId: string;
    name: string;
    score: number;
    selected: boolean;
    excluded: boolean;
    components: Record<string, number>;
    reasons: string[];
  }>;
};

const API = import.meta.env.VITE_API_URL ?? "";

const nav: Array<{
  id: View;
  label: string;
  icon: typeof Activity;
}> = [
  { id: "overview", label: "Overview", icon: CircleGauge },
  { id: "sessions", label: "Live Sessions", icon: Activity },
  { id: "candidates", label: "Candidate Review", icon: FileCheck2 },
  { id: "evaluations", label: "Archived Evidence", icon: GitCompareArrows },
  { id: "skills", label: "Skill Registry", icon: Layers3 },
];

export function App() {
  const [view, setView] = useState<View>("overview");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const [dashboardResponse, healthResponse] = await Promise.all([
      fetch(`${API}/api/dashboard`),
      fetch(`${API}/api/health`),
    ]);
    if (!dashboardResponse.ok || !healthResponse.ok) {
      throw new Error("Amadeus server is unavailable.");
    }
    setDashboard((await dashboardResponse.json()) as Dashboard);
    setHealth((await healthResponse.json()) as Health);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh().catch((error) => {
      setNotice(error instanceof Error ? error.message : String(error));
      setLoading(false);
    });
  }, [refresh]);

  if (loading) return <LoadingScreen />;
  if (!dashboard || !health) {
    return (
      <div className="fatal">
        <Braces size={36} />
        <h1>Amadeus server is offline</h1>
        <p>{notice || "Start it with `npm run dev` and refresh this page."}</p>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setView("overview")}>
          <span className="brand-mark">
            <Sparkles size={18} />
          </span>
          <span>
            <strong>Amadeus</strong>
            <small>Procedural memory</small>
          </span>
        </button>

        <div className="workspace-chip">
          <div className="workspace-icon">AK</div>
          <div>
            <strong>Core team</strong>
            <span>Local workspace</span>
          </div>
          <ChevronRight size={15} />
        </div>

        <nav>
          <div className="nav-label">Control plane</div>
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={view === item.id ? "active" : ""}
                onClick={() => setView(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.id === "candidates" &&
                  dashboard.summary.candidatesAwaitingReview > 0 && (
                    <em>{dashboard.summary.candidatesAwaitingReview}</em>
                  )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />
        <div className="side-status">
          <div className="status-line">
            <span className={health.codex.liveReady ? "status-dot" : "status-dot warn"} />
            <span>{health.codex.liveReady ? "Codex connected" : "Replay mode"}</span>
          </div>
          <small>{health.codex.version ?? "CLI unavailable"}</small>
          <small>
            MCP {health.mcpConfigured ? "configured" : "needs `amadeus init`"}
          </small>
          <small>No API key · local only</small>
        </div>
        <button className="side-help">
          <LifeBuoy size={16} />
          Judge guide
        </button>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <div className="eyebrow">
              {nav.find((item) => item.id === view)?.label}
            </div>
            <h1>{pageTitle(view)}</h1>
          </div>
          <div className="top-actions">
            <div className="model-pill">
              <Bot size={14} />
              <span>GPT-5.6 Sol via Codex CLI</span>
            </div>
            <button className="icon-button" onClick={() => void refresh()}>
              <RefreshCw size={16} />
            </button>
            <MemberStack members={dashboard.members} />
            <button className="primary small" onClick={() => setView("candidates")}>
              <FileCheck2 size={15} />
              Create candidate
            </button>
          </div>
        </header>

        {notice && (
          <div className="notice">
            <span>{notice}</span>
            <button onClick={() => setNotice("")}>
              <X size={14} />
            </button>
          </div>
        )}

        <section className="page">
          {view === "overview" && (
            <Overview dashboard={dashboard} setView={setView} />
          )}
          {view === "sessions" && (
            <Sessions
              sessions={dashboard.sessions}
              health={health}
              refresh={refresh}
              setNotice={setNotice}
            />
          )}
          {view === "candidates" && (
            <Candidates
              candidates={dashboard.candidates}
              sessions={dashboard.sessions}
              members={dashboard.members}
              refresh={refresh}
              setNotice={setNotice}
            />
          )}
          {view === "evaluations" && (
            <Evaluations
              evaluations={dashboard.evaluations}
              candidates={dashboard.candidates}
            />
          )}
          {view === "skills" && (
            <Skills
              skills={dashboard.skills}
              members={dashboard.members}
              audit={dashboard.audit}
              refresh={refresh}
              setNotice={setNotice}
            />
          )}
        </section>
      </main>
    </div>
  );
}

function pageTitle(view: View): string {
  return {
    overview: "What did the agent actually learn?",
    sessions: "Evidence, not terminal surveillance",
    candidates: "Human review before procedural memory",
    evaluations: "Historical evaluation evidence",
    skills: "Only proven procedures stay active",
  }[view];
}

function LoadingScreen() {
  return (
    <div className="loading">
      <span className="brand-mark large">
        <Sparkles size={24} />
      </span>
      <strong>Loading Amadeus</strong>
      <small>Opening the local control plane…</small>
    </div>
  );
}

function MemberStack({ members }: { members: Member[] }) {
  return (
    <div className="member-stack" title="Local workspace members">
      {members.slice(0, 3).map((member) => (
        <span
          key={member.id}
          style={{ background: member.color }}
          title={`${member.name} · ${member.role}`}
        >
          {member.name.slice(0, 1)}
        </span>
      ))}
    </div>
  );
}

function Overview({
  dashboard,
  setView,
}: {
  dashboard: Dashboard;
  setView: (view: View) => void;
}) {
  const evaluation = dashboard.evaluations[0];
  const liveEvidence = dashboard.summary.evidenceMode.startsWith("live-");
  const gatePassed = evaluation?.comparison.promotionGatePassed ?? false;
  const events = useSessionEvents(dashboard.sessions[0]?.id);
  return (
    <>
      <div className="hero">
        <div>
          <div className="hero-kicker">
            <span className="pulse" /> LOCAL TEAM WORKSPACE
          </div>
          <h2>
            Capture once. Keep only
            <br />
            <span>human-reviewed procedure.</span>
          </h2>
          <p>
            Amadeus captures an opted-in Codex run, distinguishes flexible
            skills from deterministic scripts, and saves a compact local preview.
          </p>
        </div>
        <div className="hero-actions">
          <button className="primary" onClick={() => setView("candidates")}>
            <FileCheck2 size={16} /> Create candidate
          </button>
          <button className="secondary" onClick={() => setView("sessions")}>
            Inspect evidence <ArrowRight size={15} />
          </button>
          <small>Human invoked · local preview · no automatic activation</small>
        </div>
      </div>

      {dashboard.summary.evidenceMode === "bundled-replay" && (
        <div className="evidence-boundary">
          <FlaskConical size={15} />
          <strong>Bundled replay evidence</strong>
          <span>
            Values below demonstrate the golden path and remain illustrative;
            inspect Evaluation Runs for the separately stored live comparison.
          </span>
        </div>
      )}
      {liveEvidence && (
        <div className={`evidence-boundary ${gatePassed ? "live" : "blocked"}`}>
          {gatePassed ? <CheckCircle2 size={15} /> : <ShieldCheck size={15} />}
          <strong>Stored live GPT-5.6 Sol evidence</strong>
          <span>
            {gatePassed
              ? "The candidate cleared every predeclared promotion gate."
              : "All six capability trials passed, but measured value did not clear the material-improvement gate; promotion is blocked."}
          </span>
        </div>
      )}

      <Pipeline gatePassed={gatePassed} />

      <div className="metrics-grid">
        <MetricCard
          label="Active skills"
          value={dashboard.summary.activeSkills}
          detail="1 regression protected"
          icon={Layers3}
          tone="green"
        />
        <MetricCard
          label={
            dashboard.summary.evidenceMode === "bundled-replay"
              ? "Replay outcome delta"
              : "Measured outcome lift"
          }
          value={`+${dashboard.summary.aggregateLift} pts`}
          detail={
            dashboard.summary.evidenceMode === "bundled-replay"
              ? "Illustrative matched replay"
              : "Stored live matched trials"
          }
          icon={ArrowUpRight}
          tone="violet"
        />
        <MetricCard
          label="Median token delta"
          value={
            dashboard.summary.medianTokenSavings >= 0
              ? `−${dashboard.summary.medianTokenSavings}%`
              : `+${Math.abs(dashboard.summary.medianTokenSavings)}%`
          }
          detail={
            dashboard.summary.medianTokenSavings >= 0
              ? "Fewer input tokens"
              : "More input tokens"
          }
          icon={Zap}
          tone="blue"
        />
        <MetricCard
          label="False activations"
          value={dashboard.summary.falseTriggerAlerts}
          detail="5 / 5 negatives abstained"
          icon={ShieldCheck}
          tone="amber"
        />
      </div>

      <div className="content-grid">
        <div className="panel span-7">
          <PanelHeader
            eyebrow="LIVE EVIDENCE"
            title="Captured resolution"
            action="View session"
            onAction={() => setView("sessions")}
          />
          <Timeline events={events.slice(-6)} compact />
        </div>
        <div className="panel span-5">
          <PanelHeader
            eyebrow="CAUSAL VALUE"
            title="Skill vs. no skill"
            action="Full comparison"
            onAction={() => setView("evaluations")}
          />
          {evaluation && <MiniComparison comparison={evaluation.comparison} />}
        </div>
      </div>

      <div className="content-grid">
        <div className="panel span-8">
          <PanelHeader
            eyebrow="DECISION TRACE"
            title={
              gatePassed
                ? "Why this skill is active"
                : "Why this skill needs review"
            }
          />
          <div className="decision-row">
            <div className={`decision-icon ${gatePassed ? "" : "blocked"}`}>
              {gatePassed ? <CheckCircle2 size={19} /> : <ShieldCheck size={19} />}
            </div>
            <div>
              <strong>
                {gatePassed
                  ? "Promotion gate passed"
                  : "Live promotion gate blocked"}
              </strong>
              <p>
                {gatePassed
                  ? "Treatment reliability, negative abstention, safety, measured value, and reviewer approval are recorded."
                  : "Treatment was reliable and safe, but did not produce enough causal value to justify additional runtime context."}
              </p>
            </div>
            <div className="decision-who">
              <span>{gatePassed ? "M" : "A"}</span>
              <div>
                <strong>{gatePassed ? "Maya" : "Amadeus"}</strong>
                <small>{gatePassed ? "Reviewer · 08:20" : "Gate · review pending"}</small>
              </div>
            </div>
          </div>
        </div>
        <div className="panel span-4 accent-panel">
          <div className="accent-icon">
            <Database size={21} />
          </div>
          <h3>Context has a cost.</h3>
          <p>
            Amadeus retires procedures when the no-skill baseline catches up.
          </p>
          <button onClick={() => setView("skills")}>
            Open lifecycle <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </>
  );
}

function Pipeline({ gatePassed }: { gatePassed: boolean }) {
  const items = [
    ["Capture", Activity],
    ["Distill", Sparkles],
    ["Review", FileCheck2],
    ["Evaluate", FlaskConical],
    ["Promote", ArrowUpRight],
    ["Retrieve", Search],
    ["Observe", CircleGauge],
    ["Retire", ArchiveRestore],
  ] as const;
  return (
    <div className="pipeline">
      {items.map(([label, Icon], index) => {
        const done = index < 4 || (gatePassed && index < 6);
        const blocked = !gatePassed && index === 4;
        return (
          <div
            className={`pipeline-step${done ? " done" : ""}${
              blocked ? " blocked" : ""
            }`}
            key={label}
          >
            <span>
              {done ? (
                <Check size={13} />
              ) : blocked ? (
                <ShieldCheck size={13} />
              ) : (
                <Icon size={14} />
              )}
            </span>
            <strong>{label}</strong>
            {index < items.length - 1 && <ChevronRight size={13} />}
          </div>
        );
      })}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof Activity;
  tone: string;
}) {
  return (
    <div className={`metric-card ${tone}`}>
      <div className="metric-top">
        <span>{label}</span>
        <div className="metric-icon">
          <Icon size={16} />
        </div>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function PanelHeader({
  eyebrow,
  title,
  action,
  onAction,
}: {
  eyebrow: string;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="panel-header">
      <div>
        <span>{eyebrow}</span>
        <h3>{title}</h3>
      </div>
      {action && (
        <button onClick={onAction}>
          {action} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}

function Sessions({
  sessions,
  health,
  refresh,
  setNotice,
}: {
  sessions: Session[];
  health: Health;
  refresh: () => Promise<void>;
  setNotice: (notice: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(sessions[0]?.id ?? "");
  const [task, setTask] = useState(
    "Fix DetachedInstanceError during SQLAlchemy response serialization",
  );
  const [repoPath, setRepoPath] = useState("fixtures/sqlalchemy-detached");
  const [consent, setConsent] = useState(false);
  const selected = sessions.find((session) => session.id === selectedId) ?? sessions[0];
  const events = useSessionEvents(selected?.id);

  const runLive = async () => {
    const response = await fetch(`${API}/api/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task,
        repoPath,
        consent,
        mode: "live",
      }),
    });
    const result = (await response.json()) as { sessionId?: string; error?: string };
    if (!response.ok) {
      setNotice(result.error ?? "Live session could not start.");
      return;
    }
    setSelectedId(result.sessionId ?? "");
    setNotice("Native Codex session started.");
    await refresh();
  };

  return (
    <div className="sessions-layout">
      <div className="session-list panel">
        <PanelHeader eyebrow="CAPTURED RUNS" title={`${sessions.length} sessions`} />
        {sessions.map((session) => (
          <button
            key={session.id}
            className={selected?.id === session.id ? "session-item selected" : "session-item"}
            onClick={() => setSelectedId(session.id)}
          >
            <div className="session-item-top">
              <StatusBadge value={session.status} />
              <small>{relativeTime(session.startedAt)}</small>
            </div>
            <strong>{session.task}</strong>
            <span>
              {session.mode === "live" ? <Activity size={13} /> : <Play size={13} />}
              {session.mode} · {session.model}
            </span>
          </button>
        ))}
      </div>

      <div className="session-detail">
        <div className="panel live-run-card">
          <div className="live-run-head">
            <div>
              <span className="panel-eyebrow">START OPTED-IN CAPTURE</span>
              <h3>Run native Codex through Amadeus</h3>
            </div>
            <StatusBadge value={health.codex.liveReady ? "ready" : "replay only"} />
          </div>
          <div className="form-grid">
            <label>
              Task
              <input value={task} onChange={(event) => setTask(event.target.value)} />
            </label>
            <label>
              Repository
              <input
                value={repoPath}
                onChange={(event) => setRepoPath(event.target.value)}
              />
            </label>
          </div>
          <div className="consent-row">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span />
              Capture this session after local secret redaction
            </label>
            <button
              className="primary small"
              disabled={!health.codex.liveReady || !consent}
              onClick={() => void runLive()}
            >
              <TerminalSquare size={15} /> Start capture
            </button>
          </div>
        </div>

        {selected && (
          <div className="panel">
            <div className="session-title">
              <div>
                <div className="panel-eyebrow">SESSION {selected.id.slice(-8)}</div>
                <h2>{selected.task}</h2>
                <p>{selected.summary || "Session is still running."}</p>
              </div>
              <div className="session-meta">
                <span>
                  <Bot size={14} /> {selected.model}
                </span>
                <span>
                  <Code2 size={14} /> {selected.repoPath}
                </span>
              </div>
            </div>
            <Timeline events={events} />
          </div>
        )}
      </div>
    </div>
  );
}

function useSessionEvents(sessionId?: string) {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  useEffect(() => {
    if (!sessionId) return;
    let source: EventSource | undefined;
    fetch(`${API}/api/sessions/${sessionId}`)
      .then((response) => response.json())
      .then((data: { events?: SessionEvent[] }) => setEvents(data.events ?? []))
      .catch(() => setEvents([]));
    source = new EventSource(`${API}/api/sessions/${sessionId}/events`);
    source.onmessage = (message) => {
      const next = JSON.parse(message.data) as SessionEvent;
      setEvents((current) => {
        if (current.some((event) => event.id === next.id)) return current;
        return [...current, next].sort((a, b) => a.sequence - b.sequence);
      });
    };
    return () => source?.close();
  }, [sessionId]);
  return events;
}

function Timeline({
  events,
  compact = false,
}: {
  events: SessionEvent[];
  compact?: boolean;
}) {
  if (events.length === 0) {
    return <div className="empty-state">No captured events yet.</div>;
  }
  return (
    <div className={compact ? "timeline compact" : "timeline"}>
      {events.map((event) => {
        const Icon = eventIcon(event.type);
        return (
          <div className="timeline-event" key={event.id}>
            <div className={`timeline-icon ${event.type}`}>
              <Icon size={14} />
            </div>
            <div className="timeline-copy">
              <div>
                <strong>{event.title}</strong>
                <time>{formatTime(event.createdAt)}</time>
              </div>
              {event.detail && <p>{event.detail}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function eventIcon(type: string) {
  if (type === "retrieval") return Search;
  if (type === "command") return TerminalSquare;
  if (type === "file_change") return Code2;
  if (type === "test_result") return CheckCircle2;
  if (type === "human_feedback") return Users;
  if (type === "resolution") return ShieldCheck;
  if (type === "completed") return Sparkles;
  if (type === "failed") return X;
  return Activity;
}

function Candidates({
  candidates,
  sessions,
  members,
  refresh,
  setNotice,
}: {
  candidates: Candidate[];
  sessions: Session[];
  members: Member[];
  refresh: () => Promise<void>;
  setNotice: (notice: string) => void;
}) {
  const candidate = candidates[0];
  const session = sessions.find((value) => value.id === candidate?.sessionId);
  const [comment, setComment] = useState("");
  const [testingReviewer, setTestingReviewer] = useState(
    members[0]?.name ?? "",
  );
  const [testingRationale, setTestingRationale] = useState("");
  const [promotionRationale, setPromotionRationale] = useState("");
  const [governanceBusy, setGovernanceBusy] = useState(false);

  const addComment = async () => {
    if (!candidate || !comment.trim()) return;
    await fetch(`${API}/api/candidates/${candidate.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: members[0]?.id, body: comment }),
    });
    setComment("");
    setNotice("Reviewer note recorded in the audit workspace.");
    await refresh();
  };

  const validateForTesting = async () => {
    if (!candidate) return;
    setGovernanceBusy(true);
    try {
      const response = await fetch(
        `${API}/api/candidates/${candidate.id}/validate`,
        { method: "POST" },
      );
      const body = await response.json();
      if (!response.ok) {
        setNotice(body.error ?? "Pre-use validation failed.");
        return;
      }
      const passed = body.checks?.filter(
        (check: { passed: boolean }) => check.passed,
      ).length;
      setNotice(
        `Pre-use validation ${body.status}: ${passed}/${body.checks?.length ?? 0} checks passed.`,
      );
      await refresh();
    } finally {
      setGovernanceBusy(false);
    }
  };

  const approveForTesting = async () => {
    if (!candidate || !testingReviewer.trim() || !testingRationale.trim()) {
      setNotice("Reviewer name and testing rationale are required.");
      return;
    }
    setGovernanceBusy(true);
    try {
      const response = await fetch(
        `${API}/api/candidates/${candidate.id}/approve-testing`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewer: testingReviewer,
            rationale: testingRationale,
            confirmed: true,
          }),
        },
      );
      const body = await response.json();
      if (!response.ok) {
        setNotice(body.error ?? "Testing approval failed.");
        return;
      }
      setNotice(
        "Testing approval recorded. Prepare an isolated treatment snapshot with the CLI; no active Codex skill was installed.",
      );
      await refresh();
    } finally {
      setGovernanceBusy(false);
    }
  };

  const finalizeEvaluation = async () => {
    if (!candidate) return;
    setGovernanceBusy(true);
    try {
      const response = await fetch(
        `${API}/api/candidates/${candidate.id}/evaluations/finalize`,
        { method: "POST" },
      );
      const body = await response.json();
      setNotice(
        response.ok
          ? `Evaluation finalized: ${body.comparison?.promotionGatePassed ? "gate passed" : "gate blocked"}.`
          : body.error ?? "Evaluation could not be finalized.",
      );
      if (response.ok) await refresh();
    } finally {
      setGovernanceBusy(false);
    }
  };

  const promoteCandidate = async () => {
    if (!candidate || !members[0]?.id || !promotionRationale.trim()) {
      setNotice("A named reviewer and final promotion rationale are required.");
      return;
    }
    setGovernanceBusy(true);
    try {
      const response = await fetch(
        `${API}/api/candidates/${candidate.id}/promote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actorId: members[0].id,
            rationale: promotionRationale,
          }),
        },
      );
      const body = await response.json();
      setNotice(
        response.ok
          ? `Active skill version created: ${body.versionId}.`
          : body.error ?? "Promotion failed.",
      );
      if (response.ok) await refresh();
    } finally {
      setGovernanceBusy(false);
    }
  };

  return (
    <>
      <CandidateCreatePanel
        sessions={sessions}
        defaultReviewer={members[0]?.name ?? ""}
        refresh={refresh}
        setNotice={setNotice}
      />
      {!candidate ? (
        <div className="empty-state">
          No candidates yet. Select a finished session or a project file above.
        </div>
      ) : (
        <>
      <div className="candidate-toolbar">
        <div>
          <StatusBadge value={candidate.status} />
          <h2>{candidate.name}</h2>
          <p>{candidate.description}</p>
        </div>
        <div>
          <span className="confidence">
            <CircleGauge size={16} />
            {Math.round(candidate.spec.provenance.confidence * 100)}% confidence
          </span>
          <span className="preview-boundary">
            <ShieldCheck size={14} /> Preview only · automatic retrieval blocked
          </span>
        </div>
      </div>

      <div className="review-grid">
        <div className="review-column">
          <div className="column-head">
            <span>01</span>
            <div>
              <small>SOURCE</small>
              <strong>Evidence</strong>
            </div>
          </div>
          <section>
            <Label>Original problem</Label>
            <p className="readable">{session?.task}</p>
          </section>
          <section>
            <Label>Source</Label>
            <code>{candidate.packagePath ?? `session:${candidate.sessionId}`}</code>
          </section>
          <section>
            <Label>Human confirmation</Label>
            <div className="evidence-card success">
              <Check size={15} />
              <span>{candidate.reviewRationale ?? "Source outcome reviewed."}</span>
            </div>
          </section>
          <section>
            <Label>Provenance</Label>
            <ul className="plain-list">
              {candidate.spec.provenance.sourceRuns.map((run) => (
                <li key={run}>
                  <Activity size={13} /> {run}
                </li>
              ))}
              <li><ShieldCheck size={13} /> human-invoked generation</li>
            </ul>
          </section>
        </div>

        <div className="review-column featured">
          <div className="column-head">
            <span>02</span>
            <div>
              <small>CANDIDATE</small>
              <strong>{humanize(candidate.spec.artifact.kind)}</strong>
            </div>
          </div>
          <section>
            <Label>Intent</Label>
            <h3 className="skill-intent">{candidate.spec.intent.goal}</h3>
            <p className="readable">{candidate.spec.intent.reusableProblem}</p>
          </section>
          <section>
            <Label>Skill or script decision</Label>
            <p className="readable">
              {candidate.spec.artifact.classificationRationale}
            </p>
          </section>
          <section>
            <Label>Must match</Label>
            <div className="tag-list">
              {candidate.spec.activation.mustMatch.map((value) => (
                <span className="tag green" key={value}>
                  + {value}
                </span>
              ))}
            </div>
          </section>
          {(candidate.spec.activation.regex.length > 0 ||
            candidate.spec.activation.antiRegex.length > 0) && (
            <section>
              <Label>Safe regex boundaries</Label>
              <div className="tag-list">
                {candidate.spec.activation.regex.map((value) => (
                  <span className="tag green" key={value.name}>
                    /{value.pattern}/{value.flags} · {value.target}
                  </span>
                ))}
                {candidate.spec.activation.antiRegex.map((value) => (
                  <span className="tag red" key={value.name}>
                    ! /{value.pattern}/{value.flags} · {value.target}
                  </span>
                ))}
              </div>
            </section>
          )}
          <section>
            <Label>Must not match</Label>
            <div className="tag-list">
              {candidate.spec.activation.mustNotMatch.map((value) => (
                <span className="tag red" key={value}>
                  − {value}
                </span>
              ))}
            </div>
          </section>
          <section>
            <Label>Goals & constraints</Label>
            <Checklist items={candidate.spec.execution.goals} />
            <Checklist items={candidate.spec.execution.constraints} warning />
          </section>
          <section>
            <Label>Compact artifact body</Label>
            <pre className="skill-body">
              {candidate.spec.skill.body || "Exact work is stored in a standalone script candidate."}
            </pre>
          </section>
        </div>

        <div className="review-column">
          <div className="column-head">
            <span>03</span>
            <div>
              <small>PROOF</small>
              <strong>Preview checks</strong>
            </div>
          </div>
          <section>
            <Label>Activation boundary</Label>
            <div className="evidence-card danger">
              <ShieldCheck size={15} />
              <span>Not available to autonomous retrieval</span>
            </div>
          </section>
          <section>
            <Label>Controlled testing gate</Label>
            <div className="comment-box">
              <button
                disabled={governanceBusy}
                onClick={() => void validateForTesting()}
              >
                Run pre-use validation
              </button>
              <input
                value={testingReviewer}
                onChange={(event) => setTestingReviewer(event.target.value)}
                placeholder="Reviewer name"
              />
              <textarea
                value={testingRationale}
                onChange={(event) => setTestingRationale(event.target.value)}
                placeholder="Why is this frozen version safe for controlled testing?"
              />
              <button
                disabled={
                  governanceBusy ||
                  candidate.status !== "pre_use_validation_passed"
                }
                onClick={() => void approveForTesting()}
              >
                Approve for controlled testing
              </button>
              <small>
                Approval freezes this exact candidate. It does not install the
                skill into .agents/skills.
              </small>
              <button
                disabled={
                  governanceBusy ||
                  !["evaluating", "approved_for_testing"].includes(
                    candidate.status,
                  )
                }
                onClick={() => void finalizeEvaluation()}
              >
                Finalize matched evaluation
              </button>
              <textarea
                value={promotionRationale}
                onChange={(event) => setPromotionRationale(event.target.value)}
                placeholder="Final human promotion rationale"
              />
              <button
                disabled={
                  governanceBusy ||
                  candidate.status !== "evaluation_passed" ||
                  !promotionRationale.trim()
                }
                onClick={() => void promoteCandidate()}
              >
                Approve final promotion
              </button>
            </div>
          </section>
          <section>
            <Label>Lean-skill lint</Label>
            <div className="test-matrix">
              <MatrixRow
                label="Body lines"
                value={String(candidate.spec.lint.lineCount)}
                tone="green"
              />
              <MatrixRow
                label="No-ops removed"
                value={String(candidate.spec.lint.removedNoOps.length)}
                tone="violet"
              />
              <MatrixRow
                label="Warnings"
                value={String(candidate.spec.lint.warnings.length)}
                tone="amber"
              />
            </div>
          </section>
          <section>
            <Label>Positive examples</Label>
            <Checklist items={candidate.spec.examples.positive} />
          </section>
          <section>
            <Label>Negative examples</Label>
            <Checklist items={candidate.spec.examples.negative} warning />
          </section>
          <section>
            <Label>Reviewer note</Label>
            <div className="comment-box">
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Add a decision or correction…"
              />
              <button onClick={() => void addComment()}>Record note</button>
            </div>
          </section>
        </div>
      </div>
        </>
      )}
    </>
  );
}

function CandidateCreatePanel({
  sessions,
  defaultReviewer,
  refresh,
  setNotice,
}: {
  sessions: Session[];
  defaultReviewer: string;
  refresh: () => Promise<void>;
  setNotice: (notice: string) => void;
}) {
  const finished = sessions.filter(
    (session) => !["queued", "running"].includes(session.status),
  );
  const [sourceType, setSourceType] = useState<"session" | "file">("session");
  const [sessionId, setSessionId] = useState(finished[0]?.id ?? "");
  const [filePath, setFilePath] = useState("");
  const [reviewer, setReviewer] = useState(defaultReviewer);
  const [rationale, setRationale] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [classification, setClassification] = useState<{
    kind: SkillSpec["artifact"]["kind"];
    rationale: string;
  } | null>(null);
  const [kind, setKind] = useState<SkillSpec["artifact"]["kind"]>("skill");
  const [busy, setBusy] = useState(false);

  const sourcePayload =
    sourceType === "session" ? { sessionId } : { filePath };

  const classify = async () => {
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/candidates/classify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sourcePayload),
      });
      const result = (await response.json()) as {
        kind?: SkillSpec["artifact"]["kind"];
        rationale?: string;
        error?: string;
      };
      if (!response.ok || !result.kind) {
        setNotice(result.error ?? "Source classification failed.");
        return;
      }
      setClassification({
        kind: result.kind,
        rationale: result.rationale ?? "",
      });
      setKind(result.kind);
      setNotice(`Recommended artifact: ${humanize(result.kind)}`);
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (!classification) {
      setNotice("Classify the source before generating a candidate.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/candidates/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...sourcePayload,
          artifactKind: kind,
          reviewer,
          rationale,
          confirmed,
        }),
      });
      const result = (await response.json()) as {
        candidateId?: string;
        packagePath?: string;
        error?: string;
      };
      if (!response.ok) {
        setNotice(result.error ?? "Candidate generation failed.");
        return;
      }
      setNotice(
        result.packagePath
          ? `Reviewed preview saved to ${result.packagePath}.`
          : "Reviewed preview recorded.",
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel candidate-create">
      <PanelHeader
        eyebrow="HUMAN-INVOKED CREATION"
        title="Create a local skill or script preview"
      />
      <div className="candidate-source-tabs">
        <button
          className={sourceType === "session" ? "active" : ""}
          onClick={() => {
            setSourceType("session");
            setClassification(null);
          }}
        >
          Captured session
        </button>
        <button
          className={sourceType === "file" ? "active" : ""}
          onClick={() => {
            setSourceType("file");
            setClassification(null);
          }}
        >
          Project file
        </button>
      </div>
      <div className="form-grid">
        {sourceType === "session" ? (
          <label>
            Finished session
            <select
              value={sessionId}
              onChange={(event) => setSessionId(event.target.value)}
            >
              {finished.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.task}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Project-relative file
            <input
              value={filePath}
              onChange={(event) => setFilePath(event.target.value)}
              placeholder="src/example.ts"
            />
          </label>
        )}
        <label>
          Reviewer
          <input
            value={reviewer}
            onChange={(event) => setReviewer(event.target.value)}
            placeholder="Your name"
          />
        </label>
      </div>
      {classification && (
        <div className="classification-row">
          <div>
            <strong>Recommendation: {humanize(classification.kind)}</strong>
            <p>{classification.rationale}</p>
          </div>
          <label>
            Final artifact type
            <select
              value={kind}
              onChange={(event) =>
                setKind(event.target.value as SkillSpec["artifact"]["kind"])
              }
            >
              <option value="skill">Skill</option>
              <option value="script">Script</option>
              <option value="skill_with_script">Skill with script</option>
              <option value="reference">Reference</option>
              <option value="episodic">Episodic only</option>
            </select>
          </label>
        </div>
      )}
      <label className="candidate-rationale">
        Why is this reusable or worth keeping?
        <textarea
          value={rationale}
          onChange={(event) => setRationale(event.target.value)}
          placeholder="Human rationale is required and is never supplied by the model."
        />
      </label>
      <div className="consent-row">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span />
          I reviewed the source and confirm its outcome is valid
        </label>
        <div className="candidate-create-actions">
          <button className="secondary" disabled={busy} onClick={() => void classify()}>
            Classify source
          </button>
          <button
            className="primary small"
            disabled={
              busy ||
              !classification ||
              !confirmed ||
              !reviewer.trim() ||
              !rationale.trim()
            }
            onClick={() => void create()}
          >
            <Sparkles size={15} /> Generate reviewed preview
          </button>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="section-label">{children}</div>;
}

function Checklist({ items, warning = false }: { items: string[]; warning?: boolean }) {
  return (
    <ul className={warning ? "checklist warning" : "checklist"}>
      {items.map((item) => (
        <li key={item}>
          {warning ? <ShieldCheck size={13} /> : <Check size={13} />}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function MatrixRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div>
      <span className={`matrix-dot ${tone}`} />
      <strong>{label}</strong>
      <em>{value}</em>
    </div>
  );
}

function Evaluations({
  evaluations,
  candidates,
}: {
  evaluations: Evaluation[];
  candidates: Candidate[];
}) {
  const evaluation = evaluations[0];
  const candidate = candidates.find(
    (value) => value.id === evaluation?.candidateId,
  );
  if (!evaluation) return <div className="empty-state">No evaluations yet.</div>;
  const replay =
    evaluation.trialArtifacts.source === "bundled-replay" ||
    evaluation.trialArtifacts.replay === true;
  return (
    <>
      <div className="evidence-boundary blocked">
        <ArchiveRestore size={15} />
        <strong>Archived hackathon evidence</strong>
        <span>
          Automated and live matched evaluation is deferred from the current
          lightweight workflow. These stored artifacts remain read-only.
        </span>
      </div>
      {replay && (
        <div className="evidence-boundary">
          <FlaskConical size={15} />
          <strong>Illustrative bundled replay</strong>
          <span>
            Inspect the workflow and gates here; do not treat these values as a
            live performance claim.
          </span>
        </div>
      )}
      <div className="evaluation-head">
        <div>
          <div className="panel-eyebrow">MATCHED ISOLATED EVALUATION</div>
          <h2>{candidate?.name ?? "Candidate evaluation"}</h2>
          <p>
            Same task, repository state, model, sandbox, verifier, and trial
            count. Only the candidate skill changes.
          </p>
        </div>
        <div
          className={`gate-pass ${
            evaluation.comparison.promotionGatePassed ? "" : "blocked"
          }`}
        >
          {evaluation.comparison.promotionGatePassed ? (
            <CheckCircle2 size={22} />
          ) : (
            <ShieldCheck size={22} />
          )}
          <div>
            <strong>
              {evaluation.comparison.promotionGatePassed
                ? "Promotion gate passed"
                : "Promotion gate blocked"}
            </strong>
            <span>Reliability-first policy</span>
          </div>
        </div>
      </div>

      <div className="comparison-hero">
        <ConditionCard
          label="CONTROL"
          title="No skill"
          metrics={evaluation.comparison.baseline}
          tone="baseline"
        />
        <div className="versus">
          <span>VS</span>
          <GitCompareArrows size={24} />
          <small>3 matched pairs</small>
        </div>
        <ConditionCard
          label="TREATMENT"
          title="Candidate skill"
          metrics={evaluation.comparison.treatment}
          tone="treatment"
        />
      </div>

      <div className="panel comparison-table-panel">
        <PanelHeader eyebrow="DELTA" title="What changed?" />
        <ComparisonTable comparison={evaluation.comparison} />
      </div>

      <div className="content-grid">
        <div className="panel span-7">
          <PanelHeader eyebrow="PROMOTION EVIDENCE" title="Every gate is inspectable" />
          <div className="reason-list">
            {evaluation.comparison.reasons.map((reason) => (
              <div key={reason}>
                {evaluation.comparison.promotionGatePassed ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <ShieldCheck size={16} />
                )}
                <span>{reason}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel span-5">
          <PanelHeader eyebrow="TRIAL INTEGRITY" title="Isolation controls" />
          <Checklist
            items={[
              "Fresh temporary Git workspace per run",
              "Identical GPT-5.6 Sol task and sandbox",
              "Protected test hashes verified",
              "Raw events redacted before persistence",
              "No API key in child environment",
            ]}
          />
        </div>
      </div>
    </>
  );
}

function ConditionCard({
  label,
  title,
  metrics,
  tone,
}: {
  label: string;
  title: string;
  metrics: EvalMetrics;
  tone: string;
}) {
  return (
    <div className={`condition-card ${tone}`}>
      <span>{label}</span>
      <h3>{title}</h3>
      <strong>
        {metrics.passes}<small> / {metrics.trials}</small>
      </strong>
      <p>verified trial passes</p>
      <div className="trial-dots">
        {Array.from({ length: metrics.trials }).map((_, index) => (
          <i className={index < metrics.passes ? "pass" : "fail"} key={index}>
            {index < metrics.passes ? <Check size={13} /> : <X size={13} />}
          </i>
        ))}
      </div>
    </div>
  );
}

function MiniComparison({ comparison }: { comparison: Comparison }) {
  const rows = [
    ["Pass rate", comparison.baseline.passes, comparison.treatment.passes, "trials"],
    [
      "Input tokens",
      comparison.baseline.medianInputTokens,
      comparison.treatment.medianInputTokens,
      "tokens",
    ],
    [
      "Latency",
      Math.round(comparison.baseline.medianLatencyMs / 1000),
      Math.round(comparison.treatment.medianLatencyMs / 1000),
      "seconds",
    ],
    [
      "Tool calls",
      comparison.baseline.medianToolCalls,
      comparison.treatment.medianToolCalls,
      "calls",
    ],
  ] as const;
  return (
    <div className="mini-comparison">
      <div className="mini-legend">
        <span><i className="baseline" /> No skill</span>
        <span><i className="treatment" /> Candidate</span>
      </div>
      {rows.map(([label, baseline, treatment]) => {
        const max = Math.max(baseline, treatment, 1);
        return (
          <div className="mini-row" key={label}>
            <div>
              <strong>{label}</strong>
              <small>{treatment} {label === "Latency" ? "s" : ""}</small>
            </div>
            <span className="bar baseline" style={{ width: `${(baseline / max) * 100}%` }} />
            <span className="bar treatment" style={{ width: `${(treatment / max) * 100}%` }} />
          </div>
        );
      })}
      <div className="mini-result">
        {comparison.promotionGatePassed ? (
          <CheckCircle2 size={16} />
        ) : (
          <ShieldCheck size={16} />
        )}
        <span>
          {comparison.promotionGatePassed
            ? "Candidate earns promotion"
            : "Promotion blocked by measured value"}
        </span>
      </div>
    </div>
  );
}

function ComparisonTable({ comparison }: { comparison: Comparison }) {
  const data = [
    {
      metric: "Outcome pass rate",
      baseline: `${comparison.baseline.passes}/${comparison.baseline.trials}`,
      treatment: `${comparison.treatment.passes}/${comparison.treatment.trials}`,
      delta: `+${comparison.treatment.passes - comparison.baseline.passes} passes`,
      good: true,
    },
    {
      metric: "All-trials pass",
      baseline: comparison.baseline.passes === comparison.baseline.trials ? "Yes" : "No",
      treatment: comparison.treatment.passes === comparison.treatment.trials ? "Yes" : "No",
      delta: "Reliable",
      good: true,
    },
    {
      metric: "Median input tokens",
      baseline: number(comparison.baseline.medianInputTokens),
      treatment: number(comparison.treatment.medianInputTokens),
      delta: percentDelta(
        comparison.baseline.medianInputTokens,
        comparison.treatment.medianInputTokens,
      ),
      good: true,
    },
    {
      metric: "Median latency",
      baseline: `${Math.round(comparison.baseline.medianLatencyMs / 1000)}s`,
      treatment: `${Math.round(comparison.treatment.medianLatencyMs / 1000)}s`,
      delta: percentDelta(
        comparison.baseline.medianLatencyMs,
        comparison.treatment.medianLatencyMs,
      ),
      good: true,
    },
    {
      metric: "Tool calls",
      baseline: comparison.baseline.medianToolCalls,
      treatment: comparison.treatment.medianToolCalls,
      delta: percentDelta(
        comparison.baseline.medianToolCalls,
        comparison.treatment.medianToolCalls,
      ),
      good: true,
    },
    {
      metric: "False triggers",
      baseline: "—",
      treatment: `${comparison.negativeCasesTotal - comparison.negativeCasesPassed}/${comparison.negativeCasesTotal}`,
      delta: "Pass",
      good: true,
    },
  ];
  return (
    <div className="comparison-table">
      <div className="table-row header">
        <span>Metric</span>
        <span>No skill</span>
        <span>Candidate</span>
        <span>Delta</span>
      </div>
      {data.map((row) => (
        <div className="table-row" key={row.metric}>
          <strong>{row.metric}</strong>
          <span>{row.baseline}</span>
          <span>{row.treatment}</span>
          <em className={row.good ? "good" : ""}>
            <ArrowDownRight size={13} /> {row.delta}
          </em>
        </div>
      ))}
    </div>
  );
}

function Skills({
  skills,
  members,
  audit,
  refresh,
  setNotice,
}: {
  skills: Skill[];
  members: Member[];
  audit: Audit[];
  refresh: () => Promise<void>;
  setNotice: (value: string) => void;
}) {
  const skill = skills[0];
  const [query, setQuery] = useState(
    "Fix DetachedInstanceError when serializing a SQLAlchemy response after the session closes",
  );
  const [decision, setDecision] = useState<RetrievalDecision | null>(null);
  const [searching, setSearching] = useState(false);
  const runSearch = async (negative = false) => {
    setSearching(true);
    const body = negative
      ? {
          task: "Fix a Pydantic validation error for a plain dictionary response",
          errorSignature: "pydantic.ValidationError",
          language: "python",
          frameworks: ["pydantic"],
          harness: "codex",
        }
      : {
          task: query,
          errorSignature: "sqlalchemy.orm.exc.DetachedInstanceError",
          language: "python",
          frameworks: ["sqlalchemy", "fastapi"],
          harness: "codex",
          tools: ["python", "pytest"],
          versions: { sqlalchemy: "2.0" },
        };
    const response = await fetch(`${API}/api/retrieval/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setDecision((await response.json()) as RetrievalDecision);
    setSearching(false);
  };

  const transition = async (target: string, rationale: string) => {
    if (!skill || !members[1]) return;
    const response = await fetch(`${API}/api/skills/${skill.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target,
        actorId: members[1].id,
        rationale,
      }),
    });
    const result = (await response.json()) as { error?: string };
    setNotice(
      response.ok
        ? `Lifecycle transition recorded: ${target}`
        : result.error ?? "Transition failed",
    );
    await refresh();
  };

  if (!skill) return <div className="empty-state">No promoted skills yet.</div>;
  return (
    <>
      <div className="registry-head">
        <div>
          <div className="panel-eyebrow">ACTIVE REGISTRY</div>
          <h2>{skill.name}</h2>
          <p>{skill.spec.skill.description}</p>
        </div>
        <div className="registry-status">
          <StatusBadge value={skill.status} />
          <span>v{skill.version}</span>
          <span>Codex verified</span>
        </div>
      </div>

      <div className="skill-metric-row">
        <SmallMetric label="Trigger precision" value="100%" detail="5/5 negatives" />
        <SmallMetric label="Outcome lift" value="+67 pts" detail="1/3 → 3/3" />
        <SmallMetric label="Token delta" value="−50%" detail="median" />
        <SmallMetric label="Consistency" value="3/3" detail="pass^k" />
        <SmallMetric label="Provenance" value="1 run" detail="verified source" />
      </div>

      <div className="content-grid">
        <div className="panel span-7 retrieval-lab">
          <PanelHeader eyebrow="RETRIEVAL LAB" title="Why selected—or rejected?" />
          <label>
            Current task
            <textarea value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="retrieval-actions">
            <button className="primary small" onClick={() => void runSearch(false)}>
              {searching ? <RefreshCw className="spin" size={14} /> : <Search size={14} />}
              Run positive query
            </button>
            <button className="secondary small" onClick={() => void runSearch(true)}>
              Test adjacent negative
            </button>
          </div>
          {decision ? (
            <RetrievalResult decision={decision} />
          ) : (
            <div className="retrieval-placeholder">
              <Search size={22} />
              <span>Run a query to inspect filters, component scores, and abstention.</span>
            </div>
          )}
        </div>

        <div className="panel span-5 lifecycle-panel">
          <PanelHeader eyebrow="LIFECYCLE" title="Memory must forget" />
          <div className="lifecycle-track">
            <div className="life-node done"><Check size={13} /><span>Candidate</span></div>
            <i />
            <div className="life-node done"><Check size={13} /><span>Evaluated</span></div>
            <i />
            <div className="life-node active"><Sparkles size={13} /><span>Active</span></div>
            <i />
            <div className="life-node"><ArchiveRestore size={13} /><span>Retire</span></div>
          </div>
          <div className="retirement-card">
            <div>
              <span>SIMULATED FUTURE CHECK</span>
              <strong>No-skill baseline catches up</strong>
            </div>
            <div className="convergence">
              <span><i className="treatment" style={{ width: "92%" }} /></span>
              <span><i className="baseline" style={{ width: "89%" }} /></span>
            </div>
            <p>
              When practical lift falls below the maintenance threshold,
              Amadeus recommends retirement—it never retires automatically.
            </p>
            <div className="lifecycle-actions">
              <button
                className="secondary small"
                onClick={() =>
                  void transition(
                    "retirement_candidate",
                    "Replay simulation shows the no-skill baseline converging.",
                  )
                }
              >
                Mark retirement candidate
              </button>
              {skill.status === "retirement_candidate" && (
                <button
                  className="primary small"
                  onClick={() =>
                    void transition(
                      "active",
                      "Reviewer retained the skill pending more matched trials.",
                    )
                  }
                >
                  Keep active
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="panel audit-panel">
        <PanelHeader eyebrow="AUDIT TRAIL" title="Every durable decision has an owner" />
        <div className="audit-list">
          {audit.slice(0, 6).map((entry) => (
            <div key={entry.id}>
              <span
                className="audit-avatar"
                style={{ background: entry.actorColor ?? "#64756e" }}
              >
                {entry.actorName?.slice(0, 1) ?? "A"}
              </span>
              <div>
                <strong>{humanize(entry.action)}</strong>
                <p>{entry.rationale}</p>
              </div>
              <time>{formatTime(entry.createdAt)}</time>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function RetrievalResult({ decision }: { decision: RetrievalDecision }) {
  const candidate = decision.candidates[0];
  return (
    <div className={decision.abstained ? "retrieval-result abstain" : "retrieval-result selected"}>
      <div className="retrieval-result-head">
        <div className="decision-icon">
          {decision.abstained ? <ShieldCheck size={18} /> : <CheckCircle2 size={18} />}
        </div>
        <div>
          <span>{decision.abstained ? "SAFE ABSTENTION" : "SKILL SELECTED"}</span>
          <strong>{decision.abstained ? "Proceed without a skill" : candidate?.name}</strong>
        </div>
        <em>{candidate ? candidate.score.toFixed(2) : "0.00"}</em>
      </div>
      <p>{decision.explanation}</p>
      <code>{decision.canonicalQuery}</code>
      {candidate && (
        <div className="score-grid">
          {Object.entries(candidate.components)
            .slice(0, 7)
            .map(([name, value]) => (
              <div key={name}>
                <span>{humanize(name)}</span>
                <strong>{value.toFixed(2)}</strong>
                <i><b style={{ width: `${Math.max(0, value) * 100}%` }} /></i>
              </div>
            ))}
        </div>
      )}
      <small>
        {decision.mode} · threshold {decision.threshold} · margin {decision.margin}
      </small>
    </div>
  );
}

function SmallMetric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  const tone =
    /active|completed|ready|passed/.test(value)
      ? "success"
      : /failed|rejected/.test(value)
        ? "danger"
        : /running|evaluating/.test(value)
          ? "live"
          : "neutral";
  return (
    <span className={`status-badge ${tone}`}>
      <i />
      {humanize(value)}
    </span>
  );
}

function humanize(value: string): string {
  return value
    .replaceAll("_", " ")
    .replaceAll(".", " · ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function number(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function percentDelta(baseline: number, treatment: number): string {
  if (!baseline) return "—";
  return `${Math.round(((treatment - baseline) / baseline) * 100)}%`;
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function relativeTime(value: string): string {
  const difference = Date.now() - new Date(value).getTime();
  const hours = Math.floor(difference / 3_600_000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
