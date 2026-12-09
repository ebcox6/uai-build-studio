import type { Blueprint } from "../../schema/blueprint";

export function slug(s: string): string {
  const out = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return out || "build-studio-skill";
}

export const skillFileName = (bp: Blueprint) => `${slug(bp.task)}-SKILL.md`;

export function triggerPhrase(bp: Blueprint): string {
  if (bp.trigger.kind === "schedule") {
    const sc = bp.trigger.schedule;
    const when = sc ? [sc.days.join(", "), sc.time && `at ${sc.time}`, sc.timezone].filter(Boolean).join(" ") : "";
    return when ? `On a schedule: ${when}` : "On a schedule";
  }
  if (bp.trigger.kind === "on_change") {
    return bp.trigger.changeSource ? `When this arrives or changes: ${bp.trigger.changeSource}` : "When something new arrives or changes";
  }
  return "When the user asks for it";
}

const REVIEW_RULE: Record<string, string> = {
  anything_leaves: "Prepare drafts only. A person approves everything before it leaves.",
  external_only: "Flag exceptions and items that need a decision. A person makes every call.",
  none: "Runs without review. Stop and flag anything you are unsure about.",
};

export function skillMarkdown(bp: Blueprint): string {
  const description = `${bp.task}. Use when: ${triggerPhrase(bp).toLowerCase()}.`.replace(/"/g, "'");
  const lines: string[] = [
    "---", `name: ${slug(bp.task)}`, `description: "${description}"`, "---", "",
    `# ${bp.task}`, "", "## Purpose", bp.whatChanges || bp.task, "",
    "## When to use", triggerPhrase(bp), "", "## Sources",
    ...(bp.inputs.length ? bp.inputs.map((i) => `- ${i.system}${i.scope ? `: ${i.scope}` : ""}`) : ["- Information the user provides in the chat"]),
  ];
  if (bp.inputs[0]?.shape) lines.push("", "The information includes:", bp.inputs[0].shape);
  lines.push("", "## Steps",
    ...(bp.process.steps.length ? bp.process.steps.map((s, i) => `${i + 1}. ${s}`) : ["1. Follow the user's request."]),
    "", "## Output",
    `- Format: ${bp.output.format || "As requested"}`,
    `- Deliver to: ${bp.output.destination || "The chat"}`,
    `- Written for: ${bp.output.audience || "The user"}`);
  if (bp.output.length) lines.push(`- Length: ${bp.output.length}`);
  lines.push("", "## Rules", `- ${REVIEW_RULE[bp.review.before] ?? REVIEW_RULE.anything_leaves}`,
    bp.actions.level === "read" ? "- Read only. Do not change anything in any system."
      : bp.actions.level === "draft" ? "- Save drafts only. Never send or post anything."
      : `- Changes allowed only in: ${bp.actions.writeTargets.join(", ") || "the systems named above"}.`,
    "- Use only the sources listed above. If information is missing, say so instead of guessing.");
bp.process.rules.forEach((r) => lines.push(`- What matters most: ${r.then}`));
  const cats = bp.sensitivity.categories.filter((c) => c !== "none");
  if (cats.length) lines.push(`- This involves ${cats.join(", ")} information. Include only what the output needs.`);
  if (bp.acceptanceTest.example) lines.push("", "## Example of a good result", bp.acceptanceTest.example);
  return lines.join("\n") + "\n";
}
