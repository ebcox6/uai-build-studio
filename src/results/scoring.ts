import type { StudioDraft } from "../../schema/draft";
import type { Tier } from "../../schema/blueprint";
import { MAKE_CHANGES, type BlueprintView } from "../blueprint/derive";
import type { RecipeMatch } from "./recipes";

// Implements scoring/tier-rules.yaml (version 1). Keep the two in step.
export type Referral = "ERP team" | "vCIO" | "Technical team" | "Onboarding";
const REFERRALS: Referral[] = ["ERP team", "vCIO", "Technical team", "Onboarding"];

export interface TierResult {
  tier: Tier; points: number; reasons: string[]; hardStops: string[];
  referralTo?: Referral; provisional: boolean; governance: boolean;
}

export const TIER_LABELS: Record<string, string> = {
  "1": "Quick win", "2": "Self-build", "3": "Guided build", "4": "Team build", R: "Referral",
};

export const TIER_SUMMARY: Record<string, string> = {
  "1": "You can set this up yourself with a saved prompt. Follow the steps below.",
  "2": "You can build this yourself in UAi. Follow the guide below, or let Build Studio set it up for you.",
  "3": "This needs several connected pieces. Send it to the i-Tech team, and they will build it with you.",
  "4": "This needs a custom build by the i-Tech team. Send it to them, and they will follow up with you.",
  R: "This is better handled outside a UAi build. Send it to the i-Tech team, and the right specialist will follow up.",
};

export const REFERRAL_PHRASE: Record<Referral, string> = {
  "ERP team": "i-Tech's ERP team", vCIO: "your i-Tech vCIO", "Technical team": "i-Tech's technical team", Onboarding: "i-Tech onboarding",
};

const SENSITIVE = ["Financial", "HR or personnel", "Health", "Student"];
const OFFICE_FILE_RE = /\b(word|powerpoint|pdf|docx|pptx|xlsx|slides?|deck|document|spreadsheet)\b/i;
type Level = 1 | 2 | 3 | 4;

const band = (p: number): Level => (p <= 1 ? 1 : p <= 3 ? 2 : p <= 5 ? 3 : 4);

export function scoreTier(d: StudioDraft, view: BlueprintView, match: RecipeMatch | null): TierResult {
  const a = d.answers;
  const recipe = match?.recipe;
  const provisional = !!recipe?.provisional;
  const governance = view.sensitivity.includes("Student") || view.sensitivity.includes("HR or personnel");

  if (recipe && (recipe.referral_to || recipe.type === "Built-in feature" || recipe.type === "Process fix")) {
    const named = REFERRALS.find((r) => r === recipe.referral_to);
    const referralTo: Referral = named ?? (recipe.type === "Process fix" ? "vCIO" : "ERP team");
    const why = recipe.type === "Built-in feature"
      ? "This looks like a feature in a system you already own, so it is set up there rather than built in UAi."
      : recipe.type === "Process fix"
        ? "This looks like a change to how the task runs, which needs no new tool."
        : "A specialist team handles this kind of request.";
    return { tier: "R", points: 0, reasons: [why], hardStops: [], referralTo, provisional, governance };
  }

  const trigger = typeof a.q04 === "string" ? a.q04 : "";
  const action = typeof a.q10 === "string" ? a.q10 : "";
  const review = typeof a.q11 === "string" ? a.q11 : "";
  const format = a.q09 && typeof a.q09 === "object" && !Array.isArray(a.q09) ? a.q09.format ?? "" : "";
  const systems = view.sources.filter((s) => s.status !== "not_needed");

  let points = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => { if (n > 0) { points += n; reasons.push(why); } };

  add(Math.max(0, systems.length - 1), `Uses information from ${systems.length} systems`);
  add(view.sources.filter((s) => s.status === "available_not_enabled").length, "A connection needs to be turned on");
  add(3 * view.sources.filter((s) => ["unknown", "custom_required", "exists_externally", "workaround"].includes(s.status)).length,
    "A connection needs to be confirmed or built");
  add(view.components.length >= 2 ? 1 : 0, "Combines several UAi pieces");
  add(trigger === "On a schedule" ? 1 : 0, "Runs on a schedule");
  add(trigger === "When something new arrives or changes" ? 2 : 0, "Watches for new or changed items");
  add(action === "Prepare drafts for me" ? 1 : 0, "Prepares drafts");
  add(action === MAKE_CHANGES ? 3 : 0, "Makes changes in other systems");
  add(view.sensitivity.some((s) => SENSITIVE.includes(s)) ? 1 : 0, "Involves sensitive information");

  let level: Level = band(points);
  const hardStops: string[] = [];
  const raise = (min: Level, why: string) => { hardStops.push(why); if (level < min) level = min; };

  if (action === MAKE_CHANGES && review !== "Drafts, person approves") raise(4, "Changes other systems without a person approving each one first");
  if (view.sources.some((s) => s.status === "custom_required")) raise(4, "Needs a connection that has to be custom built");
  if (review === "Runs on its own" && action !== "Read only" && action !== "") raise(3, "Runs on its own and does more than read");
  if (governance && systems.length > 1) raise(3, "Moves student or HR information between systems");
  if (JSON.stringify(a).length > 8000) raise(3, "The instructions are long enough to need a structured build");
  if (trigger !== "When I ask for it" && trigger !== "" && OFFICE_FILE_RE.test(format)) raise(3, "A scheduled run that builds a Word, PowerPoint or PDF file");
  const exp = recipe ? recipe.expected_tier : undefined;
  if (typeof exp === "number" && exp > level) raise(exp as Level, "Matches a common pattern that usually needs this level of help");

  return { tier: level, points, reasons, hardStops, provisional, governance };
}
