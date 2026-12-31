import { useState } from "react";
import {
  EVIDENCE_LABELS, STATE_LABELS, STATE_MEANING, STATE_ORDER, type CompletionState, type StateMark,
} from "../../schema/states";

const ASK: Partial<Record<CompletionState, { label: string; placeholder: string }>> = {
  configured: { label: "Name of the saved prompt, skill or task in UAi", placeholder: "For example: Overdue invoice reminders" },
  tested: { label: "What did you test it on, and did it match your example?", placeholder: "For example: ran it on last week's invoices, and it matched" },
  active: { label: "Where is it running or in use?", placeholder: "For example: scheduled task turned on, weekdays at 8:00 AM" },
};

interface Props {
  marks: StateMark[];
  opsReady: boolean;
  selfManaged: boolean;
  onMark?: (state: CompletionState, note: string) => void;
  demo?: boolean;
}

export default function StateTracker({ marks, opsReady, selfManaged, onMark, demo = false }: Props) {
  const [note, setNote] = useState("");
  const effective: StateMark[] = [...marks];
  const has = (s: CompletionState) => effective.some((m) => m.state === s);
  if (!has("drafted")) effective.unshift({ state: "drafted", at: "", by: "", evidence: "generated" });
  if (opsReady && has("configured") && !has("connected")) effective.push({ state: "connected", at: "", by: "", evidence: "capability_check" });

  let reached = -1;
  for (let i = 0; i < STATE_ORDER.length; i++) {
    if (has(STATE_ORDER[i])) reached = i;
    else break;
  }
  const next = STATE_ORDER[reached + 1];
  const ask = next ? ASK[next] : undefined;

  return (
    <div className="states">
      <h3 className="sub">Build status</h3>
      <ol className="state-list">
        {STATE_ORDER.map((s, i) => {
          const m = effective.find((x) => x.state === s);
          const cls = i <= reached ? "done" : i === reached + 1 ? "next" : "later";
          return (
            <li key={s} className={`state-item ${cls}`}>
              <div className="state-top">
                <span className="state-name">{STATE_LABELS[s]}</span>
                {i <= reached && m && (
                  <span className="small muted">
                    {EVIDENCE_LABELS[m.evidence]}{m.at ? `, ${new Date(m.at).toLocaleDateString()}` : ""}
                  </span>
                )}
              </div>
              <div className="small muted">{STATE_MEANING[s]}</div>
              {i <= reached && m?.note && <div className="small">{m.note}</div>}
            </li>
          );
        })}
      </ol>

      {!next ? (
        <p className="small">Active. There is nothing left to set up.</p>
      ) : !selfManaged ? (
        <p className="small muted">{demo
          ? "Demo: nothing moves forward on its own. Saved requests stay in this browser, and no one will follow up."
          : "The i-Tech team moves this forward and records each step. You'll see it under My requests."}</p>
      ) : next === "connected" ? (
        <p className="small">Not connected yet. Connect the apps marked "Supported after connecting" above, or send it to the i-Tech team for the items they need to check.</p>
      ) : ask && onMark ? (
        <div className="state-form">
          <label className="field">
            <span>{ask.label}</span>
            <input type="text" value={note} placeholder={ask.placeholder} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="actions">
            <button type="button" className="btn-ghost" disabled={!note.trim()} onClick={() => { onMark(next, note.trim()); setNote(""); }}>
              Mark as {STATE_LABELS[next]}
            </button>
            <span className="small muted">Only mark this once it's true. The i-Tech team can review it.</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
