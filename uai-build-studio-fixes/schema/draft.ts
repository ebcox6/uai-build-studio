import type { StateMark } from "./states";

export type Answer = string | string[] | Record<string, string>;
export type StepKind = "main" | "branch" | "followup" | "checkpoint";
export interface Step { qid: string; kind: StepKind; }
export interface StudioDraft {
  version: 1;
  orgType: "business" | "school";
  answers: Record<string, Answer>;
  branches: Record<string, string>;
  followUps: Record<string, string>;
  skipped: string[];
  history: Step[];
  current: Step | null;
  finished: boolean;
  startedAt: string;
  updatedAt: string;
  confirmed?: string[];
  returnTo?: Step | "end" | null;
  technical?: Record<string, string>;
  submitted?: { id: string; kind: "Build" | "Referral" | "Approval" | "Built"; at: string };
  states?: StateMark[];
  unknowns?: string[];
  assumed?: string[];
  later?: string[];
  working?: Record<string, Record<string, unknown>>;
}
