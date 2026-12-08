import type { Blueprint } from "./blueprint";

export type QueueStatus =
  | "New" | "Triage" | "Waiting on requester" | "In build" | "Delivered" | "Closed";

// Plain-language status shown to the requester in My requests.
export const REQUESTER_STATUS: Record<QueueStatus, string> = {
  "New": "Received",
  "Triage": "Being reviewed",
  "Waiting on requester": "Needs your input",
  "In build": "Being built",
  "Delivered": "Ready",
  "Closed": "Closed",
};

export interface InternalFields {
  effort: "Quick win" | "Project" | "Program";
  estimateHours?: { low: number; high: number };
  priority?: "Low" | "Normal" | "High";
  roi: {
    perWeek: number;
    minutesEach: number;
    people: number;
    hoursPerYear: number; // perWeek * minutesEach * people * 52 / 60
    basis: "requester's estimate" | "measured";
  };
  notes: string[];
}

export interface QueueMessage {
  at: string;
  by: string;
  fromItech: boolean;
  text: string;
}

export interface QueueItem {
  id: string; // e.g. BS-2026-0001
  kind: "Build" | "Referral" | "Approval";
  status: QueueStatus;
  blueprint: Blueprint;
  submittedAt: string;
  updatedAt: string;
  assignedTo?: string;
  messages: QueueMessage[];       // visible to the requester
  internal: InternalFields;       // i-Tech admins only
  history: Array<{ at: string; by: string; change: string }>; // i-Tech admins only
}

export interface RequesterView {
  id: string;
  kind: QueueItem["kind"];
  status: string;
  submittedAt: string;
  updatedAt: string;
  blueprint: Blueprint;
  messages: QueueMessage[];
}

// Reference only. The platform must apply this filter on the server.
export function toRequesterView(item: QueueItem): RequesterView {
  const { id, kind, submittedAt, updatedAt, blueprint, messages } = item;
  return { id, kind, status: REQUESTER_STATUS[item.status], submittedAt, updatedAt, blueprint, messages };
}
