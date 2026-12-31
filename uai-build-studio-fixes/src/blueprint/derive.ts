import type { ConnectedApp } from "../../host/adapter";
import type { ComponentKind, Confidence } from "../../schema/blueprint";
import type { Answer, StudioDraft } from "../../schema/draft";
import { CHECKPOINTS, QUESTION_LABELS, type Question } from "../interview/bank";
import { displayAnswer, isConfirmed, sourcesFrom } from "../interview/engine";
import { resolveSource, type SourceStatus } from "./connectors";
import { detectSystems } from "./detect";
import { splitClauses, isNegated, teamsIntent } from "./teams";

export type FlowId = "trigger" | "sources" | "steps" | "output" | "review";
export interface FlowBox { id: FlowId; qid: string; label: string; hint: string; text?: string; details: string[]; status: Confidence; }
export interface SourceRow { name: string; scope?: string; status: SourceStatus; note?: string; }
export interface ComponentHit { kind: ComponentKind; reason: string; }
export interface BlueprintView {
  title?: string; area?: string; outcome?: string; flow: FlowBox[]; sources: SourceRow[];
  components: ComponentHit[]; sensitivity: string[]; governance: string[]; openQuestions: string[];
  checkpointsConfirmed: number; checkpointsTotal: number;
}

export const MAKE_CHANGES = "Make changes (send, update or create records)";
const KNOWLEDGE_RE = /\b(answers?|questions?|polic(y|ies)|handbook|guides?|guidelines?|procedures?|manuals?|how-?tos?|standard terms|checklists?|reference|brand|voice|tone|style guide|templates?)\b/i;
const IMAGE_RE = /\b(images?|graphics?|pictures?|illustrations?|concept art|visuals?)\b/i;
const AGENT_RE = /\bagent\b/i;

const DEST_PHRASE: Record<string, string> = {
  "In the chat": "in the chat", "Email draft": "as an email draft", Teams: "in Teams",
  "A document": "as a document", "A dashboard or tracker": "to a dashboard or tracker",
  "Scheduled results inbox": "to the Scheduled results inbox",
};
const ACTION_PHRASE: Record<string, string> = {
  "Read only": "Read only", "Prepare drafts for me": "Reads and prepares drafts", [MAKE_CHANGES]: "Makes changes in other systems",
};

function text(a?: Answer): string | undefined {
  if (a === undefined) return undefined;
  const s = displayAnswer(a).trim();
  return s || undefined;
}
const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const compact = (xs: Array<string | false | null | undefined>): string[] =>
  xs.filter((x): x is string => typeof x === "string" && x.trim() !== "");
const asRecord = (a?: Answer): Record<string, string> | undefined =>
  a && typeof a === "object" && !Array.isArray(a) ? a : undefined;

