import type { ConnectedApp } from "../../host/adapter";
import type { StudioDraft } from "../../schema/draft";
import type { BlueprintView } from "../blueprint/derive";
import { requiredOperations, type CheckedOp } from "../blueprint/operations";
import { FEATURES } from "../config/features";
import type { Question } from "../interview/bank";
import { REVIEW_CATEGORIES, decideOutcome, reviewReason, type OutcomeView } from "./outcome";
import { openGaps, type OpenGap } from "./readiness";
import type { TierResult } from "./scoring";

export interface OutcomeInput {
  draft: StudioDraft; view: BlueprintView; result: TierResult; apps?: ConnectedApp[];
  questions: Question[]; demo: boolean;
}

export interface OutcomeBundle {
  ops: CheckedOp[]; reviewRequired: boolean; sensitive: string[]; gaps: OpenGap[]; outcome: OutcomeView;
}

// The one place the requester's outcome is computed. ResultPanel and the blueprint path label both use it.
export function outcomeFor(i: OutcomeInput): OutcomeBundle {
  const ops = requiredOperations(i.draft, i.apps ?? []);
  const sensitive = i.view.sensitivity.filter((s) => REVIEW_CATEGORIES.includes(s));
  const reviewRequired = i.result.governance || sensitive.length > 0;
  const gaps = openGaps(i.draft, i.questions);
  const outcome = decideOutcome(i.result, ops, {
    reviewRequired,
    reviewReason: reviewReason(sensitive),
    sanitizedAllowed: FEATURES.sanitizedStarterWhenReviewPending,
    gaps: gaps.map((g) => g.label),
    demo: i.demo,
  });
  return { ops, reviewRequired, sensitive, gaps, outcome };
}
