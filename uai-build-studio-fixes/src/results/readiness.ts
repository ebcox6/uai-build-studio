import type { StudioDraft } from "../../schema/draft";
import { teamsIntent } from "../blueprint/teams";
import { QUESTION_LABELS, type Question } from "../interview/bank";
import { inScope, isUnsureText } from "../interview/engine";

// Open items: what must be settled before the result is a real plan rather than a provisional draft.
export interface OpenGap { qid: string; label: string; }

const REQUIRED_QIDS = ["q01", "q04", "q05", "q06", "q07", "q09", "q10", "q11", "q12", "q14"];
const FIRST_PERSON_QIDS = ["q01", "q02", "q07", "q14"];
const IGNORED_QIDS = ["q00", "q13"];
// First-person uncertainty only ("I am not sure...", "we don't know", "TBD"). Third-person text such as
// "customers who are unsure" is not a gap.
const UNCERTAIN_RE = /\b(?:(?:i|we)(?:\s+am|\s+are|'m|'re)?\s+(?:not\s+sure|unsure|(?:do\s*n['’]?t|do\s+not)\s+know|(?:have\s*n['’]?t|have\s+not)\s+decided)|haven['’]?t\s+decided|tbd)\b/i;
const SOURCE_LABEL = "Where the information comes from";
const RECORDS_LABEL = "Which records it covers";

// A list or record counts as unsettled when it is empty or any value is only an unsure phrase.
function hasUnsureValue(a: unknown): boolean {
  if (Array.isArray(a)) return a.length === 0 || a.some((v) => isUnsureText(String(v)));
  if (a && typeof a === "object") {
    const vals = Object.values(a as Record<string, string>);
    return vals.length === 0 || vals.some((v) => isUnsureText(String(v)));
  }
  return typeof a === "string" && isUnsureText(a);
}

export function openGaps(draft: StudioDraft, questions: Question[]): OpenGap[] {
  const gaps: OpenGap[] = [];
  const add = (qid: string, label?: string) => {
    const l = label ?? QUESTION_LABELS[qid] ?? qid;
    if (!gaps.some((g) => g.qid === qid && g.label === l)) gaps.push({ qid, label: l });
  };
  const unknown = new Set(draft.unknowns ?? []);

  for (const q of questions) {
    if (!REQUIRED_QIDS.includes(q.id) || !q.required || !inScope(q, draft)) continue;
    const a = draft.answers[q.id];
    if (a === undefined || unknown.has(`${q.id}:main`)) {
      if (q.id === "q05") { add("q05", SOURCE_LABEL); add("q05", RECORDS_LABEL); } else add(q.id);
    } else if (hasUnsureValue(a)) {
      add(q.id, q.id === "q05" ? SOURCE_LABEL : undefined);
    }
  }

  for (const qid of FIRST_PERSON_QIDS) {
    const a = draft.answers[qid];
    if (typeof a === "string" && UNCERTAIN_RE.test(a)) add(qid);
  }
  for (const [qid, text] of Object.entries(draft.followUps ?? {})) {
    if (IGNORED_QIDS.includes(qid)) continue;
    if (typeof text === "string" && UNCERTAIN_RE.test(text)) add(qid);
  }

  if (teamsIntent(draft).publish && draft.answers.q10 === "Read only") add("q10");

  const order = (qid: string) => { const i = questions.findIndex((q) => q.id === qid); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  return gaps.map((g, i) => ({ g, i })).sort((x, y) => order(x.g.qid) - order(y.g.qid) || x.i - y.i).map((x) => x.g);
}
