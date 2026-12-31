import type { StudioDraft } from "../../schema/draft";
import { STATUS_LABELS } from "../blueprint/connectors";
import type { BlueprintView } from "../blueprint/derive";
import { QUESTION_LABELS, type Question } from "./bank";
import { displayAnswer } from "./engine";

interface Props {
  qid: string; draft: StudioDraft; questions: Question[]; view: BlueprintView; canBack: boolean;
  onConfirm: () => void; onEdit: (qid: string) => void; onBack: () => void; demo?: boolean;
}

// One check before the result. It shows how Build Studio understood each answer, not just the answer.
export default function Checkpoint(p: Props) {
  const v = p.view;
  const f = (id: string) => v.flow.find((b) => b.id === id);
  const join = (xs: Array<string | undefined>, sep: string) => xs.filter(Boolean).join(sep);
  const sourcesOpen = p.draft.answers.q05 === undefined || (p.draft.unknowns ?? []).includes("q05:main");
  const rows: Array<{ label: string; text: string; qid: string }> = [
    { label: "What it's for", text: v.title ?? "Not set", qid: "q01" },
    { label: "What gets easier", text: v.outcome ?? "Not set", qid: "q02" },
    { label: "When it runs", text: join([f("trigger")?.text, ...(f("trigger")?.details ?? [])], ": ") || "Not set", qid: "q04" },
    {
      label: "How it gets the information",
      text: sourcesOpen ? "Not decided yet"
        : v.sources.length ? v.sources.map((s) => `${s.name} (${STATUS_LABELS[s.status]})`).join("; ") : "Only what you paste or upload",
      qid: "q05",
    },
    { label: "What it does", text: f("steps")?.text ?? "Not set", qid: "q07" },
    { label: "What comes out", text: f("output")?.text ?? "Not set", qid: "q09" },
    { label: "Who stays involved", text: join([f("review")?.text, ...(f("review")?.details ?? [])], ". ") || "Not set", qid: "q11" },
  ];
  const unsure = (p.draft.unknowns ?? []).map((k) => QUESTION_LABELS[k.split(":")[0]] ?? k);
  const assumed = (p.draft.assumed ?? []).map((k) => {
    const q = k.split(":")[0];
    return `${QUESTION_LABELS[q] ?? q}: ${displayAnswer(p.draft.answers[q])}`;
  });

  return (
    <div className="qcard">
      <div className="q-meta">Final check</div>
      <h3 className="q-prompt">Here's how I understood it. Is this right?</h3>
      <p className="small muted">Look closely at "How it gets the information". Fix anything that's wrong before you continue.</p>
      <dl className="playback">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.text}</dd>
            <button type="button" className="link-btn" onClick={() => p.onEdit(r.qid)} aria-label={`Change ${r.label.toLowerCase()}`}>Change</button>
          </div>
        ))}
      </dl>
      {unsure.length > 0 && <p className="small"><strong>You weren't sure about:</strong> {unsure.join(", ")}. {p.demo ? "Nothing is sent to i-Tech in this demo, so decide with what you have now." : "The i-Tech team will help decide."}</p>}
      {assumed.length > 0 && <p className="small"><strong>Recommended for you:</strong> {assumed.join("; ")}.</p>}
      {(p.draft.later ?? []).length > 0 && <p className="small"><strong>Saved to design next:</strong> {(p.draft.later ?? []).join("; ")}.</p>}
      <div className="actions">
        <button type="button" className="btn-ghost" onClick={p.onBack} disabled={!p.canBack}>Back</button>
        <span className="spacer" />
        <button type="button" className="btn" onClick={p.onConfirm}>Yes, that's right</button>
      </div>
    </div>
  );
}
