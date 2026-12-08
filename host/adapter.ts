import type { Blueprint, ComponentKind } from "../schema/blueprint";
import type { InternalFields, QueueItem, RequesterView } from "../schema/queue-item";

export interface UaiUser {
  userId: string;
  name: string;
  email: string;
  orgId: string;
  orgName: string;
  orgType: "business" | "school";
  isOrgAdmin: boolean;
  isItechAdmin: boolean;
}

export interface ConnectedApp {
  app: string;
  name: string;
  connected: boolean;
}

export type CompleteResult =
  | { ok: true; text: string }
  | { ok: false; error: string; message?: string };

export interface HostAdapter {
  getUser(): Promise<UaiUser>;
  complete(req: {
    system: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
    tier?: "fast" | "smart";
    maxTokens?: number;
  }): Promise<CompleteResult>;
  listConnectedApps(): Promise<ConnectedApp[]>;

  saveDraft(blueprint: Partial<Blueprint>): Promise<void>;
  loadDraft(): Promise<Partial<Blueprint> | null>;

  // Requester. Notifications are sent by the platform, never by the app.
  submitRequest(req: {
    kind: QueueItem["kind"];
    blueprint: Blueprint;
    internal: InternalFields;
  }): Promise<{ id: string }>;
  listMyRequests(): Promise<RequesterView[]>;
  replyToRequest(id: string, text: string): Promise<void>;

  // i-Tech admins only. The platform enforces access.
  listRequests(filter?: { status?: QueueItem["status"]; kind?: QueueItem["kind"] }): Promise<QueueItem[]>;
  updateRequest(
    id: string,
    patch: Partial<Pick<QueueItem, "status" | "assignedTo" | "internal">>
  ): Promise<QueueItem>;
  addComment(id: string, text: string, visibility: "requester" | "internal"): Promise<void>;

  // Build it for me. Optional until the platform confirms support.
  createComponent?(component: {
    kind: ComponentKind;
    name: string;
    content: string;
  }): Promise<{ ok: boolean; id?: string; error?: string }>;
  submitSkillForApproval(file: Blob, blueprint: Blueprint): Promise<{ id: string }>;
}

declare global {
  interface Window {
    uaiBuildStudioHost?: HostAdapter;
  }
}

// Uses the adapter UAi provides. Falls back to the mock for local development.
export async function getHost(): Promise<HostAdapter> {
  if (typeof window !== "undefined" && window.uaiBuildStudioHost) {
    return window.uaiBuildStudioHost;
  }
  const { mockAdapter } = await import("./mock-adapter");
  return mockAdapter;
}
