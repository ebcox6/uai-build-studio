// Regression: typed text must reach the saved working copy synchronously (applyWorking is the pure step).
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { applyWorking } = await load("src/interview/working.ts");
const base = () => ({ version: 1, orgType: "business", answers: {}, branches: {}, followUps: {}, skipped: [], confirmed: [], history: [], finished: false, submitted: false, updatedAt: "t" });

test("typed text is in the saved working copy right away", () => {
  const d = applyWorking(base(), "q00:main", { text: "Close the books faster" });
  assert.equal(d.working["q00:main"].text, "Close the books faster");
});

test("does not mutate the input draft", () => {
  const d0 = base();
  const d1 = applyWorking(d0, "q01:main", { text: "x" });
  assert.equal(d0.working, undefined);
  assert.notEqual(d1, d0);
});

test("keeps other steps' working values and overwrites the same step", () => {
  let d = applyWorking(base(), "q00:main", { text: "a" });
  d = applyWorking(d, "q01:main", { text: "b" });
  d = applyWorking(d, "q00:main", { text: "ab" });
  assert.deepEqual(d.working, { "q00:main": { text: "ab" }, "q01:main": { text: "b" } });
});

test("no step key means nothing to store (same object returned)", () => {
  const d0 = base();
  assert.equal(applyWorking(d0, "", { text: "x" }), d0);
});

test("the saved working copy survives a mock-adapter round trip (reload)", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { mockAdapter } = await load("host/mock-adapter.ts");
  const d = applyWorking(base(), "q00:main", { text: "Immediate reload text" });
  await mockAdapter.saveDraft(d);
  const back = await mockAdapter.loadDraft();
  assert.equal(back.working["q00:main"].text, "Immediate reload text");
});
