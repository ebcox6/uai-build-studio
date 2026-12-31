import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { Answer, Step } from "../../schema/draft";
import { SECTION_LABELS, type Question } from "./bank";
import Dictation from "./Dictation";
import { FIELD_LABELS, KEEP_TOGETHER, NUMBER_FIELDS, OPTIONAL_FIELDS, OTHER_PREFIX, displayAnswer, splitIdeas } from "./engine";
import { suggestFields } from "./fieldHints";
import { SCHEDULE_DAYS, SCHEDULE_TIMES, TIMEZONES, formatSchedule, schedulePrefill } from "./schedule";

const NONE = "None of these";
const OTHER = "Something else";
const NO_UNSURE = ["q00", "q01"];

interface Props {
  question: Question; step: Step; stored?: Answer; mainAnswer?: Answer; examples: string[]; sources: string[];
  hintText?: string; canBack: boolean; onSubmit: (v: Answer) => void; onSkip: () => void; onBack: () => void;
  onUnsure?: () => void; onAssume?: (v: Answer) => void;
  working?: Record<string, unknown>; onWorking?: (w: Record<string, unknown>) => void;
  onChooseSource?: () => void;
  goal?: string;
}

const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return "";
  const c = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : `${c}.`;
};

export default function QuestionCard(p: Props) {
  const { question: q, step, stored: s } = p;
  const isSplit = step.kind === "branch" && q.id === "q01";
  const ideas = isSplit ? splitIdeas(displayAnswer(p.mainAnswer)) : [];
  const branchInput = step.kind === "branch" ? q.branchInputs[String(p.mainAnswer)] : undefined;
  const kind: string = isSplit ? "split" : step.kind === "main" ? q.input : branchInput === "schedule" ? "schedule" : "text";
  const prompt = isSplit ? "This sounds like more than one build. Which should we design first?"
    : step.kind === "branch" ? q.branches[String(p.mainAnswer)] ?? q.prompt
    : step.kind === "followup" ? q.followUp ?? q.prompt : q.prompt;

  // Unsaved working values for this step win over the stored answer, key by key.
  const W = p.working ?? {};
  const w = <T,>(k: string, fallback: T): T => (W[k] !== undefined ? (W[k] as T) : fallback);
  const storedRecord: Record<string, string> = s && typeof s === "object" && !Array.isArray(s) ? s : {};
  const storedText = typeof s === "string" ? s : "";
  const storedList = Array.isArray(s) ? s : [];

  const initRecord = w<Record<string, string>>("record", storedRecord);
  const initText = w<string>("text", storedText);
  const prefill = schedulePrefill(storedText, p.goal ?? "");
  const initSched = { days: w<string>("days", prefill.days), time: w<string>("time", prefill.time), timezone: w<string>("zone", prefill.timezone) };

  const [text, setText] = useState(initText);
  const [otherChoice, setOtherChoice] = useState(w<boolean>("otherChoice", kind === "choice" && q.allowOther && storedText !== "" && !q.options.includes(storedText)));
  const [multi, setMulti] = useState<string[]>(w<string[]>("multi", kind === "fields_pick"
    ? storedList.filter((v) => !v.startsWith(OTHER_PREFIX))
    : storedList.map((v) => (v.startsWith(OTHER_PREFIX) ? OTHER : v))));
  const [other, setOther] = useState(w<string>("other", storedList.find((v) => v.startsWith(OTHER_PREFIX))?.slice(OTHER_PREFIX.length) ?? ""));
  const [record, setRecord] = useState<Record<string, string>>(initRecord);
  const [customField, setCustomField] = useState<Record<string, boolean>>(() => {
    const out: Record<string, boolean> = {};
    Object.entries(q.fieldOptions).forEach(([k, opts]) => {
      const v = storedRecord[k];
      if (v && !opts.includes(v)) out[k] = true;
    });
    return w<Record<string, boolean>>("customField", out);
  });
  const [days, setDays] = useState(initSched.days);
  const [time, setTime] = useState(initSched.time);
  const [zone, setZone] = useState(initSched.timezone);
  const [fileNote, setFileNote] = useState("");
  const [coachOpen, setCoachOpen] = useState(w<boolean>("coachOpen", false));
  const [coachAns, setCoachAns] = useState<string[]>(w<string[]>("coachAns", []));
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Reports the working values to the draft. The mount snapshot is not reported, so opening a question never dirties the draft.
  const workingValues = { text, otherChoice, multi, other, record, customField, days, time, zone, coachOpen, coachAns };
  const workingJson = JSON.stringify(workingValues);
  const reported = useRef(workingJson);
  const report = (vals: typeof workingValues) => {
    const j = JSON.stringify(vals);
    if (j === reported.current) return;
    reported.current = j;
    p.onWorking?.(vals);
  };
  useEffect(() => { report(workingValues); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [workingJson]);
  // Typed text is reported in the change event itself (synchronously), not only after the next commit.
  const typed = (v: string) => { setText(v); report({ ...workingValues, text: v }); };

  const keys = kind === "text_per_source" ? p.sources : q.fields;
  const filled = (k: string) => (record[k] ?? "").trim() !== "";
  const valid =
    kind === "choice" ? q.options.includes(text) || (otherChoice && text.trim() !== "")
    : kind === "split" ? text !== ""
    : kind === "multi_choice" ? multi.length > 0 && (!multi.includes(OTHER) || other.trim() !== "")
    : kind === "fields_pick" ? multi.length > 0 || other.trim() !== ""
    : kind === "schedule" ? days !== "" && time !== "" && zone !== ""
    : kind === "text_per_source" || kind === "structured"
      ? keys.length > 0 && keys.every((k) => OPTIONAL_FIELDS.includes(k) || filled(k))
      : text.trim() !== "";

  function value(): Answer {
    if (kind === "schedule") return formatSchedule(days, time, zone);
    if (kind === "fields_pick") return [...multi, ...(other.trim() ? [OTHER_PREFIX + other.trim()] : [])];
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

  function focusEnd() {
    requestAnimationFrame(() => {
      const el = textRef.current;
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
  }

  function addStep(starter: string) {
    setText((cur) => {
      const lines = cur.split("\n").filter((l) => l.trim() !== "");
      const prefix = lines.length ? `${cur.replace(/\s+$/, "")}\n` : "";
      return `${prefix}${lines.length + 1}. ${starter} `;
    });
    focusEnd();
  }

  function addSpoken(t: string) {
    setText((cur) => (cur.trim() ? `${cur.replace(/\s+$/, "")}${hasStarters ? "\n" : " "}${t}` : t));
  }

  // "Help me answer": short thinking questions whose answers are written into the box.
  function applyCoach() {
    const parts = q.coach.map((_, i) => (coachAns[i] ?? "").trim()).filter(Boolean);
    if (!parts.length) return;
    const existing = text.split("\n").filter((l) => l.trim()).length;
    const addition = q.coachJoin === "steps"
      ? parts.map((x, i) => `${existing + i + 1}. ${x}`).join("\n")
      : parts.map(sentence).join(" ");
    setText((cur) => (cur.trim() ? `${cur.replace(/\s+$/, "")}\n${addition}` : addition));
    setCoachAns([]);
    setCoachOpen(false);
    focusEnd();
  }

  function pickOption(k: string, v: string) {
    if (v === OTHER) { setCustomField({ ...customField, [k]: true }); setRecord({ ...record, [k]: "" }); }
    else { setCustomField({ ...customField, [k]: false }); setRecord({ ...record, [k]: v }); }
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

  const meta = isSplit ? "One build at a time" : step.kind === "followup" ? "A little more detail" : step.kind === "branch" ? "One more detail" : SECTION_LABELS[q.section] ?? "";
  const canSkip = step.kind === "followup" || (step.kind === "main" && !q.required);
  const hasStarters = step.kind === "main" && q.stepStarters.length > 0;
  const isTyped = kind === "text" || kind === "text_or_upload";
  const showCoach = isTyped && step.kind === "main" && q.coach.length > 0;
  const showUnsure = step.kind === "main" && !NO_UNSURE.includes(q.id) && !!p.onUnsure;
  const showRecommend = step.kind === "main" && !!q.recommend && !!p.onAssume;
  const chips = kind === "fields_pick" ? Array.from(new Set([...suggestFields(p.sources, p.hintText ?? ""), ...multi])) : [];

  return (
    <form className="qcard" onSubmit={(e) => { e.preventDefault(); if (valid) p.onSubmit(value()); }}>
      <div className="q-meta">{meta}</div>
      <h3 className="q-prompt" id="q-prompt">{prompt}</h3>
      {step.kind !== "main" && !isSplit && p.mainAnswer !== undefined && <p className="muted small">You said: "{displayAnswer(p.mainAnswer)}"</p>}
      {isSplit && <p className="muted">Designing one at a time is faster and gets each one right. We'll save the others so you can design them next.</p>}
      {step.kind === "main" && q.help && <p className="muted">{q.help}</p>}

      {step.kind === "main" && p.examples.length > 0 && (
        <details className="examples">
          <summary className="small">Need ideas? See {p.examples.length} examples</summary>
          <ul>{p.examples.map((ex) => (
            <li key={ex}>
              <button type="button" className="example-btn" style={{ whiteSpace: "pre-line" }} onClick={() => { setOtherChoice(false); setText(ex); }}>{ex}</button>
            </li>
          ))}</ul>
        </details>
      )}

      {kind === "split" && (
        <div className="options" role="radiogroup" aria-labelledby="q-prompt">
          {[...ideas, KEEP_TOGETHER].map((o) => (
            <button key={o} type="button" role="radio" aria-checked={text === o} className={`option${text === o ? " on" : ""}`} onClick={() => setText(o)}>{o}</button>
          ))}
        </div>
      )}

      {kind === "choice" && (
        <>
          <div className="options" role="radiogroup" aria-labelledby="q-prompt">
            {q.options.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={!otherChoice && text === o}
                className={`option${!otherChoice && text === o ? " on" : ""}`}
                onClick={() => { setOtherChoice(false); setText(o); }}>{o}</button>
            ))}
            {q.allowOther && (
              <button type="button" role="radio" aria-checked={otherChoice} className={`option${otherChoice ? " on" : ""}`}
                onClick={() => { if (!otherChoice) { setOtherChoice(true); setText(""); } }}>Other</button>
            )}
          </div>
          {otherChoice && (
            <label className="field"><span>Describe it in a few words</span>
              <input type="text" value={text} autoFocus onChange={(e) => typed(e.target.value)} /></label>
          )}
        </>
      )}

      {kind === "multi_choice" && (
        <>
          <div className="options" role="group" aria-labelledby="q-prompt">
            {q.options.map((o) => (
              <button key={o} type="button" aria-pressed={multi.includes(o)} className={`option${multi.includes(o) ? " on" : ""}`} onClick={() => toggle(o)}>{o}</button>
            ))}
          </div>
          {multi.includes(OTHER) && (
            <label className="field"><span>Which system? Name it, for example Gmail or Klaviyo.</span>
              <input type="text" value={other} onChange={(e) => setOther(e.target.value)} /></label>
          )}
        </>
      )}

      {kind === "fields_pick" && (
        <>
          <div className="small muted">Suggested from your answers. Click each one it needs.</div>
          <div className="options" role="group" aria-labelledby="q-prompt">
            {chips.map((c) => (
              <button key={c} type="button" aria-pressed={multi.includes(c)} className={`option${multi.includes(c) ? " on" : ""}`}
                onClick={() => setMulti((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]))}>{c}</button>
            ))}
          </div>
          <label className="field"><span>Anything else it needs to look at? (optional)</span>
            <input type="text" value={other} placeholder="For example: the job number in the subject line" onChange={(e) => setOther(e.target.value)} /></label>
        </>
      )}

      {kind === "schedule" && (
        <div className="fields">
          <label className="field"><span>Which days</span>
            <select value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="">Choose one</option>
              {SCHEDULE_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="field"><span>What time</span>
            <select value={time} onChange={(e) => setTime(e.target.value)}>
              {SCHEDULE_TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="field"><span>Time zone</span>
            <select value={zone} onChange={(e) => setZone(e.target.value)}>
              {TIMEZONES.map((z) => <option key={z.label} value={z.label}>{z.label}</option>)}
            </select>
          </label>
        </div>
      )}

      {hasStarters && (
        <div>
          <div className="small muted">Add a step:</div>
          <div className="options">
            {q.stepStarters.map((st) => (
              <button key={st} type="button" className="option" onClick={() => addStep(st)}>+ {st}</button>
            ))}
          </div>
        </div>
      )}

      {isTyped && (
        <textarea
          ref={textRef}
          rows={hasStarters ? 7 : 4}
          value={text}
          aria-labelledby="q-prompt"
          placeholder={step.kind === "main" ? q.placeholder ?? (hasStarters ? "1. Find ...\n2. Sort by ...\n3. Draft ..." : "") : ""}
          onChange={(e) => typed(e.target.value)}
        />
      )}

      {isTyped && (
        <div className="help-row">
          <Dictation onText={addSpoken} />
          {showCoach && (
            <button type="button" className="link-btn" aria-expanded={coachOpen} onClick={() => setCoachOpen(!coachOpen)}>
              {coachOpen ? "Hide help" : "Help me answer"}
            </button>
          )}
        </div>
      )}

      {showCoach && coachOpen && (
        <div className="coach">
          <div className="small"><strong>Answer what you can.</strong> Short notes are fine. We'll write them into the box for you to edit.</div>
          {q.coach.map((c, i) => (
            <label className="field" key={c}><span>{c}</span>
              <input type="text" value={coachAns[i] ?? ""} onChange={(e) => {
                const next = [...coachAns]; next[i] = e.target.value; setCoachAns(next);
              }} />
            </label>
          ))}
          <div className="actions">
            <button type="button" className="btn-ghost" onClick={applyCoach} disabled={!coachAns.some((x) => (x ?? "").trim())}>Add to my answer</button>
          </div>
        </div>
      )}

      {kind === "text_or_upload" && (
        <label className="upload">Or add a sample file (.txt, .csv, .md, .eml). Use made-up or cleaned data.
          <input type="file" accept=".txt,.csv,.md,.eml" onChange={onFile} />
          {fileNote && <span>{fileNote}</span>}
        </label>
      )}
      {kind === "date" && <input type="date" value={text} aria-labelledby="q-prompt" onChange={(e) => typed(e.target.value)} />}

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
              ) : q.fieldOptions[k] ? (
                <>
                  <select value={customField[k] ? OTHER : record[k] ?? ""} onChange={(e) => pickOption(k, e.target.value)}>
                    <option value="">Choose one</option>
                    {q.fieldOptions[k].map((o) => <option key={o} value={o}>{o}</option>)}
                    <option value={OTHER}>Something else (type it)</option>
                  </select>
                  {customField[k] && (
                    <input type="text" value={record[k] ?? ""} placeholder="Describe what you want"
                      aria-label={`${FIELD_LABELS[k] ?? k}, your own wording`}
                      onChange={(e) => setRecord({ ...record, [k]: e.target.value })} />
                  )}
                </>
              ) : (
                <input
                  type={NUMBER_FIELDS.includes(k) ? "number" : "text"}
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
        {showRecommend && <button type="button" className="btn-ghost" onClick={() => p.onAssume?.(q.recommend ?? "")}>Not sure, recommend one</button>}
        {showUnsure && !showRecommend && <button type="button" className="btn-ghost" onClick={p.onUnsure}>Not sure</button>}
        {canSkip && !showUnsure && <button type="button" className="btn-ghost" onClick={p.onSkip}>Skip for now</button>}
        {kind === "text_per_source" && keys.length === 0 && p.onChooseSource ? (
          <button type="button" className="btn" onClick={p.onChooseSource}>Choose a source</button>
        ) : (
          <button type="submit" className="btn" disabled={!valid}>Continue</button>
        )}
      </div>
    </form>
  );
}
