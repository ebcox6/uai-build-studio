import type { UaiUser } from "../../host/adapter";
import type { Blueprint, Confidence, HumanInTheLoop } from "../../schema/blueprint";
import type { Answer, StudioDraft } from "../../schema/draft";
import type { InternalFields } from "../../schema/queue-item";
import { MAKE_CHANGES, type BlueprintView } from "../blueprint/derive";
import { COMPONENT_LABELS } from "../blueprint/labels";
import { TECHNICAL } from "../interview/bank";
import { parseSchedule } from "../interview/schedule";
import { displayAnswer } from "../interview/engine";
import { estimate } from "./estimates";
import type { RecipeMatch } from "./recipes";
import type { TierResult } from "./scoring";

const HITL: HumanInTheLoop[] = ["Drafts, person approves", "Flags, person decides", "Runs on its own"];
const SENS_MAP: Record<string, string> = {
  "Client information": "client", Financial: "financial", "HR or personnel": "hr", Health: "health", Student: "student",
};

const str = (a?: Answer) => (a === undefined ? "" : displayAnswer(a).trim());
const rec = (a?: Answer): Record<string, string> => (a && typeof a === "object" && !Array.isArray(a) ? a : {});
const withMore = (main: string, more?: string) => (more ? `${main}\n\nMore detail: ${more}` : main);

export function splitSteps(text: string): string[] {
  // Do not split after abbreviations such as "a.m.", "p.m.", "e.g." or "i.e."
  return text.split(/\n+|(?<!\b(?:[aApP]\.[mM]|[eEiI]\.[gG]|[eEiI]\.[eE])\.)(?<=\.)\s+|;\s*/).map((s) => s.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim()).filter((s) => s.length > 2);
}

function scheduleFrom(raw?: string) {
  const p = parseSchedule(raw ?? "");
  return { days: p.days ? [p.days] : raw ? [raw] : [], time: p.time ?? "", timezone: p.timezone ?? "" };
}

export function toBlueprint(d: StudioDraft, view: BlueprintView, user: UaiUser, result: TierResult, match: RecipeMatch | null): Blueprint {
  const a = d.answers;
  const trigger = typeof a.q04 === "string" ? a.q04 : "";
  const action = typeof a.q10 === "string" ? a.q10 : "";
  const hitl = HITL.find((h) => h === a.q11) ?? "Drafts, person approves";
  const out = rec(a.q09);
  const shape = str(a.q08) || undefined;
  const recipe = match?.recipe;

  const confidence: Record<string, Confidence> = {};
  view.flow.forEach((b) => { confidence[b.id] = b.status; });

  const categories = view.sensitivity.map((s) => SENS_MAP[s]).filter((c): c is string => !!c);
  const governanceFlags: string[] = [];
  if (categories.includes("student")) governanceFlags.push("student_data");
  if (result.governance) governanceFlags.push("governance_review");

  const bp = {
    schemaVersion: "1.0",
    id: `bp-${Date.parse(d.startedAt).toString(36)}`,
    createdAt: d.startedAt,
    updatedAt: new Date().toISOString(),
    requester: { userId: user.userId, name: user.name, email: user.email, orgId: user.orgId, orgName: user.orgName, orgType: user.orgType },
    function: str(a.q00) || "Admin and knowledge",
    task: str(a.q01),
    today: withMore(str(a.q03), d.followUps.q03),
    whatChanges: withMore(str(a.q02), d.followUps.q02),
    humanInTheLoop: hitl,
    type: recipe?.type ?? "AI",
    needsInPlaceFirst: recipe?.needs_in_place_first ?? [],
    industries: recipe?.industries ?? [],
    trigger: trigger === "On a schedule"
      ? { kind: "schedule", schedule: scheduleFrom(d.branches.q04) }
      : trigger === "When something new arrives or changes"
        ? { kind: "on_change", changeSource: d.branches.q04 }
        : { kind: "on_demand" },
    inputs: view.sources.map((s) => ({
      system: s.name,
      scope: d.followUps.q06 ? [s.scope, `More detail: ${d.followUps.q06.trim()}`].filter(Boolean).join("; ") : s.scope ?? "",
      shape,
      connector: s.status === "not_needed" ? "connected" : s.status,
      source: s.status === "not_needed" ? "No connector needed" : s.note,
    })),
    process: { steps: splitSteps(str(a.q07)), rules: d.followUps.q07 ? [{ when: "Deciding what matters most", then: d.followUps.q07.trim() }] : [] },
    output: { format: out.format ?? "", destination: out.destination ?? "", audience: out.audience ?? "", length: out.length },
    actions: {
      level: action === MAKE_CHANGES ? "write" : action === "Prepare drafts for me" ? "draft" : "read",
      writeTargets: d.branches.q10 ? [d.branches.q10] : [],
    },
    review: {
      reviewerRole: d.followUps.q11 ?? "",
      before: hitl === "Drafts, person approves" ? "anything_leaves" : hitl === "Flags, person decides" ? "external_only" : "none",
    },
    sensitivity: { categories: categories.length ? categories : ["none"], governanceFlags },
    acceptanceTest: { example: str(a.q14), expected: "The result matches this example." },
    components: view.components.map((c) => ({ kind: c.kind, name: COMPONENT_LABELS[c.kind], purpose: c.reason })),
    routing: { tier: result.tier, reasons: result.reasons, hardStops: result.hardStops, referralTo: result.referralTo, provisional: result.provisional },
    recipeMatch: match ? { recipeId: match.recipe.id, fit: match.fit } : undefined,
    confidence,
    openQuestions: view.openQuestions,
    neededBy: str(a.q15) || undefined,
  };
  return bp as unknown as Blueprint;
}

// i-Tech only. Never shown to the requester.
export function toInternal(d: StudioDraft, result: TierResult): InternalFields {
  const v = rec(d.answers.q13);
  const n = (k: string) => estimate(v[k]);
  const perWeek = n("perWeek"), minutesEach = n("minutesEach"), people = n("people");
  const hoursPerYear = Math.round(((perWeek * minutesEach * people * 52) / 60) * 10) / 10;
  const effort = result.tier === 4 ? "Program" : result.tier === 3 || result.tier === "R" ? "Project" : "Quick win";
  const tech = TECHNICAL.filter((t) => (d.technical?.[t.id] ?? "").trim() !== "").map((t) => `${t.prompt} ${(d.technical?.[t.id] ?? "").trim()}`);
  const notes = [`Scored ${result.points} points. Path: Tier ${result.tier}.`];
  if (result.hardStops.length) notes.push(`Minimums applied: ${result.hardStops.join("; ")}`);
  if (tech.length) notes.push(`Technical details from the requester:\n${tech.join("\n")}`);
  return { effort, roi: { perWeek, minutesEach, people, hoursPerYear, basis: "requester's estimate" }, notes } as InternalFields;
}
