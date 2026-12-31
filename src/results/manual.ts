import type { Blueprint } from "../../schema/blueprint";
import { isNegated, teamsIntentForBlueprint, teamsRules } from "../blueprint/teams";
import { goalLine, scheduleLine } from "./skill";

// The manual version (F1): a separate, safe plan that works only on what the person pastes or attaches.
// Live reads become supplied copies, writes become proposed changes, and messages become drafts.

const LEAD = String.raw`(?:^|\b(?:and|then|also)\s+|[,;]\s*)`;
const MESSAGE_RE = new RegExp(`${LEAD}(?:send|post|publish|reply|respond|notify|alert|forward|share|email|deliver)\\b`, "i");
const CHANGE_RE = new RegExp(`${LEAD}(?:update|change|create|delete|remove|move|sync|submit|upload|schedule|book|approve|pay|save)\\b`, "i");
const DRAFT_START_RE = /^(draft|write|prepare|propose|suggest)\b/i;
const ACCOUNT_POST_RE = /\bpost(s|ed|ing)?\b/i;
const ACCOUNT_RE = /\b(ledger|journal|monthly close|invoices?|erp|acumatica|sales orders?|purchase orders?|general ledger)\b/i;
const ACCOUNT_SCOPE_RE = /restrict access to my account/i;

export type ManualKind = "keep" | "message" | "change";

export function manualStep(step: string): { text: string; kind: ManualKind } {
  const raw = step.trim();
  // Negated steps ("Never post automatically", "Do not send, post or change anything") stay exactly as written.
  if (isNegated(raw)) return { text: raw, kind: "keep" };
  const s = raw.replace(/[.\s]+$/, "");
  if (DRAFT_START_RE.test(s)) return { text: s, kind: "keep" };
  const lower = s.charAt(0).toLowerCase() + s.slice(1);
  // "Post the ..." about ledgers, journals, invoices or ERP records is an accounting change, not a message.
  if (ACCOUNT_POST_RE.test(s) && ACCOUNT_RE.test(s)) return { text: `List this as a proposed change, but do not make it: ${lower}`, kind: "change" };
  if (MESSAGE_RE.test(s)) return { text: `Write the message for this step, but do not send or post it: ${lower}`, kind: "message" };
  if (CHANGE_RE.test(s)) return { text: `List this as a proposed change, but do not make it: ${lower}`, kind: "change" };
  return { text: s, kind: "keep" };
}

function inputLine(system: string, scope?: string): string {
  const clean = scope && !ACCOUNT_SCOPE_RE.test(scope) ? ` (${scope})` : "";
  if (/files? i upload/i.test(system)) return `- The files I attach${clean}`;
  if (/the web/i.test(system)) return `- Text I paste from web pages${clean}`;
  return `- A copy or export from ${system}${clean} that I paste or attach`;
}

// The manual version's own acceptance criteria. The requester's example is added verbatim in manualPromptText.
export function manualAcceptance(_bp: Blueprint): string[] {
  return [
    "- It covers every item in what I provided, and nothing else.",
    "- Nothing was sent, posted or changed. Any changes or messages are drafts for me to review.",
    "- Missing or unclear details are listed at the end.",
  ];
}

export interface ManualOptions { sanitized?: boolean; gaps?: string[]; }

export function manualPromptText(bp: Blueprint, opts: ManualOptions = {}): string {
  const parts: string[] = [];
  const gaps = (opts.gaps ?? []).map((g) => g.trim().replace(/[.\s]+$/, "")).filter(Boolean);
  if (gaps.length) {
    parts.push(
      `PROVISIONAL DRAFT. Not yet decided: ${gaps.join("; ")}.`,
      "Ask me about these before doing the work. Do not assume an answer to any of them. Nothing in this text authorizes posting, sending or changing anything.",
      "");
  }
  if (opts.sanitized) {
    parts.push("SAMPLE-DATA VERSION. Use only made-up or de-identified information. Do not paste real records until i-Tech confirms the review is approved.", "");
  }
  parts.push(goalLine(bp.task), "");
  const sched = scheduleLine(bp);
  if (sched) parts.push(`Intended schedule (this file does not set it up): ${sched}.`, "");
  parts.push("Use only the information I paste or attach in this chat:");
  if (opts.sanitized) parts.push("- Made-up or de-identified examples that I paste or attach");
  else parts.push(...(bp.inputs.length ? bp.inputs.map((i) => inputLine(i.system, i.scope)) : ["- What I paste or attach"]));

  const steps = bp.process.steps.map(manualStep);
  if (steps.length) parts.push("", "Do this:", ...steps.map((s, i) => `${i + 1}. ${s.text}`));
  if (bp.process.rules.length) parts.push("", "What matters most:", ...bp.process.rules.map((r) => `- ${r.then}`));

  const intent = teamsIntentForBlueprint(bp);
  const o = bp.output;
  if (intent.draft) parts.push("", "Give me: a Teams message draft, shown here in the chat.");
  else parts.push("", `Give me: ${o.format || "a clear result"}${o.audience ? `, written for ${o.audience}` : ""}${o.length ? `, ${o.length}` : ""}, shown here in the chat.`);
  if (steps.some((s) => s.kind === "change")) parts.push("Put every change you would make in a table titled Proposed changes, with the columns System, Record, Change and Reason. Do not make the changes.");
  if (steps.some((s) => s.kind === "message")) parts.push("Put every message you would send or post under Draft messages, so I can review and send them myself.");

  parts.push("", "Rules:",
    "- Do not send, post, publish, update, create or delete anything in any system. Everything you give me is a draft or a proposed change for me to review.",
    "- Do not search, open or connect to any other system or website. Work only from what I provide here.",
    "- If anything is missing or unclear, list it at the end instead of guessing.");
  parts.push(...teamsRules(intent).map((r) => `- ${r}`));
  if (bp.actions.level === "read") parts.push("- Read only. Do not change anything in any system.");
  if (opts.sanitized) parts.push("- If the information looks like real personal records, stop and remind me to use made-up or de-identified data.");

  parts.push("", "A good result:", ...manualAcceptance(bp));
  const ex = bp.acceptanceTest.example;
  if (ex && ex.trim()) {
    parts.push("", "My criteria, as written. Anything about sending, posting or updating is a later step I do myself after review; do not do it:", ex);
  }
  return parts.join("\n");
}

export const manualFileName = (bp: Blueprint, sanitized = false, provisional = false) =>
  `${(bp.task.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "build-studio")}-${sanitized ? "sample-data" : "manual"}-version${provisional ? "-provisional-draft" : ""}.md`;
