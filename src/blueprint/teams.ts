import type { Answer, StudioDraft } from "../../schema/draft";

// Teams intent, read from the requester's own words. Negated text ("Never post automatically",
// "Do not send, post or change anything") is never treated as a request to do the thing.

export interface TeamsIntent { draft: boolean; handoff: boolean; publish: boolean; }

const NEG_RE = /\b(never|do\s+not|don'?t|must\s+not|should\s+not|no|not|without|nothing)\b/i;
const ACTION_RE = /\b(post|posts|posting|posted|publish\w*|send\w*|sent|share\w*|give\w*|hand\w*|pass\w*|reply|replies|email\w*|update\w*|change\w*|create\w*|delete\w*|edit\w*|make|draft\w*|move|sync\w*|submit\w*|upload\w*|approve\w*|save\w*|schedule\w*|book\w*|pay\w*|notify\w*|forward\w*|deliver\w*|write|prepare)\b/i;
const PUBLISH_VERB_RE = /\b(post|posts|posting|posted|publish\w*|send|sends|sending|sent)\b/i;
const HANDOFF_VERB_RE = /\b(give|gives|giving|given|send|sends|sending|sent|hand|hands|handing|share|shares|sharing|pass|passes|passing)\b/i;
const TARGET_RE = /\b(supervisors?|managers?|leads?)\b/i;
const TEAMS_RE = /\bteams\b/i;
// "for my supervisor to review" is a handoff too, even without a send/give verb.
const REVIEW_FOR_RE = /\bfor\b[^.;]*\b(supervisors?|managers?|leads?)\b[^.;]*\bto\s+(review|approve|check|sign\s+off)\b/i;
const DEST_RE = /\b(teams|channels?)\b/i;
const DRAFT_TEAMS_RE = /\bdraft\w*\b.*\bteams\b/i;

const rec = (a?: Answer): Record<string, string> => (a && typeof a === "object" && !Array.isArray(a) ? a : {});
const txt = (a?: Answer): string => (typeof a === "string" ? a : "");

export function splitClauses(text: string): string[] {
  return text.replace(/[\u2018\u2019]/g, "'").split(/[.;\n]+|\s+but\s+|\s+then\s+/i).map((c) => c.trim()).filter(Boolean);
}

// A clause is negated when a negator comes before its first action word.
export function isNegated(clause: string): boolean {
  const c = clause.replace(/[\u2018\u2019]/g, "'");
  const m = c.search(ACTION_RE);
  if (m < 0) return false;
  return NEG_RE.test(c.slice(0, m));
}

// Removes negated clauses, keeping only what the requester actually asks for.
export function stripNegated(text: string): string {
  return splitClauses(text).filter((c) => !isNegated(c)).join(". ");
}

export interface TeamsInput { steps?: string; changes?: string; goal?: string; destination?: string; }

export function teamsIntentFrom(input: TeamsInput): TeamsIntent {
  const text = [input.steps, input.changes, input.goal].filter((s): s is string => !!s && s.trim() !== "").join(". ");
  const destTeams = input.destination === "Teams";
  let handoff = false;
  let publish = false;
  for (const c of splitClauses(text)) {
    if (isNegated(c)) continue;
    const isHandoff = (HANDOFF_VERB_RE.test(c) || REVIEW_FOR_RE.test(c)) && TARGET_RE.test(c) && (destTeams || TEAMS_RE.test(c));
    if (isHandoff) { handoff = true; continue; }
    if (PUBLISH_VERB_RE.test(c) && DEST_RE.test(c)) publish = true;
  }
  const draft = !publish && (destTeams || DRAFT_TEAMS_RE.test(stripNegated(text)));
  return { draft, handoff, publish };
}

// Reads the draft's answers: q07 steps, q10 branch text (what it can change) and q01 (request).
export function teamsIntent(draft: StudioDraft): TeamsIntent {
  const a = draft.answers;
  return teamsIntentFrom({
    steps: txt(a.q07),
    changes: draft.branches?.q10,
    goal: txt(a.q01),
    destination: rec(a.q09).destination,
  });
}

// The same read, from a saved blueprint (used by the exported prompt, skill and manual files).
export function teamsIntentForBlueprint(bp: {
  task: string; process: { steps: string[] }; actions: { writeTargets: string[] }; output: { destination: string };
}): TeamsIntent {
  return teamsIntentFrom({
    steps: bp.process.steps.join(". "),
    changes: bp.actions.writeTargets.join(". "),
    goal: bp.task,
    destination: bp.output.destination,
  });
}

// Plain-language rules for exports, so the file never implies a post.
export function teamsRules(intent: TeamsIntent): string[] {
  if (!intent.draft && !intent.handoff) return [];
  const out = ["The result is a Teams message draft shown in the chat. It must not be posted to Teams."];
  if (intent.handoff) out.push("You pass the draft to your supervisor yourself. Build Studio can't hand it off in Teams yet.");
  if (intent.handoff) out.push("Your supervisor reviews the draft before anything is sent. Nothing goes to Teams from this tool.");
  out.push("Use masked IDs only in the draft (for example ****7731). Do not add full IDs, account numbers or personal details.");
  return out;
}
