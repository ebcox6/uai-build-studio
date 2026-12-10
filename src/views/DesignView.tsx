import { useEffect, useMemo, useState } from "react";
import type { ConnectedApp, HostAdapter, UaiUser } from "../../host/adapter";
import type { Answer, StudioDraft } from "../../schema/draft";
import BlueprintPanel from "../blueprint/BlueprintPanel";
import { deriveBlueprint } from "../blueprint/derive";
import { formatDate } from "../host";
import { QUESTION_LABELS, examplesFor, loadQuestions } from "../interview/bank";
import Checkpoint from "../interview/Checkpoint";
import { back, displayAnswer, goTo, newDraft, nextIdeaDraft, progress, remaining, sectionStep, sourcesFrom, submit } from "../interview/engine";
import QuestionCard from "../interview/QuestionCard";
import ResultPanel from "../results/ResultPanel";
import { matchRecipe } from "../results/recipes";
import { scoreTier } from "../results/scoring";
import { decideOutcome } from "../results/outcome";
import { requiredOperations } from "../blueprint/operations";

type Phase = "loading" | "intro" | "resume" | "interview" | "done";
type SaveState = "idle" | "saving" | "saved" | "error";

interface Props { user: UaiUser | null; host: HostAdapter; onOpenRequests: () => void; }