export function deriveBlueprint(d: StudioDraft, qs: Question[], apps: ConnectedApp[]): BlueprintView {
  const a = d.answers;
  const status = (qids: string[]): Confidence => {
    const answered = qids.filter((id) => a[id] !== undefined);
    if (!answered.length) return "missing";
    return answered.every((id) => isConfirmed(id, d, qs)) ? "confirmed" : "inferred";
  };

  const trig = typeof a.q04 === "string" ? a.q04 : undefined;
  const triggerText = !trig ? undefined
    : trig === "When I ask for it" ? "On demand, whenever you ask"
    : trig === "On a schedule" ? "On a schedule" : "When something new arrives or changes";

  const scopes = asRecord(a.q06) ?? {};
  const sources: SourceRow[] = sourcesFrom(d).map((name) => {
    const r = resolveSource(name, scopes[name], apps);
    return { name, scope: scopes[name], status: r.status, note: r.note };
  });

  for (const sys of detectSystems(d)) {
    if (!sources.some((s) => s.name.toLowerCase() === sys.name.toLowerCase())) {
      sources.push({ name: sys.name, scope: "Named in your answers", status: "unknown", note: "UAi may not reach this yet. The i-Tech team will confirm." });
    }
  }

  const steps = text(a.q07);
  const shape = text(a.q08);
  const out = asRecord(a.q09);
  const teamsDraft = teamsIntent(d).draft;
  const outputText = teamsDraft ? "Teams message draft, shown in the chat"
    : out?.format ? `${out.format}${out.destination ? `, delivered ${DEST_PHRASE[out.destination] ?? out.destination}` : ""}` : undefined;
  const action = typeof a.q10 === "string" ? a.q10 : undefined;
  const review = typeof a.q11 === "string" ? a.q11 : undefined;

  const flow: FlowBox[] = [
    { id: "trigger", qid: "q04", label: "Trigger", hint: "When it runs", text: triggerText, details: compact([d.branches.q04]), status: status(["q04"]) },
    { id: "sources", qid: "q05", label: "Sources", hint: "Where the information comes from",
      text: sources.length ? sources.map((s) => s.name).join(", ") : undefined, details: [], status: status(["q05", "q06"]) },
    { id: "steps", qid: "q07", label: "Steps", hint: "What happens to it", text: steps ? clip(steps) : undefined,
      details: compact([d.followUps.q07 && `Priority rule: ${clip(d.followUps.q07)}`, shape && `Information includes: ${clip(shape, 120)}`]),
      status: status(["q07", "q08"]) },
    { id: "output", qid: "q09", label: "Output", hint: "What comes out and where it goes", text: outputText,
      details: compact([out?.audience && `For ${out.audience}`, out?.length && `Length: ${out.length}`]), status: status(["q09"]) },
    { id: "review", qid: "q11", label: "Review", hint: "Who checks it", text: review,
      details: compact([action && (ACTION_PHRASE[action] ?? action), d.branches.q10 && `Changes: ${clip(d.branches.q10, 120)}`,
        d.followUps.q11 && `Reviewer: ${clip(d.followUps.q11, 120)}`]),
      status: status(["q10", "q11"]) },
  ];

  const hits: ComponentHit[] = [];
  const add = (kind: ComponentKind, reason: string) => { if (!hits.some((h) => h.kind === kind)) hits.push({ kind, reason }); };
  const said = compact([text(a.q01), text(a.q02), steps, text(a.q08), d.followUps.q07]).join(" ");
  const systems = sources.filter((s) => s.status !== "not_needed");

  if (systems.length) add("connector", `Reads from ${systems.map((s) => s.name).join(", ")}`);
  if (trig === "On a schedule") add("scheduled_task", "Runs on a schedule without you starting it");
  if (trig === "When something new arrives or changes") add("scheduled_task", "Checks for new or changed items");
  if (KNOWLEDGE_RE.test(said)) {
    add("vault", "Answers from your own documents");
    add("project", "Keeps the documents and instructions together in one place");
  }
  if (AGENT_RE.test(said)) add("project", "An agent works best as its own project");
  if (out?.destination === "A dashboard or tracker") add("saved_tool", "Shows results in a dashboard or tracker");
  if (IMAGE_RE.test(said)) add("image_studio", "Creates images");
  if (steps) {
    if (hits.length > 0 || trig !== "When I ask for it") add("skill", "Keeps the instructions and format the same every time");
    else add("prompt", "A saved prompt is enough for a request you run yourself");
  }

  const sensitivity = Array.isArray(a.q12) ? a.q12.filter((s) => s !== "None of these") : [];
  const governance = compact([
    sensitivity.includes("Student") && "Student information: i-Tech adds a governance review.",
    sensitivity.includes("HR or personnel") && "HR information: i-Tech adds a governance review.",
    sensitivity.includes("Health") && "Health information: confirm who may see the results.",
  ]);

  const open: string[] = [];
  for (const key of d.skipped) {
    const [qid, kind] = key.split(":");
    const q = qs.find((x) => x.id === qid);
    const label = QUESTION_LABELS[qid] ?? qid;
    if (kind === "main" && q && !q.required) continue;
    if ((d.unknowns ?? []).includes(key)) { open.push(`You weren't sure: ${label}. The i-Tech team will help decide.`); continue; }
    open.push(kind === "followup" ? `More detail would help: ${label}`
      : kind === "branch" ? `One detail is missing: ${label}` : `Not answered yet: ${label}`);
  }
  for (const s of sources) {
    if (s.status === "unknown") open.push(`Confirm that ${s.name} can be used in UAi`);
    if (s.status === "available_not_enabled") open.push(`${s.name} is available in UAi but not connected for you yet`);
  }
  if (action === MAKE_CHANGES && review === "Runs on its own") {
    open.push("Changes would happen with no one reviewing them first. The i-Tech team will review this design.");
  }
  const mailAsked = splitClauses(d.branches.q10 ?? "").some((c) => !isNegated(c) && /\b(send|email|reply)/i.test(c) && !/\b(teams|channels?)\b/i.test(c));
  if (action === MAKE_CHANGES && mailAsked) {
    open.push("UAi saves email drafts but does not send mail. Sending automatically needs a custom build.");
  }

  if (trig && trig !== "When I ask for it" && sources.some((s) => s.name === "Files I upload")) {
    open.push("It runs on its own, but uses files you upload by hand. A scheduled run can't get those files. Keep them in OneDrive or SharePoint, or run it on request.");
  }
  for (const k of d.assumed ?? []) open.push(`Recommended for you, please confirm: ${QUESTION_LABELS[k.split(":")[0]] ?? k}`);
  for (const idea of d.later ?? []) open.push(`Saved for a separate design: ${idea}`);

  return {
    title: text(a.q01), area: text(a.q00), outcome: text(a.q02), flow, sources, components: hits,
    sensitivity, governance, openQuestions: open,
    checkpointsConfirmed: (d.confirmed ?? []).filter((c) => CHECKPOINTS.includes(c)).length,
    checkpointsTotal: CHECKPOINTS.length,
  };
}
