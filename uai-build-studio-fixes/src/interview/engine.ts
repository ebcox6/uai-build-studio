import type { Answer, Step, StudioDraft } from "../../schema/draft";
import { CHECKPOINTS, type Depth, type Question } from "./bank";

export const OTHER_PREFIX = "Other: ";
export const SOURCE_QUESTION = "q05";
export const KEEP_TOGETHER = "Keep them as one build";
export const FIELD_LABELS: Record<string, string> = {
  format: "Format", destination: "Where it goes", audience: "Who reads it", length: "Length (optional)",
  perWeek: "How often", minutesEach: "How long each time", people: "People who do this",
};
export const NUMBER_FIELDS: string[] = [];
export const OPTIONAL_FIELDS = ["length"];

const MAKE_CHANGES = "Make changes (send, update or create records)";
const PASTE_SOURCE = "Text I paste in chat";
const LIGHT_SOURCES = ["Files I upload", "The web", PASTE_SOURCE];
const SCHEDULE_LEAD_RE = /^\s*(every|each|daily|weekly|on|at|when|after)\b/i;
const REFERS_BACK_RE = /\b(it|them|those|these|the (summary|result|list|draft|report|digest))\b/i;
const DEEP_SENSITIVE = ["Student", "HR or personnel", "Health"];
const RANK: Record<Depth, number> = { light: 0, standard: 1, deep: 2 };
const UNSURE_RE = /^\s*(i\s*(do\s*n[o']?t|dont)\s*know|idk|not\s*sure( yet)?|unsure|no\s*idea|n\/?a|\?+)\s*[.!]?\s*$/i;
const ACTION = "(draft|write|reply|respond|answer|create|build|make|track|plan|post|schedule|send|summari[sz]e|report|review|monitor|manage|pull|find|update|organi[sz]e|research|analy[sz]e)";
const SPLIT_RE = new RegExp(`\\s*(?:,|;|\\band\\b|\\balso\\b|\\bplus\\b)\\s*(?=(?:help me\\s+)?(?:to\\s+)?${ACTION}\\b)`, "i");
const EFFORT: Record<string, number> = { text: 75, text_or_upload: 60, text_per_source: 45, structured: 30, fields_pick: 20, choice: 8, multi_choice: 12, date: 10 };
const SECTIONS: Array<[string, string[]]> = [
  ["The goal", ["q00", "q01", "q02"]],
  ["When and where", ["q03", "q04", "q05", "q06"]],
  ["The work", ["q07", "q08", "q09", "q10", "q11"]],
  ["Last details", ["q12", "q13", "q15", "q14"]],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const indexOf = (qs: Question[], qid: string) => qs.findIndex((q) => q.id === qid);
export const stepKey = (s: Step) => `${s.qid}:${s.kind}`;
export const isUnsureText = (s: string) => UNSURE_RE.test(s);

export function answerText(a?: Answer): string {
  if (a === undefined) return "";
  if (typeof a === "string") return a;
  if (Array.isArray(a)) return a.join(", ");
  return Object.values(a).join(" ");
}

export function displayAnswer(a?: Answer): string {
  if (a === undefined) return "";
  if (typeof a === "string") return a;
  if (Array.isArray(a)) return a.map((v) => (v.startsWith(OTHER_PREFIX) ? v.slice(OTHER_PREFIX.length) : v)).join(", ");
  return Object.entries(a).map(([k, v]) => `${(FIELD_LABELS[k] ?? k).replace(" (optional)", "")}: ${v}`).join(" · ");
}

export function countSteps(text: string): number {
  return text.split(/\n+|\s\d+[.)]\s|;|\bthen\b|\.\s+/i).map((s) => s.trim()).filter((s) => s.length > 2).length;
}

function phraseVague(text: string, phrases: string[]): boolean {
  if (text.trim().split(/\s+/).filter(Boolean).length >= 15) return false;
  return phrases.some((p) => new RegExp(`\\b${escapeRe(p)}\\b`, "i").test(text));
}

export function isVague(q: Question, a?: Answer): boolean {
  const rule = q.vagueIf;
  if (!rule || a === undefined) return false;
  if (Array.isArray(rule)) {
    const parts = typeof a === "object" && !Array.isArray(a) ? Object.values(a) : [answerText(a)];
    return parts.some((p) => phraseVague(p, rule));
  }
  return countSteps(answerText(a)) < rule.steps_less_than;
}

export function needsFollowUp(q: Question, a?: Answer): boolean {
  if (!q.followUp || a === undefined) return false;
  return q.vagueIf ? isVague(q, a) : true;
}

export function branchFor(q: Question, a?: Answer): string | undefined {
  return typeof a === "string" ? q.branches[a] : undefined;
}

// Splits "draft posts, reply to comments and track performance" into separate build ideas.
export function splitIdeas(text: string): string[] {
  if (!text) return [];
  let parts = text.split(SPLIT_RE)
    .map((s) => s.trim().replace(/^(and|also|plus)\s+/i, "").replace(/[.,;]+$/, ""))
    .filter((s) => s.split(/\s+/).length >= 2);
  // A leading schedule or trigger ("Every Monday at 9 a.m.") belongs with its action, not on its own.
  if (parts.length >= 2 && SCHEDULE_LEAD_RE.test(parts[0]) && !new RegExp(`\\b${ACTION}`, "i").test(parts[0])) {
    parts = [`${parts[0]}, ${parts[1]}`, ...parts.slice(2)];
  }
  // If a later part refers back to something earlier, the parts cannot stand alone: keep them together.
  if (parts.slice(1).some((p) => REFERS_BACK_RE.test(p))) return [];
  return parts.length >= 2 ? parts.slice(0, 5) : [];
}

// Light: on request, uploaded files or the web, read only. Deep: changes, watching, several systems or sensitive data.
export function depthOf(d: StudioDraft): Depth {
  const a = d.answers;
  const srcs = sourcesFrom(d);
  const sens = Array.isArray(a.q12) ? a.q12 : [];
  if (a.q10 === MAKE_CHANGES || a.q04 === "When something new arrives or changes"
    || sens.some((s) => DEEP_SENSITIVE.includes(s))
    || srcs.filter((s) => !LIGHT_SOURCES.includes(s)).length > 1) return "deep";
  const lightTrig = a.q04 === "When I ask for it";
  const lightSrc = a.q05 !== undefined && srcs.every((s) => LIGHT_SOURCES.includes(s));
  const lightAct = a.q10 === undefined || a.q10 === "Read only";
  return lightTrig && lightSrc && lightAct ? "light" : "standard";
}

// Sources the user will be asked about in per-source questions. Pasted text is not a source to fetch.
export function scopedSources(d: StudioDraft): string[] {
  return sourcesFrom(d).filter((s) => s !== PASTE_SOURCE);
}

export const inScope = (q: Question, d: StudioDraft) =>
  (q.input !== "text_per_source" || scopedSources(d).length > 0) && RANK[q.depth] <= RANK[depthOf(d)];
const isDone = (q: Question, d: StudioDraft) => d.answers[q.id] !== undefined || d.skipped.includes(`${q.id}:main`);
const nextInScope = (qs: Question[], from: number, d: StudioDraft) => qs.slice(from).find((x) => inScope(x, d));
const pendingBefore = (qs: Question[], end: number, d: StudioDraft) => qs.slice(0, end).find((x) => inScope(x, d) && !isDone(x, d));

export function coveringCheckpoint(qid: string, qs: Question[]): string | undefined {
  const at = indexOf(qs, qid);
  return CHECKPOINTS.find((c) => indexOf(qs, c) >= at);
}

export function checkpointRange(qid: string, qs: Question[]): Question[] {
  const end = indexOf(qs, qid);
  const earlier = CHECKPOINTS.map((c) => indexOf(qs, c)).filter((i) => i >= 0 && i < end);
  const start = earlier.length ? Math.max(...earlier) + 1 : 0;
  return qs.slice(start, end + 1);
}

export function isConfirmed(qid: string, d: StudioDraft, qs: Question[]): boolean {
  const cp = coveringCheckpoint(qid, qs);
  return !!cp && (d.confirmed ?? []).includes(cp);
}

export function nextStep(step: Step, d: StudioDraft, qs: Question[]): Step | null {
  const i = indexOf(qs, step.qid);
  if (i === -1) return null;
  const q = qs[i];
  const a = d.answers[q.id];
  const forward = (): Step | null => {
    const n = nextInScope(qs, i + 1, d);
    if (n) return { qid: n.id, kind: "main" };
    const p = pendingBefore(qs, i + 1, d);
    return p ? { qid: p.id, kind: "main" } : null;
  };
  if (step.kind === "checkpoint") return forward();
  if (step.kind === "main" && q.id === "q01" && splitIdeas(answerText(a)).length > 1) return { qid: q.id, kind: "branch" };
  if (step.kind === "main" && branchFor(q, a)) return { qid: q.id, kind: "branch" };
  if (step.kind !== "followup" && needsFollowUp(q, a)) return { qid: q.id, kind: "followup" };
  if (CHECKPOINTS.includes(q.id)) {
    const p = pendingBefore(qs, i, d);
    return p ? { qid: p.id, kind: "main" } : { qid: q.id, kind: "checkpoint" };
  }
  return forward();
}

export function newDraft(orgType: StudioDraft["orgType"], qs: Question[]): StudioDraft {
  const now = new Date().toISOString();
  return {
    version: 1, orgType, answers: {}, branches: {}, followUps: {}, skipped: [], history: [],
    current: qs.length ? { qid: qs[0].id, kind: "main" } : null, finished: false,
    startedAt: now, updatedAt: now, confirmed: [], returnTo: null, unknowns: [], assumed: [], later: [],
  };
}

export function nextIdeaDraft(prev: StudioDraft, qs: Question[]): StudioDraft {
  const d = newDraft(prev.orgType, qs);
  const [first, ...rest] = prev.later ?? [];
  const answers: Record<string, Answer> = {};
  if (prev.answers.q00 !== undefined) answers.q00 = prev.answers.q00;
  if (first) answers.q01 = first;
  return { ...d, answers, later: rest, current: { qid: first ? "q01" : "q00", kind: "main" } };
}

function storedValue(d: StudioDraft, s: Step): unknown {
  if (s.kind === "main") return d.answers[s.qid];
  if (s.kind === "branch") return d.branches[s.qid];
  if (s.kind === "followup") return d.followUps[s.qid];
  return undefined;
}

// mode "unsure": recorded as an open assumption, never written into instructions.
// mode "assumed": a recommended answer is stored and flagged for confirmation.
export function submit(d: StudioDraft, value: Answer | null, qs: Question[], mode?: "unsure" | "assumed"): StudioDraft {
  const step = d.current;
  if (!step) return d;
  if (typeof value === "string" && step.kind !== "checkpoint" && isUnsureText(value)) { value = null; mode = "unsure"; }
  const key = stepKey(step);
  const confirmed = [...(d.confirmed ?? [])];
  const next: StudioDraft = {
    ...d, answers: { ...d.answers }, branches: { ...d.branches }, followUps: { ...d.followUps },
    skipped: d.skipped.filter((s) => s !== key), confirmed, history: [...d.history, step],
    unknowns: (d.unknowns ?? []).filter((k) => k !== key), assumed: (d.assumed ?? []).filter((k) => k !== key),
    updatedAt: new Date().toISOString(),
  };
  const working = { ...(d.working ?? {}) };
  delete working[key];
  next.working = working;

  if (step.kind === "checkpoint") {
    if (!confirmed.includes(step.qid)) confirmed.push(step.qid);
  } else if (value === null) {
    next.skipped.push(key);
    if (mode === "unsure") next.unknowns?.push(key);
    if (step.kind === "main") delete next.answers[step.qid];
    if (step.kind === "branch") delete next.branches[step.qid];
    if (step.kind === "followup") delete next.followUps[step.qid];
  } else if (step.kind === "branch" && step.qid === "q01") {
    const ideas = splitIdeas(answerText(d.answers.q01));
    if (value !== KEEP_TOGETHER && typeof value === "string") {
      next.answers.q01 = value;
      next.later = ideas.filter((x) => x !== value);
    }
  } else if (step.kind === "main") {
    next.answers[step.qid] = value;
    if (mode === "assumed") next.assumed?.push(key);
  } else if (step.kind === "branch") {
    next.branches[step.qid] = String(value);
  } else {
    next.followUps[step.qid] = String(value);
  }

  if (step.kind === "main") {
    const q = qs.find((x) => x.id === step.qid);
    if (q && !branchFor(q, next.answers[q.id])) delete next.branches[q.id];
    if (q && !needsFollowUp(q, next.answers[q.id])) delete next.followUps[q.id];
  }

  const changed = step.kind !== "checkpoint" && JSON.stringify(storedValue(d, step)) !== JSON.stringify(storedValue(next, step));
  if (changed) {
    const at = indexOf(qs, step.qid);
    next.confirmed = confirmed.filter((c) => indexOf(qs, c) < at);
  }

  let nxt = nextStep(step, next, qs);
  const staysOnQuestion = nxt !== null && nxt.qid === step.qid && (nxt.kind === "branch" || nxt.kind === "followup");
  const rt = d.returnTo ?? null;
  const pend = () => pendingBefore(qs, qs.length, next);

  if (rt && step.kind !== "checkpoint" && !staysOnQuestion) {
    const cp = coveringCheckpoint(step.qid, qs);
    const p = pend();
    if (p) {
      nxt = { qid: p.id, kind: "main" };
      next.returnTo = rt;
    } else if (changed && cp && (d.confirmed ?? []).includes(cp)) {
      nxt = { qid: cp, kind: "checkpoint" };
      next.returnTo = rt !== "end" && rt.kind === "checkpoint" && rt.qid === cp ? null : rt;
    } else {
      nxt = rt === "end" ? null : rt;
      next.returnTo = null;
    }
  } else if (step.kind === "checkpoint" && rt) {
    const p = pend();
    if (p) { nxt = { qid: p.id, kind: "main" }; next.returnTo = rt; }
    else { nxt = rt === "end" ? null : rt; next.returnTo = null; }
  } else if (nxt && nxt.kind === "main" && step.kind !== "checkpoint" && indexOf(qs, nxt.qid) < indexOf(qs, step.qid)) {
    // A later answer made an earlier question necessary. Ask it, then come back.
    next.returnTo = CHECKPOINTS.includes(step.qid) ? { qid: step.qid, kind: "checkpoint" } : "end";
  }

  next.current = nxt;
  next.finished = nxt === null;
  return next;
}

export function back(d: StudioDraft): StudioDraft {
  if (!d.history.length) return d;
  const prev = d.history[d.history.length - 1];
  return { ...d, history: d.history.slice(0, -1), current: prev, finished: false };
}

export function goTo(d: StudioDraft, qid: string): StudioDraft {
  if (d.current?.qid === qid && d.current.kind === "main") return d;
  return {
    ...d,
    history: d.current ? [...d.history, d.current] : d.history,
    current: { qid, kind: "main" },
    returnTo: d.returnTo ?? d.current ?? "end",
    finished: false,
    updatedAt: new Date().toISOString(),
  };
}

export function sourcesFrom(d: StudioDraft): string[] {
  const a = d.answers[SOURCE_QUESTION];
  if (!Array.isArray(a)) return [];
  return a.map((s) => (s.startsWith(OTHER_PREFIX) ? s.slice(OTHER_PREFIX.length) : s));
}

const cost = (q: Question) => EFFORT[q.input] ?? 20;

// Weighted by effort, so typed questions count for more than one-click questions.
export function progress(d: StudioDraft, qs: Question[]): number {
  if (d.finished) return 100;
  const scope = qs.filter((q) => inScope(q, d));
  const total = scope.reduce((s, q) => s + cost(q), 0);
  const done = scope.filter((q) => isDone(q, d)).reduce((s, q) => s + cost(q), 0);
  return total ? Math.round((done / total) * 100) : 0;
}

export function remaining(d: StudioDraft, qs: Question[]): string {
  const left = qs.filter((q) => inScope(q, d) && !isDone(q, d));
  if (!left.length) return "Last check";
  const mins = Math.max(1, Math.round((left.reduce((s, q) => s + cost(q), 0) + 30) / 60));
  return `About ${left.length} question${left.length === 1 ? "" : "s"} left (${mins} min)`;
}

export function sectionStep(d: StudioDraft): string {
  if (d.current?.kind === "checkpoint") return "Final check";
  const id = d.current?.qid ?? "";
  const i = SECTIONS.findIndex(([, ids]) => ids.includes(id));
  return i === -1 ? "" : `Step ${i + 1} of ${SECTIONS.length}: ${SECTIONS[i][0]}`;
}
