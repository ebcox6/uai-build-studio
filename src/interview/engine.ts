import type { Answer, Step, StudioDraft } from "../../schema/draft";
import { CHECKPOINTS, type Question } from "./bank";

export const OTHER_PREFIX = "Other: ";
export const SOURCE_QUESTION = "q05";
export const FIELD_LABELS: Record<string, string> = {
  format: "Format", destination: "Where it goes", audience: "Who reads it", length: "Length (optional)",
  perWeek: "Times per week", minutesEach: "Minutes each time", people: "People who do this",
};
export const NUMBER_FIELDS = ["perWeek", "minutesEach", "people"];
export const OPTIONAL_FIELDS = ["length"];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const indexOf = (qs: Question[], qid: string) => qs.findIndex((q) => q.id === qid);
export const stepKey = (s: Step) => `${s.qid}:${s.kind}`;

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
  const nq = qs[i + 1];
  const nextMain: Step | null = nq ? { qid: nq.id, kind: "main" } : null;
  if (step.kind === "checkpoint") return nextMain;
  const a = d.answers[q.id];
  if (step.kind === "main" && branchFor(q, a)) return { qid: q.id, kind: "branch" };
  if (step.kind !== "followup" && needsFollowUp(q, a)) return { qid: q.id, kind: "followup" };
  if (CHECKPOINTS.includes(q.id)) return { qid: q.id, kind: "checkpoint" };
  return nextMain;
}

export function newDraft(orgType: StudioDraft["orgType"], qs: Question[]): StudioDraft {
  const now = new Date().toISOString();
  return {
    version: 1, orgType, answers: {}, branches: {}, followUps: {}, skipped: [], history: [],
    current: qs.length ? { qid: qs[0].id, kind: "main" } : null, finished: false,
    startedAt: now, updatedAt: now, confirmed: [], returnTo: null,
  };
}

function storedValue(d: StudioDraft, s: Step): unknown {
  if (s.kind === "main") return d.answers[s.qid];
  if (s.kind === "branch") return d.branches[s.qid];
  if (s.kind === "followup") return d.followUps[s.qid];
  return undefined;
}

export function submit(d: StudioDraft, value: Answer | null, qs: Question[]): StudioDraft {
  const step = d.current;
  if (!step) return d;
  const key = stepKey(step);
  const confirmed = [...(d.confirmed ?? [])];
  const next: StudioDraft = {
    ...d, answers: { ...d.answers }, branches: { ...d.branches }, followUps: { ...d.followUps },
    skipped: d.skipped.filter((s) => s !== key), confirmed, history: [...d.history, step],
    updatedAt: new Date().toISOString(),
  };

  if (step.kind === "checkpoint") {
    if (!confirmed.includes(step.qid)) confirmed.push(step.qid);
  } else if (value === null) {
    next.skipped.push(key);
    if (step.kind === "main") delete next.answers[step.qid];
    if (step.kind === "branch") delete next.branches[step.qid];
    if (step.kind === "followup") delete next.followUps[step.qid];
  } else if (step.kind === "main") {
    next.answers[step.qid] = value;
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

  if (rt && step.kind !== "checkpoint" && !staysOnQuestion) {
    const cp = coveringCheckpoint(step.qid, qs);
    if (changed && cp && (d.confirmed ?? []).includes(cp)) {
      nxt = { qid: cp, kind: "checkpoint" };
      next.returnTo = rt !== "end" && rt.kind === "checkpoint" && rt.qid === cp ? null : rt;
    } else {
      nxt = rt === "end" ? null : rt;
      next.returnTo = null;
    }
  } else if (step.kind === "checkpoint" && rt) {
    nxt = rt === "end" ? null : rt;
    next.returnTo = null;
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

export function progress(d: StudioDraft, qs: Question[]): number {
  if (d.finished) return 100;
  const done = qs.filter((q) => d.answers[q.id] !== undefined || d.skipped.includes(`${q.id}:main`)).length;
  return Math.round((done / qs.length) * 100);
}
