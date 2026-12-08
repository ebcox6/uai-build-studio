import type { StudioDraft } from "../../schema/draft";
import type { BlueprintView } from "../blueprint/derive";
import { QUESTION_LABELS, type Question } from "./bank";
import { checkpointRange, displayAnswer } from "./engine";

interface Props {
  qid: string; draft: StudioDraft; questions: Question[]; view: BlueprintView; canBack: boolean;
  onConfirm: () => void; onEdit: (qid: string) => void; onBack: () => void;
}

const trimEnd = (s: string) => s.trim().replace(/[.!?]+$/, "");

function playback(qid: string, v: BlueprintView, d: StudioDraft): string {
  const f = (id: string) => v.flow.find((b) => b.id === id);
  const parts: string[] = [];
  if (qid === "q04") {
    if (v.title) parts.push(`You want help with: "${trimEnd(v.title)}".`);
    if (v.outcome) parts.push(`When it works: ${trimEnd(v.outcome)}.`);
    const t = f("trigger");
    if (t?.text) parts.push(`It runs: ${trimEnd(t.text)}${t.details[0] ? ` (${trimEnd(t.details[0])})` : ""}.`);
  } else if (qid === "q09") {
    if (v.sources.length) parts.push(`It uses information from ${v.sources.map((s) => s.name).join(", ")}.`);
    const st = f("steps"); const o = f("output");
    if (st?.text) parts.push(`What happens: ${trimEnd(st.text)}.`);
    if (o?.text) parts.push(`The result: ${trimEnd(o.text)}.`);
  } else {
    const r = f("review");
    if (r?.details[0]) parts.push(`${trimEnd(r.details[0])}.`);
    if (r?.text) parts.push(`Human involvement: ${trimEnd(r.text)}.`);
    if (v.sensitivity.length) parts.push(`It involves: ${v.sensitivity.join(", ")}.`);
    const success = displayAnswer(d.answers.q14);
    if (success) parts.push(`Success looks like: ${trimEnd(success)}.`);
  }
  return parts.join(" ");
}

export default function Checkpoint(p: Props) {
  const rows = checkpointRange(p.qid, p.questions);
  const summary = playback(p.qid, p.view, p.draft);
  return (
    <div className="qcard">
      <div className="q-meta">Check-in</div>
      <h3 className="q-prompt">Here's what I heard. Is this right?</h3>
      {summary && <p className="playback-summary">{summary}</p>}
      <dl className="playback">
        {rows.map((q) => {
          const a = p.draft.answers[q.id];
          const label = QUESTION_LABELS[q.id] ?? q.id;
          return (
            <div key={q.id}>
              <dt>{label}</dt>
              <dd>
                {a !== undefined ? displayAnswer(a) : <span className="muted">{p.draft.skipped.includes(`${q.id}:main`) ? "Skipped" : "Not answered"}</span>}
                {p.draft.branches[q.id] && <div className="small">{p.draft.branches[q.id]}</div>}
                {p.draft.followUps[q.id] && <div className="small">More detail: {p.draft.followUps[q.id]}</div>}
              </dd>
              <button type="button" className="link-btn" onClick={() => p.onEdit(q.id)} aria-label={`Change ${label.toLowerCase()}`}>Change</button>
            </div>
          );
        })}
      </dl>
      <div className="actions">
        <button type="button" className="btn-ghost" onClick={p.onBack} disabled={!p.canBack}>Back</button>
        <span className="spacer" />
        <button type="button" className="btn" onClick={p.onConfirm}>Yes, that's right</button>
      </div>
    </div>
  );
}
