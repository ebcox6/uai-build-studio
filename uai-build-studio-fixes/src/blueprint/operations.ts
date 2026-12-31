import { parse } from "yaml";
import raw from "../../capabilities/operations.yaml?raw";
import type { ConnectedApp } from "../../host/adapter";
import type { Answer, StudioDraft } from "../../schema/draft";
import { scopedSources, sourcesFrom } from "../interview/engine";
import { MAKE_CHANGES } from "./derive";
import { detectSystems } from "./detect";
import { stripNegated, splitClauses, isNegated, teamsIntent } from "./teams";

type OpStatus = "supported" | "supported_after_connecting" | "not_verified" | "not_supported" | "needs_custom";
export type OpReadiness = "ready" | "connect" | "unverified" | "unsupported" | "custom";

interface OpDef {
  id: string; label: string; connect_as?: string; status: OpStatus; workaround?: string; note?: string;
}

export interface CheckedOp {
  key: string; id: string; label: string; detail: string; readiness: OpReadiness; workaround?: string; note?: string;
}

const file = parse(raw) as { last_reviewed?: string; operations?: OpDef[] };
const DEFS = file.operations ?? [];
export const CAPABILITIES_REVIEWED = file.last_reviewed ?? "not recorded";

export const READINESS_LABELS: Record<OpReadiness, string> = {
  ready: "Ready",
  connect: "Supported after connecting",
  unverified: "Not verified yet",
  unsupported: "Not supported",
  custom: "Needs a custom build",
};

const SOURCE_OPS: Record<string, string> = {
  "Outlook email": "m365.mail.read",
  Calendar: "m365.calendar.read",
  "OneDrive or SharePoint files": "m365.files.read",
  Teams: "teams.read",
  ConnectWise: "connectwise.read",
  Acumatica: "acumatica.read",
  "Files I upload": "chat.files",
  "Text I paste in chat": "chat.files",
  "The web": "web.search",
  "Student information system": "sis.read",
  "Learning management system": "lms.read",
};

// Ledger, journal and monthly close posting is accounting, not social or Teams posting.
const LEDGER_POST_RE = /\b(ledger|journal|monthly close|general ledger)\b/i;
const ERP_RE = /acumatica|\berp\b|invoice|sales order|purchase order/i;

const WRITE_OPS: Array<[RegExp, string]> = [
  [/calendar|\bmeeting(?!\s+notes?\b)|\bevents?\b/i, "m365.calendar.write"],
  [/onedrive|sharepoint|\bfiles?\b|folder/i, "m365.files.write"],
  [/connectwise|ticket/i, "connectwise.write"],
  [ERP_RE, "acumatica.write"],
  [/instagram|facebook|youtube|tiktok|linkedin|\bsocial media\b/i, "social.post"],
];

const IMAGE_RE = /\b(images?|graphics?|pictures?|illustrations?|concept art|visuals?)\b/i;
const FILE_FORMAT_RE = /report|document|spreadsheet|slide|deck|word|pdf|excel/i;

const rec = (a?: Answer): Record<string, string> => (a && typeof a === "object" && !Array.isArray(a) ? a : {});

function isConnected(name: string, apps: ConnectedApp[]): boolean {
  const k = name.toLowerCase();
  return apps.some((a) => {
    const n = (a.name || "").toLowerCase();
    return a.connected && n !== "" && (n.includes(k) || k.includes(n));
  });
}

function check(id: string, detail: string, key: string, apps: ConnectedApp[], labelOverride?: string): CheckedOp {
  const def = DEFS.find((d) => d.id === id);
  if (!def) return { key, id, label: labelOverride ?? id, detail, readiness: "unverified", note: "Not in the capability list yet." };
  const readiness: OpReadiness =
    def.status === "supported" ? "ready"
    : def.status === "supported_after_connecting" ? (def.connect_as && isConnected(def.connect_as, apps) ? "ready" : "connect")
    : def.status === "not_verified" ? "unverified"
    : def.status === "not_supported" ? "unsupported"
    : "custom";
  return { key, id, label: labelOverride ?? def.label, detail, readiness, workaround: def.workaround, note: def.note };
}