export default function DesignView({ user, host, onOpenRequests }: Props) {
  const org = user?.orgType ?? "business";
  const questions = useMemo(() => loadQuestions(org), [org]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [draft, setDraft] = useState<StudioDraft | null>(null);
  const [apps, setApps] = useState<ConnectedApp[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    host.loadDraft()
      .then((d) => {
        if (d && d.version === 1 && d.orgType === org) { setDraft(d); setPhase(d.finished ? "done" : "resume"); }
        else setPhase("intro");
      })
      .catch(() => setPhase("intro"));
  }, [host, org]);

  useEffect(() => { host.listConnectedApps().then(setApps).catch(() => setApps([])); }, [host]);

  useEffect(() => {
    if (!draft) return;
    setSaveState("saving");
    const t = setTimeout(() => {
      host.saveDraft(draft).then(() => setSaveState("saved")).catch(() => setSaveState("error"));
    }, 800);
    return () => clearTimeout(t);
  }, [draft, host]);

  const view = useMemo(() => (draft && phase !== "intro" ? deriveBlueprint(draft, questions, apps) : null), [draft, questions, apps, phase]);
  const fn = typeof draft?.answers.q00 === "string" ? draft.answers.q00 : undefined;
  const task = typeof draft?.answers.q01 === "string" ? draft.answers.q01 : undefined;
  const match = useMemo(() => matchRecipe(task, fn), [task, fn]);
  const result = useMemo(() => (draft && view && phase === "done" ? scoreTier(draft, view, match) : null), [draft, view, match, phase]);

  const start = () => { setDraft(newDraft(org, questions)); setPhase("interview"); };
  async function reset() {
    setConfirmReset(false); setDraft(null); setSaveState("idle");
    await host.clearDraft().catch(() => undefined);
    setPhase("intro");
  }
  function handle(value: Answer | null, mode?: "unsure" | "assumed") {
    if (!draft) return;
    const next = submit(draft, value, questions, mode);
    setDraft(next);
    setPhase(next.finished ? "done" : "interview");
  }
  function edit(qid: string) {
    if (!draft || draft.submitted) return;
    setDraft(goTo(draft, qid)); setPhase("interview");
  }
  function goBack() { if (!draft) return; setDraft(back(draft)); setPhase("interview"); }
  const update = (patch: Partial<StudioDraft>) =>
    setDraft((cur) => (cur ? { ...cur, ...patch, updatedAt: new Date().toISOString() } : cur));

  const step = draft?.current ?? null;
  const current = step ? questions.find((q) => q.id === step.qid) : undefined;
  const pct = draft ? progress(draft, questions) : 0;
  const submitted = !!draft?.submitted;

  async function helpFor(): Promise<string | null> {
    if (!draft || !current || !step) return null;
    const context = questions.filter((q) => draft.answers[q.id] !== undefined)
      .map((q) => `${QUESTION_LABELS[q.id] ?? q.id}: ${displayAnswer(draft.answers[q.id])}`).join("\n");
    const ask = step.kind === "followup" ? current.followUp ?? current.prompt : current.prompt;
    const r = await host.complete({
      system: "You help a non-technical person answer one question about work they want an AI assistant to help with. Using their earlier answers, write a short suggested answer in their voice: first person, plain language, under 60 words. If the question asks for steps, give 3 to 5 numbered steps. Return only the answer text.",
      messages: [{ role: "user", content: `Earlier answers:\n${context || "None yet"}\n\nQuestion: ${ask}` }],
      tier: "fast",
      maxTokens: 300,
    }).catch(() => null);
    if (r && r.ok) { const t = r.text.trim(); if (t && !t.startsWith("{")) return t; }
    return current.examples[0] ?? null;
  }

  function startNext() {
    if (!draft?.later?.length) return;
    setConfirmReset(false);
    setDraft(nextIdeaDraft(draft, questions));
    setPhase("interview");
  }

  const resetControl = confirmReset ? (
    <div className="confirm" role="alert">
      <span>{submitted ? "Start a new design? Your sent request stays under My requests." : "Clear your answers and start over?"}</span>
      <button className="btn" onClick={reset}>{submitted ? "Yes, start new" : "Yes, start over"}</button>
      <button className="btn-ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
    </div>
  ) : (
    <>
      {submitted && !!draft?.later?.length && <button className="btn" onClick={startNext}>Design the next one: {draft.later[0]}</button>}
      <button className="btn-ghost" onClick={() => setConfirmReset(true)}>{submitted ? "Start a new design" : "Start over"}</button>
    </>
  );

  return (
    <div className="split">
      <section className="card">
        <div className="card-title"><span className="step-num">01</span><h2>Design your agent, task or automation</h2></div>

        {phase === "loading" && <p className="muted">Loading</p>}

        {phase === "intro" && (
          <>
            <p>Answer a few plain-language questions about the work you want help with. Your blueprint builds on the right as you go.</p>
            <ol className="how">
              <li><strong>Tell us the outcome.</strong> What changes for you when this works.</li>
              <li><strong>Walk through the work.</strong> Where the information lives, what should happen, and who reviews it.</li>
              <li><strong>Get your result.</strong> A step-by-step guide, a ready-made build, or a request sent to the i-Tech team.</li>
            </ol>
            <p className="muted small">Your answers save as you go, so you can stop and come back.</p>
            <button className="btn" onClick={start}>Start designing</button>
          </>
        )}

        {phase === "resume" && draft && (
          <>
            <p>You have a design in progress from {formatDate(draft.updatedAt)}{task ? `: "${task}"` : "."}</p>
            <div className="actions"><button className="btn" onClick={() => setPhase("interview")}>Resume</button>{resetControl}</div>
          </>
        )}

        {phase === "interview" && draft && step && current && (
          <>
            <div className="progress-label">
              <span>{sectionStep(draft)} · {remaining(draft, questions)}</span>
              <span className="save-state" aria-live="polite">
                {saveState === "saving" && "Saving"}{saveState === "saved" && "Saved"}
                {saveState === "error" && "Could not save. Your answers stay on this page."}
              </span>
            </div>
            <div className="progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
            {step.kind === "checkpoint" && view ? (
              <Checkpoint key={`cp-${step.qid}`} qid={step.qid} draft={draft} questions={questions} view={view}
                canBack={draft.history.length > 0} onConfirm={() => handle(null)} onEdit={edit} onBack={goBack} />
            ) : (
              <QuestionCard
                key={`${step.qid}-${step.kind}`}
                question={current}
                step={step}
                stored={step.kind === "main" ? draft.answers[current.id] : step.kind === "branch" ? draft.branches[current.id] : draft.followUps[current.id]}
                mainAnswer={draft.answers[current.id]}
                examples={examplesFor(current, org, fn)}
                sources={sourcesFrom(draft)}
                canBack={draft.history.length > 0}
                onSubmit={handle}
                onSkip={() => handle(null)}
                onUnsure={() => handle(null, "unsure")}
                onAssume={(v) => handle(v, "assumed")}
                onHelp={helpFor}
                onBack={goBack}
              />
            )}
          </>
        )}

        {phase === "done" && draft && view && result && (
          <>
            {user ? (
              <ResultPanel draft={draft} view={view} user={user} host={host} match={match} result={result} apps={apps} onUpdate={update} onOpenRequests={onOpenRequests} />
            ) : (
              <p className="error-inline">We could not load your UAi profile, so this result cannot be sent. Refresh the page and try again.</p>
            )}
            <details className="all-answers">
              <summary>See all your answers</summary>
              <ul className="answers">
                {questions.filter((q) => draft.answers[q.id] !== undefined).map((q) => (
                  <li key={q.id}>
                    <div className="a-label">{QUESTION_LABELS[q.id] ?? q.id}</div>
                    <div>{displayAnswer(draft.answers[q.id])}</div>
                  </li>
                ))}
              </ul>
            </details>
            <div className="actions">
              {!submitted && <button className="btn-ghost" onClick={goBack}>Back to the last question</button>}
              {resetControl}
            </div>
          </>
        )}
      </section>

      <section className="card">
        <div className="card-title"><span className="step-num">02</span><h2>Live blueprint</h2></div>
        <BlueprintPanel
          view={view}
          editable={!submitted && (phase === "interview" || phase === "done")}
          onEdit={edit}
          path={result && draft ? { label: decideOutcome(result, requiredOperations(draft, apps)).title, provisional: result.provisional } : null}
        />
      </section>
    </div>
  );
}
