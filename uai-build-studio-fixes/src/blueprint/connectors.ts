import { parse } from "yaml";
import registryRaw from "../../connectors/registry.yaml?raw";
import type { ConnectedApp } from "../../host/adapter";
import type { ConnectorStatus } from "../../schema/blueprint";

export type SourceStatus = ConnectorStatus | "not_needed";

interface RegistryEntry {
  system: string; uai_status: string; can?: string[]; cannot?: string[];
  note?: string; verify?: string; last_verified?: string;
}

const registry = (parse(registryRaw) as { systems?: RegistryEntry[] }).systems ?? [];

export const STATUS_LABELS: Record<SourceStatus, string> = {
  connected: "Connected", available_not_enabled: "Available, not connected", exists_externally: "Exists outside UAi",
  workaround: "Workaround needed", custom_required: "Custom build needed", unknown: "To be confirmed",
  not_needed: "No connector needed",
};

const REGISTRY_KEY: Record<string, string> = {
  "Outlook email": "Microsoft 365", Calendar: "Microsoft 365", "OneDrive or SharePoint files": "Microsoft 365",
  Teams: "Teams", ConnectWise: "ConnectWise", Acumatica: "Acumatica",
  "Student information system": "Student information system",
  "Learning management system": "Learning management system", "The web": "The web",
};

const findEntry = (key: string) => registry.find((e) => e.system.toLowerCase().startsWith(key.toLowerCase()));

function isConnected(key: string, apps: ConnectedApp[]): boolean {
  const k = key.toLowerCase();
  return apps.some((a) => {
    const n = (a.name || "").toLowerCase();
    return a.connected && n !== "" && (n.includes(k) || k.includes(n));
  });
}

export function resolveSource(name: string, scope: string | undefined, apps: ConnectedApp[]): { status: SourceStatus; note?: string } {
  if (name === "Text I paste in chat") return { status: "not_needed", note: "You paste it into the chat when you use it." };
  if (name === "Files I upload") return { status: "not_needed", note: "You attach the files when you use it." };
  const key = REGISTRY_KEY[name];
  if (!key) return { status: "unknown", note: "Not in our connector list yet. The i-Tech team will research it." };
  if (name === "Outlook email" && scope && /shared/i.test(scope)) {
    return { status: "unknown", note: findEntry("Shared mailboxes")?.verify };
  }
  const entry = findEntry(key);
  if (!entry) return { status: "unknown" };
  if (key === "The web") return { status: "not_needed", note: [entry.note, entry.verify].filter(Boolean).join(" ") };
  if (entry.uai_status === "available") {
    return {
      status: isConnected(key, apps) ? "connected" : "available_not_enabled",
      note: entry.cannot?.length && name === "Outlook email" ? `Cannot: ${entry.cannot.join(", ")}` : undefined,
    };
  }
  return { status: "unknown", note: entry.verify };
}
