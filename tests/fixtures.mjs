// Shared builders that drive the REAL engine (submit / nextStep) and the REAL result modules.
import { load } from "./helpers.mjs";

export const mods = {
  bank: () => load("src/interview/bank.ts"),
  engine: () => load("src/interview/engine.ts"),
  derive: () => load("src/blueprint/derive.ts"),
  scoring: () => load("src/results/scoring.ts"),
  recipes: () => load("src/results/recipes.ts"),
  outcomeFor: () => load("src/results/outcomeFor.ts"),
  build: () => load("src/results/build.ts"),
  manual: () => load("src/results/manual.ts"),
  skill: () => load("src/results/skill.ts"),
  teams: () => load("src/blueprint/teams.ts"),
  connectors: () => load("src/blueprint/connectors.ts"),
  features: () => load("src/config/features.ts"),
  receipt: () => load("src/results/receipt.ts"),
  schedule: () => load("src/interview/schedule.ts"),
};

export async function ctx(org = "business") {
  const bank = await mods.bank();
  const engine = await mods.engine();
  return { qs: bank.loadQuestions(org), engine, bank };
}

// Answer one question through the real submit(); `at` forces the current step.
export function answer(c, d, qid, value, mode, kind = "main") {
  return c.engine.submit({ ...d, current: { qid, kind } }, value, c.qs, mode);
}

export const user = { userId: "u-test", name: "Test User", email: "t@example.com", orgId: "org-1", orgName: "Test Org", orgType: "business", isOrgAdmin: false, isItechAdmin: false };

// Full result pipeline the requester sees: blueprint view -> tier -> outcome.
export async function runPipeline(c, d, apps = []) {
  const derive = await mods.derive();
  const scoring = await mods.scoring();
  const recipes = await mods.recipes();
  const outcomeMod = await mods.outcomeFor();
  const view = derive.deriveBlueprint(d, c.qs, apps);
  const match = recipes.matchRecipe(d.answers.q01, typeof d.answers.q00 === "string" ? d.answers.q00 : undefined);
  const result = scoring.scoreTier(d, view, match);
  const bundle = outcomeMod.outcomeFor({ draft: d, view, result, apps, questions: c.qs, demo: false });
  return { view, match, result, ...bundle };
}
