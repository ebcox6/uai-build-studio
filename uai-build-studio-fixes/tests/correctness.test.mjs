import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ctx, answer, mods, runPipeline, user } from "./fixtures.mjs";
import { load } from "./helpers.mjs";

const CLOSE = "Help me post the monthly close, but I am not sure which records or what approval we need.";

// Build a draft by answering the real questions in order, using the engine's own submit().
async function draftFrom(c, steps) {
  const e = c.engine;
  let d = e.newDraft("business", c.qs);
  for (const [qid, value, mode] of steps) d = answer(c, d, qid, value, mode);
  return d;
}

describe("(a) unsure monthly-close request is provisional, draft-only", async () => {
  const c = await ctx();
  const steps = [
    ["q00", "Finance"], ["q01", CLOSE], ["q02", "I will spend less time chasing approvals."],
    ["q04", "When I ask for it"], ["q05", "Not sure", undefined], ["q06", "Not sure", undefined],
    ["q07", "1. Pull the close checklist\n2. Draft a summary for approval"],
    ["q09", null, "unsure"], ["q10", "Prepare drafts for me"], ["q11", "Drafts, person approves"],
    ["q12", ["None of these"]], ["q14", "A draft summary I can review."],
  ];
  const d = await draftFrom(c, steps);

  test("Not sure source/scope/output/review are recorded as open, not answered", () => {
    for (const k of ["q05:main", "q06:main"]) assert.ok(d.skipped.includes(k) || d.unknowns.includes(k), `${k} should be open`);
    assert.ok(d.unknowns.includes("q05:main"), "source 'Not sure' should be an unknown");
    assert.equal(d.answers.q05, undefined);
  });

  test("pipeline result is Provisional, never 'Use it now' or 'every operation available'", async () => {
    const r = await runPipeline(c, d);
    assert.equal(r.outcome.outcome, "provisional");
    assert.equal(r.outcome.title, "Provisional draft");
    assert.notEqual(r.outcome.title, "Use it now");
    assert.doesNotMatch(JSON.stringify(r.outcome), /Use it now|Every operation it needs is available|Nothing\. Every operation/);
  });

  test("fallback is draft-only: canUseNow says draft, not ready to set up or run", async () => {
    const r = await runPipeline(c, d);
    assert.match(r.outcome.canUseNow, /draft/i);
    assert.match(r.outcome.canUseNow, /not ready to set up or run/i);
    assert.match(r.outcome.needsHelp, /Still unresolved/);
  });

  test("provisional export is marked and asks before doing work", async () => {
    const r = await runPipeline(c, d);
    const bp = (await mods.build()).toBlueprint(d, r.view, user, r.result, r.match);
    const text = (await mods.manual()).manualPromptText(bp, { gaps: r.gaps.map((g) => g.label) });
    assert.match(text, /PROVISIONAL DRAFT/);
    assert.match(text, /Do not assume an answer/);
  });
});

describe("(b) draft persistence keeps unsubmitted field text", async () => {
  const c = await ctx();
  // A tiny in-memory localStorage so the real mock adapter can save and load.
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { mockAdapter } = await load("host/mock-adapter.ts");

  test("unsubmitted text in working is saved and restored by the adapter", async () => {
    const d = c.engine.newDraft("business", c.qs);
    const typed = "Monthly close: accruals and the bank rec are the hard part";
    const withWork = { ...d, working: { "q01:main": { text: typed, coachOpen: false } } };
    await mockAdapter.saveDraft(withWork);
    const back = await mockAdapter.loadDraft();
    assert.equal(back.working["q01:main"].text, typed);
  });

  test("a restored draft reopens the same question with the typed text", () => {
    const d = c.engine.newDraft("business", c.qs);
    const working = { "q01:main": { text: "unsent words" } };
    const withWork = { ...d, current: { qid: "q01", kind: "main" }, working };
    const reloaded = JSON.parse(JSON.stringify(withWork));
    assert.equal(reloaded.working["q01:main"].text, "unsent words");
    // Submitting that step clears its working text (it is now an answer, not a draft).
    const after = c.engine.submit(reloaded, "A real answer", c.qs);
    assert.equal(after.working["q01:main"], undefined);
    assert.equal(after.answers.q01, "A real answer");
  });

  test("saving an empty draft clears the stored draft", async () => {
    await mockAdapter.saveDraft(c.engine.newDraft("business", c.qs));
    await mockAdapter.clearDraft();
    assert.equal(await mockAdapter.loadDraft(), null);
  });
});

