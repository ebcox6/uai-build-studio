import type { ComponentKind } from "../../schema/blueprint";

export const COMPONENT_LABELS: Record<ComponentKind, string> = {
  prompt: "Saved prompt", vault: "Knowledge vault", project: "Project", skill: "Skill",
  scheduled_task: "Scheduled task", saved_tool: "Saved tool", connector: "Connector", image_studio: "Image Studio",
};

export const COMPONENT_ORDER: ComponentKind[] = [
  "prompt", "vault", "project", "skill", "scheduled_task", "saved_tool", "connector", "image_studio",
];
