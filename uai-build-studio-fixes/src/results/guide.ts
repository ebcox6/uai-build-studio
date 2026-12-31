import type { Blueprint } from "../../schema/blueprint";
import { teamsIntentForBlueprint, teamsRules } from "../blueprint/teams";
import { goalLine, scheduleLine, skillMarkdown, triggerPhrase } from "./skill";

export interface GuideStep { title: string; detail: string; copy?: string; copyLabel?: string; }

export function promptText(bp: Blueprint): string {
  const parts: string[] = [goalLine(bp.task)];
  const sched = scheduleLine(bp);
  if (sched) parts.push(`Schedule: ${sched}.`);
  if (bp.inputs.length) parts.push("", "Use this information:", ...bp.inputs.map((i) => `- ${i.system}${i.scope ? ` (${i.scope})` : ""}`));
  if (bp.process.steps.length) parts.push("", "Do this:", ...bp.process.steps.map((s, i) => `${i + 1}. ${s}`));
  if (bp.process.rules.length) parts.push("", "What matters most:", ...bp.process.rules.map((r) => `- ${r.then}`));
  const intent = teamsIntentForBlueprint(bp);
  const teams = teamsRules(intent);
  parts.push("",
    intent.draft ? "Give me: a Teams message draft, shown in the chat."
      : `Give me: ${bp.output.format || "a clear result"}${bp.output.audience ? `, written for ${bp.output.audience}` : ""}${bp.output.length ? `, ${bp.output.length}` : ""}.`,
    "If anything is missing or unclear, list it at the end instead of guessing.");
  parts.push(...teams);
  if (bp.actions.level === "read") parts.push("Read only. Do not change anything in any system.");
  else if (bp.actions.level !== "write") parts.push("Do not send, post or change anything. Prepare it for me to review.");
  if (bp.acceptanceTest.example) parts.push("", `A good result looks like this: ${bp.acceptanceTest.example}`);
  return parts.join("\n");
}

export function buildGuide(bp: Blueprint): GuideStep[] {
  const kinds = new Set(bp.components.map((c) => c.kind));
  const steps: GuideStep[] = [];
  const toConnect = bp.inputs.filter((i) => i.connector === "available_not_enabled").map((i) => i.system);
  if (toConnect.length) {
    steps.push({ title: "Connect your apps", detail: `Connect ${toConnect.join(", ")} to UAi before you start. If you do not see the option, ask the i-Tech team.` });
  }
  const simple = bp.routing.tier === 1 || (!kinds.has("skill") && !kinds.has("project"));
  if (simple) {
    steps.push({ title: "Save the prompt", detail: "Create a saved prompt in UAi, give it a short name you will recognize, and paste in the text below.", copy: promptText(bp), copyLabel: "Prompt text" });
    steps.push({ title: "Run it", detail: bp.inputs.some((i) => i.system === "Files I upload")
      ? "Open the saved prompt in a new chat and attach the files it should use."
      : "Open the saved prompt in a new chat whenever you need it." });
  } else {
    if (kinds.has("project")) steps.push({ title: "Create a project", detail: "Create a new project for this and paste the text below into its instructions.", copy: promptText(bp), copyLabel: "Project instructions" });
    if (kinds.has("vault")) steps.push({ title: "Add your documents to a knowledge vault", detail: "Add only current versions of the documents it should answer from, and connect the vault to the project." });
    if (kinds.has("skill")) steps.push({ title: "Add the skill", detail: "Download SKILL.md below, or copy its text, and add it as a new skill in UAi.", copy: skillMarkdown(bp), copyLabel: "SKILL.md" });
    if (kinds.has("scheduled_task")) steps.push({ title: "Schedule it", detail: `Create a scheduled task that runs ${triggerPhrase(bp).toLowerCase()}, using the text below. Results arrive in your Scheduled results inbox.`, copy: promptText(bp), copyLabel: "Scheduled task text" });
    if (kinds.has("saved_tool")) steps.push({ title: "Add the tracker", detail: "In the project, ask UAi to build a dashboard or tracker from the results, then use Save to Artifacts so you can reopen it." });
    if (kinds.has("image_studio")) steps.push({ title: "Use Image Studio for images", detail: "Create images in Image Studio. Final artwork stays with your team." });
  }
  steps.push({ title: "Test it against your example", detail: bp.acceptanceTest.example
    ? `Run it once and compare the result with your example: "${bp.acceptanceTest.example}". If it misses, adjust the steps and run it again.`
    : "Run it once on a real case and check the result before you rely on it." });
  steps.push({ title: "Keep a person in the loop", detail: bp.review.before === "none"
    ? "Check the first few runs yourself before you let it run on its own."
    : `${bp.review.reviewerRole ? `${bp.review.reviewerRole} reviews` : "Review"} every result before it is used or sent.` });
  return steps;
}
