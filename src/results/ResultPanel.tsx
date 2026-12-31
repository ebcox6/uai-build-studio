import { useMemo, useState } from "react";
import type { ConnectedApp, HostAdapter, UaiUser } from "../../host/adapter";
import type { StudioDraft } from "../../schema/draft";
import type { CompletionState, Evidence, StateMark } from "../../schema/states";
import type { BlueprintView } from "../blueprint/derive";
import { CAPABILITIES_REVIEWED, READINESS_LABELS, allReady } from "../blueprint/operations";
import { FEATURES, isDemoEnv } from "../config/features";
import { formatDate } from "../host";
import { TECHNICAL, type Question } from "../interview/bank";
import { toBlueprint, toInternal } from "./build";
import { buildGuide, type GuideStep } from "./guide";
import { manualFileName, manualPromptText } from "./manual";
import { outcomeFor } from "./outcomeFor";
import { receiptCopy } from "./receipt";
import type { RecipeMatch } from "./recipes";
import type { TierResult } from "./scoring";
import { skillFileName, skillMarkdown } from "./skill";
import StateTracker from "./StateTracker";

interface Props {
  draft: StudioDraft; view: BlueprintView; user: UaiUser; host: HostAdapter; match: RecipeMatch | null;
  result: TierResult; apps?: ConnectedApp[]; questions: Question[]; onUpdate: (patch: Partial<StudioDraft>) => void; onOpenRequests: () => void;
  onEdit?: (qid: string) => void;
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

function ReviewBlock({ blockers }: { blockers: string[] }) {
  return (
    <div className="note review-block" role="status">
      <strong>Review required before real use</strong>
      <ul>{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
    </div>
  );
}

export default function ResultPanel(p: Props) {
  const { draft, view, user, host, match, result, questions } = p;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);
  const demo = isDemoEnv(user.userId);

  const bp = useMemo(() => toBlueprint(draft, view, user, result, match), [draft, view, user, result, match]);
  const guide = useMemo(() => buildGuide(bp), [bp]);
  const { ops, reviewRequired, gaps, outcome } = useMemo(
    () => outcomeFor({ draft, view, result, apps: p.apps, questions, demo }),
    [draft, view, result, p.apps, questions, demo]);
  const provisional = gaps.length > 0;
  const gapLabels = gaps.map((g) => g.label);
  const opsReady = allReady(ops);
  const marks = draft.states ?? [];
  const technical = draft.technical ?? {};
  const stamp = () => new Date().toISOString();
  const sendFailed = demo
    ? "Demo: we could not save your request. Your answers stay on this page, so try again in a moment."
    : "We could not send your request. Your answers are saved, so try again in a moment.";
  const canBuild = FEATURES.buildNow && !!host.createComponent && !fallback;

  const mark = (state: CompletionState, evidence: Evidence, note?: string): StateMark => ({ state, at: stamp(), by: user.email, evidence, note });
  const withDrafted = (ms: StateMark[]) => (ms.some((m) => m.state === "drafted") ? ms : [mark("drafted", "generated"), ...ms]);

  // F1 and F2: the starter is generated separately from the full build, and is sample-data only while a review is pending.
  const manualAllowed = !reviewRequired || FEATURES.sanitizedStarterWhenReviewPending;
  const manualText = manualPromptText(bp, { sanitized: reviewRequired, gaps: gapLabels });
  const manualName = manualFileName(bp, reviewRequired, provisional);
  const manual: GuideStep = reviewRequired
    ? {
      title: "Practice with made-up data only",
      detail: "Paste this into a new UAi chat, then add only made-up or de-identified examples. Don't use real records until i-Tech confirms the review is approved.",
      copy: manualText, copyLabel: "Sample-data version",
    }
    : {
      title: "Use the manual version today",
      detail: "Paste this into a new UAi chat, then paste or attach copies of the information it needs. It works only on what you give it. It doesn't connect to other systems, send anything or run on its own.",
      copy: manualText, copyLabel: "Manual version",
    };

  const manualSection = manualAllowed ? (
    <>
      <GuideList steps={[manual]} />
      <div className="result-actions">
        <button type="button" className="btn-ghost" onClick={() => download(manualName, manualText)}>
          Download the {reviewRequired ? "sample-data" : "manual"} version
        </button>
      </div>
    </>
  ) : <p className="note">No starter is available until the review is approved.</p>;

  function internalWithOps() {
    const internal = toInternal(draft, result);
    internal.notes.push(`Requester outcome: ${outcome.title}`);
    internal.notes.push(`Required operations (capability list ${CAPABILITIES_REVIEWED}):\n${ops.map((o) => `- ${o.label} [${o.detail}]: ${READINESS_LABELS[o.readiness]}`).join("\n")}`);
    if (outcome.blockers.length) internal.notes.push(`BLOCKERS:\n${outcome.blockers.map((b) => `- ${b}`).join("\n")}`);
    if (provisional) internal.notes.push(`OPEN ITEMS (provisional draft, not yet answered):\n${gapLabels.map((g) => `- ${g}`).join("\n")}`);
    internal.notes.push(manualAllowed
      ? `Starter given to the requester (${reviewRequired ? "sample-data version" : "manual version"}):\n${manualText}`
      : "Starter given to the requester: none. Review pending and policy does not allow a sample-data starter.");
    internal.notes.push("Build now: disabled by feature flag. No workspace item was created by Build Studio.");
    return internal;
  }

  async function attempt(task: () => Promise<Partial<StudioDraft> | null>, failMessage: string) {
    setBusy(true); setError(null);
    try { const patch = await task(); if (patch) p.onUpdate(patch); }
    catch { setError(failMessage); }
    finally { setBusy(false); }
  }

  // F6: no receipt unless the queue returned a request ID.
  const send = (kind: "Build" | "Referral") => attempt(async () => {
    const r = await host.submitRequest({ kind, blueprint: bp, internal: internalWithOps() });
    if (!r?.id) throw new Error("No request ID returned");
    return { submitted: { id: r.id, kind, at: stamp() }, states: withDrafted(marks) };
  }, sendFailed);

  const sendForApproval = () => attempt(async () => {
    const r = await host.submitSkillForApproval(new Blob([skillMarkdown(bp)], { type: "text/markdown" }), bp);
    if (!r?.id) throw new Error("No request ID returned");
    return { submitted: { id: r.id, kind: "Approval", at: stamp() }, states: withDrafted(marks) };
  }, sendFailed);

  // Legacy path. Unreachable while FEATURES.buildNow is false. The MVP must create kind "prompt"
  // with verified readback and open support (see docs/release-blockers.md) before this is switched on.
  const buildForMe = () => attempt(async () => {
    if (!FEATURES.buildNow || !host.createComponent) { setFallback(true); return null; }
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
    const receiptAnswers = TECHNICAL.filter((t) => (technical[t.id] ?? "").trim() !== "");
    const built = s.kind === "Built";
    const rc = receiptCopy(s, demo);
    return (
      <div className="result">
        <div className="result-head done">
          <div className="q-meta">{rc.meta}</div>
          <h3 className="result-title">{rc.title}</h3>
          {rc.body.map((b) => <p key={b}>{b}</p>)}
          <p className="small muted">{demo ? "Saved" : "Received"} {formatDate(s.at)}.</p>
        </div>
        {receiptAnswers.length > 0 && (
          <>
            <h3 className="sub">Your technical answers</h3>
            <dl className="playback">
              {receiptAnswers.map((t) => <div key={t.id}><dt>{t.prompt}</dt><dd>{technical[t.id]}</dd></div>)}
            </dl>
          </>
        )}
        {outcome.reviewRequired && <ReviewBlock blockers={outcome.blockers} />}
        <StateTracker marks={marks} opsReady={opsReady && !provisional} selfManaged={built && !demo} onMark={confirmState} demo={demo} />
        {built ? <GuideList steps={guide} /> : (
          <>
            {manualSection}
            <button className="btn" onClick={p.onOpenRequests}>Open My requests</button>
          </>
        )}
      </div>
    );
  }

  // A provisional draft never offers a self-build guide, SKILL.md or an approval request.
  const selfBuild = !provisional && !outcome.reviewRequired && outcome.outcome !== "itech_builds" && (result.tier === 1 || result.tier === 2);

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

      {outcome.reviewRequired && <ReviewBlock blockers={outcome.blockers} />}
      {result.provisional && <p className="note">This may change after the i-Tech team reviews it.</p>}
      {match && <p className="small">This matches a common pattern: <strong>{match.recipe.title}</strong>.</p>}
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
        <>
          {provisional ? (
            <>
              <h3 className="sub">Provisional draft</h3>
              <h4 className="sub">Open items</h4>
              <ul className="ops">
                {gaps.map((g) => (
                  <li key={`${g.qid}-${g.label}`}>
                    <div className="op-top">
                      <span>{g.label}</span>
                      {p.onEdit && <button type="button" className="btn-ghost" onClick={() => p.onEdit?.(g.qid)}>Answer this</button>}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="note">This list is incomplete until the open items are answered.</p>
            </>
          ) : (
            <h3 className="sub">{reviewRequired ? "Practice with sample data" : "Use it today"}</h3>
          )}
          {manualSection}
        </>
      )}

      {selfBuild && result.tier === 2 && (
        <>
          <div className="result-actions">
            {canBuild && <button className="btn" disabled={busy} onClick={buildForMe}>{busy ? "Saving" : "Build now"}</button>}
            <button className="btn-ghost" onClick={() => download(skillFileName(bp), skillMarkdown(bp))}>Download SKILL.md</button>
            {!canBuild && <button className="btn" disabled={busy} onClick={sendForApproval}>{busy ? "Sending" : demo ? "Save for approval (demo)" : "Send to i-Tech for approval"}</button>}
          </div>
          {!FEATURES.buildNow && <p className="small muted">{demo ? "Demo: build now isn't available. Download the file and add it yourself, or save it for approval (demo)." : "Build now isn't available yet. Download the file and add it yourself, or send it to i-Tech for approval."}</p>}
        </>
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
            <button className="btn" disabled={busy} onClick={() => send(outcome.submitKind ?? "Build")}>
              {busy ? (demo ? "Saving" : "Sending") : demo ? "Save it as a request (demo)" : "Send to the i-Tech team"}
            </button>
          </div>
        </>
      )}

      {selfBuild && (
        <p className="small">Prefer help?{" "}
          <button type="button" className="link-btn" disabled={busy} onClick={() => send("Build")}>Send it to the i-Tech team instead</button>
        </p>
      )}

      <StateTracker marks={marks} opsReady={opsReady && !provisional} selfManaged={selfBuild} onMark={confirmState} demo={demo} />
      {error && <p className="error-inline" role="alert">{error}</p>}
    </div>
  );
}
