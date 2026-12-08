import { useState, type ChangeEvent } from "react";
import type { Answer, Step } from "../../schema/draft";
import { SECTION_LABELS, type Question } from "./bank";
import { FIELD_LABELS, NUMBER_FIELDS, OPTIONAL_FIELDS, OTHER_PREFIX, displayAnswer } from "./engine";

const NONE = "None of these";
const OTHER = "Something else";

interface Props {
  question: Question; step: Step; stored?: Answer; mainAnswer?: Answer; examples: string[]; sources: string[];
  canBack: boolean; onSubmit: (v: Answer) => void; onSkip: () => void; onBack: () => void;
}

export default function QuestionCard(p: Props) {
  const { question: q, step, stored: s } = p;
  const kind = step.kind === "main" ? q.input : "text";
  const prompt = step.kind === "branch" ? q.branches[String(p.mainAnswer)] ?? q.prompt
    : step.kind === "followup" ? q.followUp ?? q.prompt : q.prompt;

  const [text, setText] = useState(typeof s === "string" ? s : "");
  const [multi, setMulti] = useState<string[]>(Array.isArray(s) ? s.map((v) => (v.startsWith(OTHER_PREFIX) ? OTHER : v)) : []);
  const [other, setOther] = useState(Array.isArray(s) ? s.find((v) => v.startsWith(OTHER_PREFIX))?.slice(OTHER_PREFIX.length) ?? "" : "");
  const [record, setRecord] = useState<Record<string, string>>(s && typeof s === "object" && !Array.isArray(s) ? s : {});
  const [fileNote, setFileNote] = useState("");

  const keys = kind === "text_per_source" ? p.sources : q.fields;
  const filled = (k: string) => (record[k] ?? "").trim() !== "";
  const valid =
    kind === "choice" ? q.options.includes(text)
    : kind === "multi_choice" ? multi.length > 0 && (!multi.includes(OTHER) || other.trim() !== "")
    : kind === "text_per_source" || kind === "structured"
      ? keys.length > 0 && keys.every((k) => OPTIONAL_FIELDS.includes(k) || filled(k))
      : text.trim() !== "";

  function value(): Answer {
    if (kind === "multi_choice") return multi.map((m) => (m === OTHER ? OTHER_PREFIX + other.trim() : m));
    if (kind === "text_per_source" || kind === "structured") {
      const out: Record<string, string> = {};
      keys.forEach((k) => { const v = (record[k] ?? "").trim(); if (v) out[k] = v; });
      return out;
    }
    return text.trim();
  }

  function toggle(o: string) {
    setMulti((cur) => cur.includes(o) ? cur.filter((x) => x !== o) : o === NONE ? [NONE] : [...cur.filter((x) => x !== NONE), o]);
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 50_000) { setFileNote("That file is large. Paste only the column names or one example."); return; }
    const content = await file.text();
    setText((cur) => (cur ? `${cur}\n\n` : "") + content.slice(0, 5000));
    setFileNote(`Added ${file.name}.`);
  }

  const meta = step.kind === "followup" ? "A little more detail" : step.kind === "branch" ? "One more detail" : SECTION_LABELS[q.section] ?? "";
  const canSkip = step.kind === "followup" || (step.kind === "main" && !q.required);

  return (
    <form className="qcard" onSubmit={(e) => { e.preventDefault(); if (valid) p.onSubmit(value()); }}>
      <div className="q-meta">{meta}</div>
      <h3 className="q-prompt" id="q-prompt">{prompt}</h3>
      {step.kind !== "main" && p.mainAnswer !== undefined && <p className="muted small">You said: "{displayAnswer(p.mainAnswer)}"</p>}
      {step.kind === "main" && q.help && <p className="muted">{q.help}</p>}

      {step.kind === "main" && p.examples.length > 0 && (
        <div className="examples">
          <div className="small muted">Examples (click one to start from it)</div>
          <ul>{p.examples.map((ex) => (
            <li key={ex}><button type="button" className="example-btn" onClick={() => setText(ex)}>{ex}</button></li>
          ))}</ul>
        </div>
      )}

      {kind === "choice" && (
        <div className="options" role="radiogroup" aria-labelledby="q-prompt">
          {q.options.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={text === o} className={`option${text === o ? " on" : ""}`} onClick={() => setText(o)}>{o}</button>
          ))}
        </div>
      )}

      {kind === "multi_choice" && (
        <>
          <div className="options" role="group" aria-labelledby="q-prompt">
            {q.options.map((o) => (
              <button key={o} type="button" aria-pressed={multi.includes(o)} className={`option${multi.includes(o) ? " on" : ""}`} onClick={() => toggle(o)}>{o}</button>
            ))}
          </div>
          {multi.includes(OTHER) && (
            <label className="field"><span>Which system?</span>
              <input type="text" value={other} onChange={(e) => setOther(e.target.value)} /></label>
          )}
        </>
      )}

      {(kind === "text" || kind === "text_or_upload") && (
        <textarea rows={5} value={text} aria-labelledby="q-prompt" onChange={(e) => setText(e.target.value)} />
      )}
      {kind === "text_or_upload" && (
        <label className="upload">Or add a sample file (.txt, .csv, .md, .eml)
          <input type="file" accept=".txt,.csv,.md,.eml" onChange={onFile} />
          {fileNote && <span>{fileNote}</span>}
        </label>
      )}
      {kind === "date" && <input type="date" value={text} aria-labelledby="q-prompt" onChange={(e) => setText(e.target.value)} />}

      {(kind === "text_per_source" || kind === "structured") && (
        <div className="fields">
          {kind === "text_per_source" && keys.length === 0 && <p className="error-inline">Go back and choose at least one source first.</p>}
          {keys.map((k) => (
            <label className="field" key={k}>
              <span>{kind === "text_per_source" ? k : FIELD_LABELS[k] ?? k}</span>
              {k === "destination" && q.destinationOptions.length > 0 ? (
                <select value={record[k] ?? ""} onChange={(e) => setRecord({ ...record, [k]: e.target.value })}>
                  <option value="">Choose one</option>
                  {q.destinationOptions.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input
                  type={NUMBER_FIELDS.includes(k) ? "number" : "text"}
                  min={NUMBER_FIELDS.includes(k) ? 0 : undefined}
                  value={record[k] ?? ""}
                  placeholder={kind === "text_per_source" ? "For example: one inbox folder, one ticket board" : ""}
                  onChange={(e) => setRecord({ ...record, [k]: e.target.value })}
                />
              )}
            </label>
          ))}
        </div>
      )}

      {step.kind === "main" && q.note && <p className="note">{q.note}</p>}

      <div className="actions">
        <button type="button" className="btn-ghost" onClick={p.onBack} disabled={!p.canBack}>Back</button>
        <span className="spacer" />
        {canSkip && <button type="button" className="btn-ghost" onClick={p.onSkip}>Skip for now</button>}
        <button type="submit" className="btn" disabled={!valid}>Continue</button>
      </div>
    </form>
  );
}