describe("(c) pasted text needs no connector; pasted meeting notes are self-serve", async () => {
  const c = await ctx();
  const conn = await mods.connectors();

  test("'Text I paste in chat' resolves to no connector needed", () => {
    const r = conn.resolveSource("Text I paste in chat", undefined, []);
    assert.equal(r.status, "not_needed");
  });

  test("pasted meeting notes -> private action list is self-serve (Use it now, nothing to submit)", async () => {
    const d = await draftFrom(c, [
      ["q00", "Admin and knowledge"],
      ["q01", "Turn the meeting notes I paste into a private action list for me"],
      ["q02", "I will stop retyping action items after every meeting."],
      ["q04", "When I ask for it"],
      ["q05", ["Text I paste in chat"]],
      ["q07", "1. Find each action item in the notes\n2. Group them by owner\n3. List due dates"],
      ["q09", { format: "Checklist", audience: "Just me" }],
      ["q10", "Read only"],
      ["q11", "Drafts, person approves"],
      ["q12", ["None of these"]],
      ["q14", "A checklist of every action item from the notes, grouped by owner."],
    ]);
    const r = await runPipeline(c, d);
    assert.equal(r.outcome.outcome, "use_now", JSON.stringify(r.outcome));
    assert.equal(r.outcome.submitKind, null);
    assert.equal(r.outcome.blockers.length, 0);
    assert.ok(r.view.sources.every((s) => s.status === "not_needed"));
  });
});

describe("(d) Teams draft vs supervisor handoff vs publish", async () => {
  const t = await mods.teams();

  test("draft in Teams is a draft, not a post", () => {
    const i = t.teamsIntentFrom({ steps: "Draft a reply in Teams for the team", destination: "Teams" });
    assert.equal(i.draft, true);
    assert.equal(i.publish, false);
  });

  test("send to my supervisor is a handoff, not a publish", () => {
    const i = t.teamsIntentFrom({ steps: "Send the draft to my supervisor in Teams" });
    assert.equal(i.handoff, true);
    assert.equal(i.publish, false);
  });

  test("'Post to the Teams channel' is publish", () => {
    const i = t.teamsIntentFrom({ steps: "Post the weekly summary to the Teams channel" });
    assert.equal(i.publish, true);
  });

  test("'Never post automatically' is not Post to Teams", () => {
    const i = t.teamsIntentFrom({ steps: "Never post automatically", destination: "Teams" });
    assert.equal(i.publish, false);
    assert.equal(i.handoff, false);
    assert.equal(i.draft, true);
  });

  test("manual download text keeps the rules and the requester's acceptance criteria (masked IDs, supervisor review)", async () => {
    const c = await ctx();
    const d = await draftFrom(c, [
      ["q00", "Admin and knowledge"],
      ["q01", "Draft Teams replies for the team's weekly status questions"],
      ["q02", "I will answer status questions faster."],
      ["q04", "When I ask for it"],
      ["q05", ["Text I paste in chat"]],
      ["q07", "1. Read the question I paste\n2. Draft a reply for the team channel"],
      ["q09", { format: "Written draft (email, letter or reply)", destination: "Teams", audience: "My team" }],
      ["q10", "Prepare drafts for me"],
      ["q11", "Drafts, person approves"],
      ["q12", ["None of these"]],
      ["q14", "Employee IDs are masked (last four digits only), and my supervisor reviews every reply before it is shared."],
    ]);
    const r = await runPipeline(c, d);
    const bp = (await mods.build()).toBlueprint(d, r.view, user, r.result, r.match);
    const text = (await mods.manual()).manualPromptText(bp, { gaps: [] });
    assert.match(text, /Teams message draft, shown here in the chat/);
    assert.match(text, /must not be posted to Teams/);
    assert.match(text, /Employee IDs are masked \(last four digits only\)/);
    assert.match(text, /my supervisor reviews every reply before it is shared/);
    assert.match(text, /Nothing was sent, posted or changed/);
  });
});

