import type { StudioDraft } from "../schema/draft";
import type { InternalFields, QueueItem } from "../schema/queue-item";
import { toRequesterView } from "../schema/queue-item";
import type { HostAdapter, UaiUser } from "./adapter";

// Demo only. Add ?org=school to the URL to preview the school version.
const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
const orgType: UaiUser["orgType"] = params?.get("org") === "school" ? "school" : "business";

const user: UaiUser = {
  userId: "u-demo",
  name: "Demo User",
  email: "demo.user@example.com",
  orgId: `org-demo-${orgType}`,
  orgName: orgType === "school" ? "Demo School District" : "Demo Organization",
  orgType,
  isOrgAdmin: false,
  isItechAdmin: true,
};

const DRAFT_KEY = `uai-build-studio:draft:${orgType}`;
const QUEUE_KEY = "uai-build-studio:queue";

function readJson<T>(key: string): T | null {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : null; } catch { return null; }
}
function writeJson(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const queue: QueueItem[] = readJson<QueueItem[]>(QUEUE_KEY) ?? [];
let memDraft: StudioDraft | null = null;
let seq = queue.length;
const now = () => new Date().toISOString();
const persist = () => writeJson(QUEUE_KEY, queue);

function find(id: string): QueueItem {
  const item = queue.find((q) => q.id === id);
  if (!item) throw new Error(`Request ${id} not found`);
  return item;
}

const approvalInternal = (note: string): InternalFields => ({
  effort: "Quick win",
  roi: { perWeek: 0, minutesEach: 0, people: 0, hoursPerYear: 0, basis: "requester's estimate" },
  notes: [note],
});

export const mockAdapter: HostAdapter = {
  async getUser() { return user; },
  async complete({ messages }) {
    const last = messages[messages.length - 1]?.content ?? "";
    return { ok: true, text: JSON.stringify({ mock: true, echo: last.slice(0, 200) }) };
  },
  async listConnectedApps() { return []; },
  async saveDraft(d) {
    const prev = memDraft;
    memDraft = d;
    if (!writeJson(DRAFT_KEY, d)) { memDraft = prev; throw new Error("The draft could not be saved in this browser."); }
  },
  async loadDraft() { return readJson<StudioDraft>(DRAFT_KEY) ?? memDraft; },
  async clearDraft() {
    memDraft = null;
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing */ }
  },
  async submitRequest({ kind, blueprint, internal }) {
    seq += 1;
    const id = `BS-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;
    const item: QueueItem = {
      id, kind, status: "New", blueprint, submittedAt: now(), updatedAt: now(),
      messages: [], internal, history: [{ at: now(), by: user.email, change: "Submitted" }],
    };
    queue.push(item);
    if (!writeJson(QUEUE_KEY, queue)) {
      queue.splice(queue.indexOf(item), 1);
      seq -= 1;
      throw new Error("The request could not be saved in this browser. Nothing was submitted.");
    }
    console.info(`[mock] notify i-Tech admins: ${id}`);
    return { id };
  },
  async listMyRequests() {
    return queue.filter((q) => q.blueprint.requester.userId === user.userId).map(toRequesterView);
  },
  async replyToRequest(id, text) {
    find(id).messages.push({ at: now(), by: user.email, fromItech: false, text });
    persist();
  },
  async listRequests(filter) {
    return queue.filter((q) => (!filter?.status || q.status === filter.status) && (!filter?.kind || q.kind === filter.kind));
  },
  async updateRequest(id, patch) {
    const item = find(id);
    Object.assign(item, patch, { updatedAt: now() });
    item.history.push({ at: now(), by: user.email, change: `Updated: ${Object.keys(patch).join(", ")}` });
    persist();
    return item;
  },
  async addComment(id, text, visibility) {
    const item = find(id);
    if (visibility === "requester") item.messages.push({ at: now(), by: user.email, fromItech: true, text });
    else item.internal.notes.push(text);
    persist();
  },
  async submitSkillForApproval(file, blueprint) {
    const content = await file.text();
    return mockAdapter.submitRequest({
      kind: "Approval",
      blueprint,
      internal: approvalInternal(`Skill file for approval:\n\n${content.slice(0, 4000)}`),
    });
  },
};
