import { useMemo, useState } from "react";
import type { HostAdapter, UaiUser } from "../../host/adapter";
import type { StudioDraft } from "../../schema/draft";
import type { BlueprintView } from "../blueprint/derive";
import { formatDate } from "../host";
import { AFTER_SUBMIT, TECHNICAL } from "../interview/bank";
import { toBlueprint, toInternal } from "./build";
import { buildGuide, type GuideStep } from "./guide";
import type { RecipeMatch } from "./recipes";
import { REFERRAL_PHRASE, TIER_LABELS, TIER_SUMMARY, type TierResult } from "./scoring";
import { skillFileName, skillMarkdown } from "./skill";

type Submitted = NonNullable<StudioDraft["submitted"]>;

interface Props {
  draft: StudioDraft; view: BlueprintView; user: UaiUser; host: HostAdapter; match: RecipeMatch | null;
  result: TierResult; onUpdate: (patch: Partial<StudioDraft>) => void; onOpenRequests: () => void;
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
  const technical = draft.technical ?? {};
  const key = String(result.tier);
  const stamp = () => new Date().toISOString();
  const sendFailed = "We could not send your request. Your answers are saved, so try again in a moment.";

  async function attempt(task: () => Promise<Submitted | null>, failMessage: string) {
    setBusy(true); setError(null);
    try { const s = await task(); if (s) p.onUpdate({ submitted: s }); }
    catch { setError(failMessage); }
    finally { setBusy(false); }
  }

  const send = (kind: "Build" | "Referral") => attempt(async () => {
    const { id } = await host.submitRequest({ kind, blueprint: bp, internal: toInternal(draft, result) });
    return { id, kind, at: stamp() };
  }, sendFailed);

  const sendForApproval = () => attempt(async () => {
    const { id } = await host.submitSkillForApproval(new Blob([skillMarkdown(bp)], { type: "text/markdown" }), bp);
    return { id, kind: "Approval", at: stamp() };
  }, sendFailed);

  const buildForMe = () => attempt(async () => {
    if (!host.createComponent) { setFallback(true); return null; }
    const r = await host.createComponent({ kind: "skill", name: bp.task, content: skillMarkdown(bp) });
    if (!r.ok) { setFallback(true); return null; }
    return { id: r.id ?? "", kind: "Built", at: stamp() };
  }, "Build Studio could not create the skill. Download SKILL.md or send it to i-Tech for approval instead.");

  if (draft.submitted) {
    const s = draft.submitted;
    return (
      <div className="result">
        <div className="result-head done">
          <div className="q-meta">Done</div>
          {s.kind === "Built" ? (
            <>
              <h3 className="result-title">Your skill is ready</h3>
              <p>Build Studio added the skill to your UAi workspace. Follow the guide below to finish setting it up and test it.</p>
            </>
          ) : (
            <>
              <h3 className="result-title">Request {s.id} sent</h3>
              <p>{AFTER_SUBMIT}</p>
              <p className="small muted">Sent {formatDate(s.at)}.</p>
            </>
          )}
        </div>
        {s.kind === "Built" ? <GuideList steps={guide} /> : <button className="btn" onClick={p.onOpenRequests}>Open My requests</button>}
      </div>
    );
  }

  const selfBuild = result.tier === 1 || result.tier === 2;

  return (
    <div className="result">
      <div className={`result-head tier-${key}`}>
        <div className="q-meta">Your build path</div>
        <h3 className="result-title">{TIER_LABELS[key]}</h3>
        <p>{TIER_SUMMARY[key]}</p>
      </div>
      {result.provisional && <p className="note">This path may change after the i-Tech team reviews it.</p>}
      {match && <p className="small">This matches a common pattern: <strong>{match.recipe.title}</strong>.</p>}
      {result.governance && <p className="note">Because this involves student or HR information, the i-Tech team adds a governance review.</p>}
      {result.reasons.length + result.hardStops.length > 0 && (
        <details className="why">
          <summary>Why this path</summary>
          <ul>{[...result.reasons, ...result.hardStops].map((r) => <li key={r}>{r}</li>)}</ul>
        </details>
      )}

      {selfBuild && (<><h3 className="sub">Step-by-step guide</h3><GuideList steps={guide} /></>)}

      {result.tier === 2 && (
        <div className="result-actions">
          {host.createComponent && !fallback && <button className="btn" disabled={busy} onClick={buildForMe}>{busy ? "Building" : "Build it for me"}</button>}
          <button className="btn-ghost" onClick={() => download(skillFileName(bp), skillMarkdown(bp))}>Download SKILL.md</button>
          {(!host.createComponent || fallback) && <button className="btn" disabled={busy} onClick={sendForApproval}>{busy ? "Sending" : "Send to i-Tech for approval"}</button>}
        </div>
      )}

      {(result.tier === 3 || result.tier === 4) && (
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
          <div className="result-actions">
            <button className="btn" disabled={busy} onClick={() => send("Build")}>{busy ? "Sending" : "Send to the i-Tech team"}</button>
          </div>
        </>
      )}

      {result.tier === "R" && (
        <>
          <p>Your request goes to the central i-Tech queue, and {result.referralTo ? REFERRAL_PHRASE[result.referralTo] : "the right specialist"} will follow up with you.</p>
          <div className="result-actions">
            <button className="btn" disabled={busy} onClick={() => send("Referral")}>{busy ? "Sending" : "Send to the i-Tech team"}</button>
          </div>
        </>
      )}

      {selfBuild && (
        <p className="small">Prefer help?{" "}
          <button type="button" className="link-btn" disabled={busy} onClick={() => send("Build")}>Send it to the i-Tech team instead</button>
        </p>
      )}
      {error && <p className="error-inline" role="alert">{error}</p>}
    </div>
  );
}
