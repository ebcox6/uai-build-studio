import { useMemo, useState } from "react";
import type { ConnectedApp, HostAdapter, UaiUser } from "../../host/adapter";
import type { StudioDraft } from "../../schema/draft";
import type { CompletionState, Evidence, StateMark } from "../../schema/states";
import type { BlueprintView } from "../blueprint/derive";
import { CAPABILITIES_REVIEWED, READINESS_LABELS, allReady, requiredOperations } from "../blueprint/operations";
import { formatDate } from "../host";
import { AFTER_SUBMIT, TECHNICAL } from "../interview/bank";
import { toBlueprint, toInternal } from "./build";
import { buildGuide, promptText, type GuideStep } from "./guide";
import { decideOutcome } from "./outcome";
import type { RecipeMatch } from "./recipes";
import type { TierResult } from "./scoring";
import { skillFileName, skillMarkdown } from "./skill";
import StateTracker from "./StateTracker";

interface Props {
  draft: StudioDraft; view: BlueprintView; user: UaiUser; host: HostAdapter; match: RecipeMatch | null;
  result: TierResult; apps?: ConnectedApp[]; onUpdate: (patch: Partial<StudioDraft>) => void; onOpenRequests: () => void;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function GuideList({ steps }: { steps: GuideStep[] }) {
  const [copied, setCopied] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  async function copy(i: number, text: string) {
    try { await navigator.clipboard.writeText(text); setFailed(false); setCopied(i); setTimeout(() => setCopied(null), 2000); }
    catch { setFailed(true); }
  }
  return (
    <>
      <ol className="guide">
        {steps.map((s, i) => (
          <li key={i}>
            <div className="guide-title">{s.title}</div>
            <p>{s.detail}</p>
            {s.copy && (
              <>
                <div className="copy-head">
                  <span className="small muted">{s.copyLabel ?? "Text to paste"}</span>
                  <button type="button" className="link-btn" onClick={() => copy(i, s.copy ?? "")}>{copied === i ? "Copied" : "Copy"}</button>
                </div>
                <pre className="copy-box">{s.copy}</pre>
              </>
            )}
          </li>
        ))}
      </ol>
      {failed && <p className="error-inline small">Copying is blocked here. Select the text in the box and copy it instead.</p>}
    </>
  );
}

export default function ResultPanel(p: Props) {
  const { draft, view, user, host, match, result } = p;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);

  const bp = useMemo(() => toBlueprint(draft, view, user, result, match), [draft, view, user, result, match]);
  const guide = useMemo(() => buildGuide(bp), [bp]);
  const ops = useMemo(() => requiredOperations(draft, p.apps ?? []), [draft, p.apps]);
  const outcome = useMemo(() => decideOutcome(result, ops), [result, ops]);
  const opsReady = allReady(ops);
  const marks = draft.states ?? [];
  const technical = draft.technical ?? {};
  const stamp = () => new Date().toISOString();
  const sendFailed = "We could not send your request. Your answers are saved, so try again in a moment.";

  const mark = (state: CompletionState, evidence: Evidence, note?: string): StateMark => ({ state, at: stamp(), by: user.email, evidence, note });
  const withDrafted = (ms: StateMark[]) => (ms.some((m) => m.state === "drafted") ? ms : [mark("drafted", "generated"), ...ms]);

  const manual: GuideStep = {
    title: "Use the manual version today",
    detail: "Open a new UAi chat, paste this text, then paste or attach the information it needs. It does not connect to other systems or run on its own.",
    copy: promptText(bp),
    copyLabel: "Manual version",
  };

  function internalWithOps() {
    const internal = toInternal(draft, result);
    internal.notes.push(`Requester outcome: ${outcome.title}`);
    internal.notes.push(`Required operations (capability list ${CAPABILITIES_REVIEWED}):\n${ops.map((o) => `- ${o.label} [${o.detail}]: ${READINESS_LABELS[o.readiness]}`).join("\n")}`);
    return internal;
  }

  async function attempt(task: () => Promise<Partial<StudioDraft> | null>, failMessage: string) {
    setBusy(true); setError(null);
    try { const patch = await task(); if (patch) p.onUpdate(patch); }
    catch { setError(failMessage); }
    finally { setBusy(false); }
  }

  const send = (kind: "Build" | "Referral") => attempt(async () => {
    const { id } = await host.submitRequest({ kind, blueprint: bp, internal: internalWithOps() });
    return { submitted: { id, kind, at: stamp() }, states: withDrafted(marks) };
  }, sendFailed);

  const sendForApproval = () => attempt(async () => {
    const { id } = await host.submitSkillForApproval(new Blob([skillMarkdown(bp)], { type: "text/markdown" }), bp);
    return { submitted: { id, kind: "Approval", at: stamp() }, states: withDrafted(marks) };
  }, sendFailed);

  const buildForMe = () => attempt(async () => {
    if (!host.createComponent) { setFallback(true); return null; }
    const r = await host.createComponent({ kind: "skill", name: bp.task, content: skillMarkdown(bp) });
    if (!r.ok) { setFallback(true); return null; }
    return {
      submitted: { id: r.id ?? "", kind: "Built", at: stamp() },
      states: [...withDrafted(marks), mark("configured", "uai_confirmed", `Skill created in UAi${r.id ? ` (${r.id})` : ""}`)],
    };
  }, "Build Studio could not create the skill. Download SKILL.md or send it to i-Tech for approval instead.");

