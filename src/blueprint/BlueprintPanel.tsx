import { STATUS_LABELS } from "./connectors";
import type { BlueprintView } from "./derive";
import { COMPONENT_LABELS, COMPONENT_ORDER } from "./labels";
import { demoLine } from "../config/features";

const CONF_LABEL: Record<string, string> = { confirmed: "Confirmed", inferred: "From your answers", missing: "Not set yet" };

interface Props {
  view: BlueprintView | null; editable: boolean; onEdit: (qid: string) => void;
  path?: { label: string; provisional: boolean } | null;
  demo?: boolean;
}

export default function BlueprintPanel({ view, editable, onEdit, path, demo = false }: Props) {
  const line = (s: string) => (demo ? demoLine(s) : s);
  if (!view) return <p className="muted">Your blueprint builds here as you answer.</p>;
  const hits = new Map(view.components.map((c) => [c.kind, c.reason]));
  return (
    <div className="bp">
      {view.title && (
        <div className="bp-head">
          <div className="bp-title">{view.title}</div>
          {view.area && <span className="badge">{view.area}</span>}
        </div>
      )}
      {view.outcome && <p className="small"><strong>When it works:</strong> {view.outcome}</p>}
      <p className="small muted" aria-live="polite">Check-ins confirmed: {view.checkpointsConfirmed} of {view.checkpointsTotal}</p>

      <div className="flow">
        {view.flow.map((b, i) => (
          <div key={b.id}>
            <div className={`flow-step ${b.status}`}>
              <div className="flow-row">
                <span className="flow-label">{b.label}</span>
                <span className={`conf conf-${b.status}`}>{CONF_LABEL[b.status] ?? b.status}</span>
                <span className="spacer" />
                {editable && b.status !== "missing" && (
                  <button type="button" className="link-btn" onClick={() => onEdit(b.qid)} aria-label={`Change ${b.label.toLowerCase()}`}>Change</button>
                )}
              </div>
              {b.id === "sources" && view.sources.length > 0 ? (
                <ul className="src-list">
                  {view.sources.map((s) => (
                    <li key={s.name}>
                      <div className="src-top"><span>{s.name}</span><span className={`src-status st-${s.status}`}>{STATUS_LABELS[s.status]}</span></div>
                      {s.scope && <div className="small muted">{s.scope}</div>}
                      {s.note && <div className="small muted">{s.note}</div>}
                    </li>
                  ))}
                </ul>
              ) : b.text ? (
                <div key={b.text} className="flow-text flash">{b.text}</div>
              ) : (
                <div className="muted small">{b.hint}: not set yet</div>
              )}
              {b.details.map((t) => <div key={t} className="small muted">{t}</div>)}
            </div>
            {i < view.flow.length - 1 && <div className="flow-arrow" aria-hidden="true">↓</div>}
          </div>
        ))}
      </div>

      <h3 className="sub">What it will use</h3>
      <div className="chips">
        {COMPONENT_ORDER.map((k) => (
          <span key={k} className={`chip${hits.has(k) ? " on" : ""}`} title={hits.get(k)}>
            {COMPONENT_LABELS[k]}{hits.has(k) && <span className="sr-only"> (included)</span>}
          </span>
        ))}
      </div>
      {view.components.length > 0 ? (
        <ul className="reasons">{view.components.map((c) => <li key={c.kind}><strong>{COMPONENT_LABELS[c.kind]}:</strong> {c.reason}</li>)}</ul>
      ) : <p className="muted small">Pieces light up as your answers show what is needed.</p>}

      {view.sensitivity.length > 0 && (
        <>
          <h3 className="sub">Sensitive information</h3>
          <div className="chips">{view.sensitivity.map((s) => <span key={s} className="badge warn">{s}</span>)}</div>
          {view.governance.length > 0 && <ul className="reasons">{view.governance.map((g) => <li key={g}>{line(g)}</li>)}</ul>}
        </>
      )}

      <h3 className="sub">Open questions</h3>
      {view.openQuestions.length > 0
        ? <ul className="open-q">{view.openQuestions.map((q) => <li key={q}>{line(q)}</li>)}</ul>
        : <p className="muted small">None so far.</p>}

      <h3 className="sub">Build path</h3>
      {path ? (
        <p><span className="badge path">{path.label}</span>{path.provisional && <span className="small muted"> May change after i-Tech review.</span>}</p>
      ) : <p className="muted small">Shown when you finish the questions.</p>}
    </div>
  );
}
