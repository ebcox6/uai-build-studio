import type { HostAdapter } from "../host/adapter";
import { mockAdapter } from "../host/mock-adapter";

export type HostMode = "uai" | "demo" | "locked";

export interface ResolvedHost {
  mode: HostMode;
  host: HostAdapter | null;
}

// Waits briefly in case UAi injects the host after the page loads.
export async function resolveHost(waitMs = 1500): Promise<ResolvedHost> {
  const start = Date.now();
  while (!window.uaiBuildStudioHost && Date.now() - start < waitMs) {
    await new Promise((r) => setTimeout(r, 100));
  }
  if (window.uaiBuildStudioHost) {
    return { mode: "uai", host: window.uaiBuildStudioHost };
  }
  if (import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true") {
    return { mode: "demo", host: mockAdapter };
  }
  return { mode: "locked", host: null };
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
