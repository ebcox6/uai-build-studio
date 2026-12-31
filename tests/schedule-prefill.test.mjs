// Regression: the schedule question's prefill follows the time and zone stated in the goal.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const sch = () => load("src/interview/schedule.ts");
const GOAL = "Every Monday at 9 a.m. Eastern, summarize unread overdue invoice emails from Outlook into a private finance digest";

describe("schedule prefill follows the goal", async () => {
  const s = await sch();

  test("'9 a.m. Eastern' prefills 9:00 AM and Eastern Time (ET), not the 8:00 AM default", () => {
    assert.equal(s.parseGoalTime(GOAL), "9:00 AM");
    assert.equal(s.parseGoalZone(GOAL), "Eastern Time (ET)");
    const p = s.schedulePrefill("", GOAL);
    assert.equal(p.time, "9:00 AM");
    assert.equal(p.timezone, "Eastern Time (ET)");
    assert.equal(p.days, "", "days are still chosen by the person");
  });

  test("other time phrasings: 9am, 2:30 pm, noon", () => {
    assert.equal(s.parseGoalTime("Every Monday at 9am summarize mail"), "9:00 AM");
    assert.equal(s.parseGoalTime("Every Friday at 2:30 pm post the report"), "2:30 PM");
    assert.equal(s.parseGoalTime("Every day at noon send the list"), "12:00 PM");
    assert.equal(s.parseGoalTime("Daily at 12:30 a.m. archive"), "12:30 AM");
    assert.equal(s.parseGoalTime("Every Monday at 9 A.M. Eastern"), "9:00 AM");
  });

  test("zones: Central, Pacific, ET abbreviation; no zone stated gives no zone", () => {
    assert.equal(s.parseGoalZone("at 8 am Central time"), "Central Time (CT)");
    assert.equal(s.parseGoalZone("at 8 am PT"), "Pacific Time (PT)");
    assert.equal(s.parseGoalZone("at 8 am ET"), "Eastern Time (ET)");
    assert.equal(s.parseGoalZone("summarize the eastern region's invoices"), "Eastern Time (ET)");
    assert.equal(s.parseGoalZone("Every Monday at 9 a.m. summarize invoices"), undefined);
    assert.equal(s.parseGoalZone("check the et al. list"), undefined, "lowercase 'et' is not a zone");
  });

  test("no time stated keeps the existing 8:00 AM default; a time off the dropdown is not guessed", () => {
    const p = s.schedulePrefill("", "Every Monday summarize unread overdue invoice emails");
    assert.equal(p.time, "8:00 AM");
    assert.equal(s.parseGoalTime("Every Monday at 9:15 am summarize"), undefined);
    assert.equal(s.schedulePrefill("", "Every Monday at 9:15 am summarize").time, "8:00 AM");
    assert.equal(s.parseGoalTime(""), undefined);
  });

  test("a saved answer wins over the goal", () => {
    const saved = s.formatSchedule("Every Monday", "10:30 AM", "Pacific Time (PT)");
    const p = s.schedulePrefill(saved, GOAL);
    assert.equal(p.days, "Every Monday");
    assert.equal(p.time, "10:30 AM");
    assert.equal(p.timezone, "Pacific Time (PT)");
  });
});