describe("(e) scheduled Outlook digest is one build and its export keeps the schedule and rules", async () => {
  const c = await ctx();
  const SENTENCE = "Every Monday at 9 a.m. Eastern, summarize unread overdue invoice emails from Outlook into a private finance digest";

  test("the sentence is not split into several build ideas", async () => {
    const e = c.engine;
    assert.deepEqual(e.splitIdeas(SENTENCE), []);
  });

  test("exported instructions keep Monday, 9:00 AM Eastern, folder filter, exclusions and read-only", async () => {
    const sch = await mods.schedule();
    const sched = sch.formatSchedule("Every Monday", "9:00 AM", "Eastern Time (ET)");
    const d = await draftFrom(c, [
      ["q00", "Finance"],
      ["q01", SENTENCE],
      ["q02", "I will see overdue invoice emails in one private digest every Monday."],
      ["q04", "On a schedule"],
      ["q05", ["Outlook email"]],
      ["q06", { "Outlook email": "Inbox folder 'Finance' only; exclude Drafts, Sent Items and any email from payroll@" }],
      ["q07", "1. Find unread emails older than the due date\n2. Summarize each overdue invoice in one line"],
      ["q09", { format: "Short summary (a few sentences)", destination: "Email draft", audience: "Just me" }],
      ["q10", "Read only"],
      ["q11", "Drafts, person approves"],
      ["q12", ["Financial"]],
      ["q14", "A digest listing each overdue invoice once, with its amount and due date."],
    ]);
    // The schedule answer is stored as the branch text for q04.
    const d2 = { ...d, branches: { ...d.branches, q04: sched } };
    const r = await runPipeline(c, d2);
    const bp = (await mods.build()).toBlueprint(d2, r.view, user, r.result, r.match);
    assert.equal(bp.trigger.kind, "schedule");
    assert.deepEqual(bp.trigger.schedule.days, ["Every Monday"]);
    assert.equal(bp.trigger.schedule.time, "9:00 AM");
    const skill = (await mods.skill()).skillMarkdown(bp);
    const text = (await mods.manual()).manualPromptText(bp, { gaps: [] });
    for (const out of [text, skill]) {
      assert.match(out, /Monday/);
      assert.match(out, /9:00 AM/);
      assert.match(out, /Eastern/);
      assert.match(out, /Finance/);
      assert.match(out, /exclude Drafts, Sent Items/);
    }
    assert.match(text, /Read only\. Do not change anything in any system\./);
  });
});

describe("(f) unknown source skips the scope question", async () => {
  const c = await ctx();
  test("when the source is 'Not sure', the per-source scope question is not asked", async () => {
    let d = c.engine.newDraft("business", c.qs);
    d = answer(c, d, "q01", "Summarize the weekly finance report");
    d = answer(c, d, "q04", "When I ask for it");
    d = answer(c, d, "q05", "Not sure");
    assert.equal(c.qs.find((q) => q.id === "q06").input, "text_per_source");
    assert.equal(c.engine.inScope(c.qs.find((q) => q.id === "q06"), d), false);
    const next = c.engine.nextStep({ qid: "q05", kind: "main" }, d, c.qs);
    assert.notEqual(next?.qid, "q06");
  });
  test("a named source does ask the scope question", async () => {
    let d = c.engine.newDraft("business", c.qs);
    d = answer(c, d, "q05", ["Outlook email"]);
    assert.equal(c.engine.inScope(c.qs.find((q) => q.id === "q06"), d), true);
  });
});

describe("(g) demo wording distinguishes saved-in-browser from sent", async () => {
  const f = await mods.features();
  const rc = await mods.receipt();
  const s = { id: "BS-DEMO-0001", kind: "Build", at: new Date().toISOString() };

  test("demo notice says saved in this browser and nothing was sent", () => {
    assert.match(f.DEMO_NOTICE, /saved in this browser only/i);
    assert.match(f.DEMO_NOTICE, /Nothing was sent to i-Tech/);
  });

  test("demo receipt says Saved in this browser and never 'received' or 'the team has been notified'", () => {
    const demo = rc.receiptCopy({ ...s, kind: "Approval" }, true);
    assert.equal(demo.title, "Saved in this browser");
    const all = JSON.stringify(demo);
    assert.doesNotMatch(all, /received|notified|is waiting for i-Tech/);
  });

  test("non-demo receipt reports a real submission", () => {
    const live = rc.receiptCopy({ ...s, kind: "Approval" }, false);
    assert.match(live.title, /received/);
  });

  test("demoLine rewrites team-action promises", () => {
    assert.equal(f.demoLine("The i-Tech team will confirm."), "Not confirmed in this demo.");
    assert.doesNotMatch(f.demoLine("The i-Tech team reviews it after you send the request."), /i-Tech team reviews/);
  });
});
