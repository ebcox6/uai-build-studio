import type { CheckedOp } from "../blueprint/operations";
import { REFERRAL_PHRASE, type TierResult } from "./scoring";

// Three outcomes the requester sees. The five internal tiers stay on the queue item.
export type Outcome = "use_now" | "start_now" | "itech_builds";

export interface OutcomeView {
  outcome: Outcome;
  title: string;
  canUseNow: string;
  needsHelp: string;
  nextOwner: string;
  submitKind: "Build" | "Referral" | null;
}

const names = (ops: CheckedOp[]) => ops.map((o) => o.label.toLowerCase()).join("; ");

export function decideOutcome(result: TierResult, ops: CheckedOp[]): OutcomeView {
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
