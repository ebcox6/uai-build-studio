import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { mods } from "./fixtures.mjs";

// Stage 10: "for my supervisor to review" is a Teams handoff; Teams drafts carry masked-ID and no-post wording.
describe("(e) Teams weekly-close draft for supervisor review", async () => {
  const t = await mods.teams();
  const GOAL = "Draft a Teams message with the weekly close status for my supervisor to review. Never post automatically.";
  const i = t.teamsIntentFrom({ goal: GOAL, destination: "In the chat" });

  test("no publish operation when the goal says never post", () => {
    assert.equal(i.publish, false);
  });
  test("supervisor review clause is a handoff, and the handoff is unavailable", () => {
    assert.equal(i.handoff, true);
    const rules = t.teamsRules(i).join(" ");
    assert.match(rules, /Build Studio can't hand it off in Teams yet/);
    assert.match(rules, /Your supervisor reviews the draft before anything is sent/);
  });
  test("rules say draft only, masked IDs, and not posted", () => {
    const rules = t.teamsRules(i).join(" ");
    assert.match(rules, /must not be posted to Teams/);
    assert.match(rules, /masked IDs only/);
  });
  test("a plain 'send to my supervisor in Teams' still counts as a handoff", () => {
    assert.equal(t.teamsIntentFrom({ steps: "Send the draft to my supervisor in Teams" }).handoff, true);
  });
});