  const confirmState = (state: CompletionState, note: string) =>
    p.onUpdate({ states: [...withDrafted(marks), mark(state, "requester_confirmed", note)] });

  if (draft.submitted) {
    const s = draft.submitted;
    const built = s.kind === "Built";
    return (
      <div className="result">
        <div className="result-head done">
          <div className="q-meta">{built ? "Configured" : "Request sent"}</div>
          {built ? (
            <>
              <h3 className="result-title">Skill configured</h3>
              <p>Build Studio created the skill in your UAi workspace. It is not active yet. Next: connect what it needs, test it against your example, then put it to use.</p>
            </>
          ) : (
            <>
              <h3 className="result-title">Request {s.id} sent</h3>
              <p>Nothing is built yet. Your instructions are drafted and went to the i-Tech team with your answers. {AFTER_SUBMIT}</p>
              <p className="small muted">Sent {formatDate(s.at)}.</p>
            </>
          )}
        </div>
        <StateTracker marks={marks} opsReady={opsReady} selfManaged={built} onMark={confirmState} />
        {built ? <GuideList steps={guide} /> : (
          <>
            <GuideList steps={[manual]} />
            <button className="btn" onClick={p.onOpenRequests}>Open My requests</button>
          </>
        )}
      </div>
    );
  }

  const selfBuild = outcome.outcome !== "itech_builds" && (result.tier === 1 || result.tier === 2);

  return (
    <div className="result">
      <div className={`result-head outcome-${outcome.outcome}`}>
        <div className="q-meta">Your result</div>
        <h3 className="result-title">{outcome.title}</h3>
        <dl className="outcome-qa">
          <div><dt>Can I use it now?</dt><dd>{outcome.canUseNow}</dd></div>
          <div><dt>What needs help?</dt><dd>{outcome.needsHelp}</dd></div>
          <div><dt>Who owns the next step?</dt><dd>{outcome.nextOwner}</dd></div>
        </dl>
      </div>

      {result.provisional && <p className="note">This may change after the i-Tech team reviews it.</p>}
      {match && <p className="small">This matches a common pattern: <strong>{match.recipe.title}</strong>.</p>}
      {result.governance && <p className="note">Because this involves student or HR information, the i-Tech team adds a governance review.</p>}
      {result.reasons.length + result.hardStops.length > 0 && (
        <details className="why">
          <summary>Why this result</summary>
          <ul>{[...result.reasons, ...result.hardStops].map((r) => <li key={r}>{r}</li>)}</ul>
        </details>
      )}

      <h3 className="sub">What it needs to do</h3>
      <ul className="ops">
        {ops.map((o) => (
          <li key={o.key}>
            <div className="op-top">
              <span>{o.label}</span>
              <span className={`op-status op-${o.readiness}`}>{READINESS_LABELS[o.readiness]}</span>
            </div>
            <div className="small muted">{o.detail}</div>
            {o.workaround && o.readiness !== "ready" && <div className="small">Instead: {o.workaround}</div>}
            {o.note && <div className="small muted">{o.note}</div>}
          </li>
        ))}
      </ul>
      <p className="small muted">Checked against i-Tech's capability list, reviewed {CAPABILITIES_REVIEWED}. The i-Tech team confirms anything marked not verified.</p>

      {selfBuild ? (
        <><h3 className="sub">Step-by-step guide</h3><GuideList steps={guide} /></>
      ) : (
        <><h3 className="sub">Use it today</h3><GuideList steps={[manual]} /></>
      )}

      {selfBuild && result.tier === 2 && (
        <div className="result-actions">
          {host.createComponent && !fallback && <button className="btn" disabled={busy} onClick={buildForMe}>{busy ? "Building" : "Build it for me"}</button>}
          <button className="btn-ghost" onClick={() => download(skillFileName(bp), skillMarkdown(bp))}>Download SKILL.md</button>
          {(!host.createComponent || fallback) && <button className="btn" disabled={busy} onClick={sendForApproval}>{busy ? "Sending" : "Send to i-Tech for approval"}</button>}
        </div>
      )}

      {!selfBuild && outcome.submitKind && (
        <>
          {result.tier !== "R" && (
            <>
              <h3 className="sub">A few technical details (optional)</h3>
              <p className="small muted">These help the i-Tech team plan the build. Skip any you are unsure about.</p>
              <div className="fields">
                {TECHNICAL.map((t) => (
                  <label className="field" key={t.id}>
                    <span>{t.prompt}</span>
                    <input type="text" value={technical[t.id] ?? ""} onChange={(e) => p.onUpdate({ technical: { ...technical, [t.id]: e.target.value } })} />
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="result-actions">
            <button className="btn" disabled={busy} onClick={() => send(outcome.submitKind ?? "Build")}>{busy ? "Sending" : "Send to the i-Tech team"}</button>
          </div>
        </>
      )}

      {selfBuild && (
        <p className="small">Prefer help?{" "}
          <button type="button" className="link-btn" disabled={busy} onClick={() => send("Build")}>Send it to the i-Tech team instead</button>
        </p>
      )}

      <StateTracker marks={marks} opsReady={opsReady} selfManaged={selfBuild} onMark={confirmState} />
      {error && <p className="error-inline" role="alert">{error}</p>}
    </div>
  );
}
