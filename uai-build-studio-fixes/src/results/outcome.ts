import type { CheckedOp } from "../blueprint/operations";
import { REFERRAL_PHRASE, type TierResult } from "./scoring";

// Three outcomes the requester sees. The five internal tiers stay on the queue item.
export type Outcome = "use_now" | "start_now" | "itech_builds" | "provisional";

export interface OutcomeView {
  outcome: Outcome;
  title: string;
  canUseNow: string;
  needsHelp: string;
  nextOwner: string;
  submitKind: "Build" | "Referral" | null;
  reviewRequired: boolean;
  blockers: string[];
}

export interface OutcomeContext {
  reviewRequired?: boolean; reviewReason?: string; sanitizedAllowed?: boolean;
  gaps?: string[]; demo?: boolean;
}

export const REVIEW_CATEGORIES = ["HR or personnel", "Student", "Health"];
export const PLATFORM_REVIEW_BLOCKER =
  "Platform blocker: UAi has not yet confirmed that it enforces this review before real data is used. Until it does, i-Tech holds the review by hand.";

export const DEMO_REVIEW_BLOCKER = "This demo does not start a review.";
export const DEMO_OWNER = "You. This demo can't send anything to i-Tech; saving keeps the request in this browser only.";

export function reviewReason(categories: string[]): string {
  const words = categories.map((c) => (c === "HR or personnel" ? c : c.toLowerCase()));
  const list = words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0] ?? "";
  return list
    ? `This involves ${list} information, which needs an i-Tech governance review before real records are used.`
    : "This needs an i-Tech governance review before real records are used.";
}

const names = (ops: CheckedOp[]) => ops.map((o) => o.label.toLowerCase()).join("; ");
type Core = Omit<OutcomeView, "reviewRequired" | "blockers">;

function baseOutcome(result: TierResult, ops: CheckedOp[]): Core {
  const blockers = ops.filter((o) => o.readiness !== "ready");
  const hard = ops.filter((o) => o.readiness === "custom" || (o.readiness === "unsupported" && !o.workaround));
  const connectOnly = blockers.length > 0 && blockers.every((o) => o.readiness === "connect");

  if (result.tier === "R") {
    const who = result.referralTo ? REFERRAL_PHRASE[result.referralTo] : "the right i-Tech specialist";
    return {
      outcome: "itech_builds",
      title: "i-Tech builds it",
      canUseNow: "Only the manual version below. This is better set up outside a UAi build.",
      needsHelp: result.reasons[0] ?? "A specialist needs to set this up.",
      nextOwner: `${who.charAt(0).toUpperCase()}${who.slice(1)}, after you send the request.`,
      submitKind: "Referral",
    };
  }
  if (result.tier === 4 || hard.length) {
    return {
      outcome: "itech_builds",
      title: "i-Tech builds it",
      canUseNow: "Only the manual version below, which works on what you paste or upload.",
      needsHelp: hard.length ? `These need a custom build or have no UAi option yet: ${names(hard)}.` : "A custom build by the i-Tech team.",
      nextOwner: "The i-Tech team, after you send the request.",
      submitKind: "Build",
    };
  }
  if (result.tier === 3 || blockers.length) {
    return {
      outcome: "start_now",
      title: "Start now, i-Tech finishes",
      canUseNow: "Yes. The manual version below works today.",
      needsHelp: blockers.length ? `Before it can run fully: ${names(blockers)}.` : "Several connected pieces need to be set up together.",
      nextOwner: connectOnly && result.tier !== 3
        ? "You: connect the apps listed below. If you don't see the option, send it to i-Tech."
        : "The i-Tech team, after you send the request. Your prepared parts go with it.",
      submitKind: "Build",
    };
  }
  return {
    outcome: "use_now",
    title: "Use it now",
    canUseNow: "Yes. Follow the steps below to set it up.",
    needsHelp: "Nothing. Every operation it needs is available.",
    nextOwner: "You: set it up, then test it against your example.",
    submitKind: null,
  };
}

// F2: a pending governance review is a blocker. It can never show as "Use it now" or "Nothing".
// Open items make the result a provisional draft, which never reads as ready to set up or run.
export function decideOutcome(result: TierResult, ops: CheckedOp[], ctx: OutcomeContext = {}): OutcomeView {
  const base = baseOutcome(result, ops);
  const gaps = (ctx.gaps ?? []).filter(Boolean);
  const reason = ctx.reviewReason ?? reviewReason([]);
  let view: OutcomeView;

  if (gaps.length) {
    view = {
      outcome: "provisional",
      title: "Provisional draft",
      canUseNow: "Only as a draft to think it through. It is not ready to set up or run.",
      needsHelp: `Still unresolved: ${gaps.join("; ")}.${ctx.reviewRequired ? ` ${reason}` : ""}`,
      nextOwner: "You: answer the open items, then send the request to the i-Tech team.",
      submitKind: base.submitKind ?? "Build",
      reviewRequired: !!ctx.reviewRequired,
      blockers: ctx.reviewRequired ? [reason, ctx.demo ? DEMO_REVIEW_BLOCKER : PLATFORM_REVIEW_BLOCKER] : [],
    };
  } else if (!ctx.reviewRequired) {
    view = { ...base, reviewRequired: false, blockers: [] };
  } else {
    const wasUseNow = base.outcome === "use_now";
    view = {
      outcome: wasUseNow ? "start_now" : base.outcome,
      title: wasUseNow ? "Start now, i-Tech finishes" : base.title,
      canUseNow: ctx.sanitizedAllowed
        ? "Only for practice with made-up or de-identified data, using the sample-data version below. Not with real records yet."
        : "Not yet. Real use waits for the review.",
      needsHelp: `Review required. ${reason}${wasUseNow ? "" : ` Also: ${base.needsHelp}`}`,
      nextOwner: result.tier === "R" ? base.nextOwner : "The i-Tech team reviews it after you send the request. Real records stay out until they approve it.",
      submitKind: base.submitKind ?? "Build",
      reviewRequired: true,
      blockers: [reason, ctx.demo ? DEMO_REVIEW_BLOCKER : PLATFORM_REVIEW_BLOCKER],
    };
  }

  // In the demo nothing reaches i-Tech, so no owner may be promised i-Tech action.
  if (ctx.demo && /i-tech/i.test(view.nextOwner)) view = { ...view, nextOwner: DEMO_OWNER };
  return view;
}
