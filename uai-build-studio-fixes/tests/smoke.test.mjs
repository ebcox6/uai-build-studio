import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";
test("modules load", async () => {
  const o = await load("src/results/outcomeFor.ts");
  assert.equal(typeof o.outcomeFor, "function");
  const c = await load("src/blueprint/connectors.ts");
  assert.equal(c.resolveSource("Text I paste in chat", undefined, []).status, "not_needed");
});
