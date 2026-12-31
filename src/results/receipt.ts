import type { StudioDraft } from "../../schema/draft";

type Submitted = NonNullable<StudioDraft["submitted"]>;
export interface Receipt { meta: string; title: string; body: string[] }

// F6: the receipt says only what actually happened in this environment.
export function receiptCopy(s: Submitted, demo: boolean): Receipt {
  if (s.kind === "Built") {
    return demo
      ? { meta: "Demo only", title: "Simulated in this browser", body: ["Nothing was added to a real UAi workspace."] }
      : { meta: "Configured", title: "Skill configured", body: ["It is not active yet. Next: connect what it needs, test it against your example, then put it to use."] };
  }
  if (demo) {
    return {
      meta: "Demo only",
      title: "Saved in this browser",
      body: [
        "Nothing was sent to i-Tech. This demo keeps requests in this browser only, so no one will see it or follow up.",
        "Nothing is built yet.",
      ],
    };
  }
  const what = s.kind === "Approval" ? "Your skill file is waiting for i-Tech approval" : "The i-Tech queue accepted your request";
  return {
    meta: "Request received",
    title: `Request ${s.id} received`,
    body: [
      `${what}. Nothing is built yet.`,
      "Build Studio can't confirm yet whether the team has been notified or work has started. Track it under My requests.",
    ],
  };
}