// Turns the interview answers into the operations the build must perform, and checks each one.
export function requiredOperations(d: StudioDraft, apps: ConnectedApp[]): CheckedOp[] {
  const a = d.answers;
  const ops: CheckedOp[] = [];
  const add = (id: string, detail: string, key = id, label?: string) => {
    if (!ops.some((o) => o.key === key)) ops.push(check(id, detail, key, apps, label));
  };

  const scopes = rec(a.q06);
  for (const src of sourcesFrom(d)) {
    const scope = scopes[src];
    const detail = scope ? `Read: ${scope}` : `Read from ${src}`;
    if (src === "Outlook email" && scope && /shared/i.test(scope)) add("m365.mail.read_shared", detail);
    else if (SOURCE_OPS[src]) add(SOURCE_OPS[src], detail);
    else add("other.read", detail, `other.read:${src}`, `Read from ${src}`);
  }
  for (const sys of detectSystems(d)) add(sys.read, `Read from ${sys.name} (named in your answers)`, `${sys.read}:${sys.name}`, `Read from ${sys.name}`);
  if (!ops.length) add("chat.files", "Work on what you paste or upload in the chat");

  const trigger = typeof a.q04 === "string" ? a.q04 : "";
  const scheduled = trigger === "On a schedule";
  if (scheduled) add("uai.scheduled_task", d.branches.q04 || "On a schedule");
  const pastedOnly = sourcesFrom(d).includes("Text I paste in chat") && scopedSources(d).length === 0;
  if (trigger !== "" && trigger !== "When I ask for it" && (sourcesFrom(d).includes("Files I upload") || pastedOnly)) {
    add("chat.files.unattended", "Use uploaded files when no one is there to upload them");
  }
  if (trigger === "When something new arrives or changes") add("uai.watch", d.branches.q04 || "When something new arrives");

  const out = rec(a.q09);
  const dest = out.destination ?? "";
  const teams = teamsIntent(d);
  if (dest === "Email draft") add("m365.mail.draft", "Deliver the result as an email draft");
  if (teams.draft && a.q10 !== MAKE_CHANGES) add("teams.draft", "Teams message draft, shown in the chat");
  if (teams.handoff) add("teams.handoff", "Pass the draft to a supervisor in Teams");
  if (teams.publish) add("teams.post", "Post or send a message to Teams or a channel");
  if (dest === "A dashboard or tracker") add("uai.dashboard", "Show results in a dashboard or tracker");
  if (dest === "Scheduled results inbox") add("uai.scheduled_task", "Deliver to the Scheduled results inbox");
  if (dest === "A document" || FILE_FORMAT_RE.test(out.format ?? "")) {
    add(scheduled ? "uai.document.scheduled" : "uai.document", `Create: ${out.format || "a document"}`);
  }

  if (a.q10 === MAKE_CHANGES) {
    const what = d.branches.q10 ?? "";
    const live = stripNegated(what);
    let matched = false;
    // Email sending is any non-negated clause about email, unless it is a Teams or channel message.
    const mailClause = splitClauses(what).some((c) => !isNegated(c) && /\b(send|email|reply|mail)/i.test(c) && !/\b(teams|channels?)\b/i.test(c));
    if (mailClause) { add("m365.mail.send", what); matched = true; }
    for (const [re, id] of WRITE_OPS) {
      if (!re.test(live)) continue;
      if (id === "social.post" && LEDGER_POST_RE.test(live)) continue; // ledger posting is not social
      add(id, what); matched = true;
    }
    // Ledger, journal or monthly close posting without an ERP or invoice reference is other.write.
    if (LEDGER_POST_RE.test(live) && !ERP_RE.test(live)) { add("other.write", what); matched = true; }
    if (!matched && live.trim()) add("other.write", what);
    if (!live.trim() && !matched && !what.trim()) add("other.write", "Changes not described yet");
  }

  const said = [a.q01, a.q07].map((x) => (typeof x === "string" ? x : "")).join(" ");
  if (IMAGE_RE.test(said)) add("uai.image", "Create images");

  return ops;
}

export const allReady = (ops: CheckedOp[]) => ops.every((o) => o.readiness === "ready");
