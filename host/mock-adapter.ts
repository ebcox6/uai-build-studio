import type { Blueprint } from "../schema/blueprint";
import type { InternalFields, QueueItem } from "../schema/queue-item";
import { toRequesterView } from "../schema/queue-item";
import type { HostAdapter, UaiUser } from "./adapter";

const user: UaiUser = {
  userId: "u-demo",
  name: "Demo User",
  email: "demo.user@example.com",
  orgId: "org-demo",
  orgName: "Demo Organization",
  orgType: "business",
  isOrgAdmin: false,
  isItechAdmin: true,
};

const queue: QueueItem[] = [];
let draft: Partial<Blueprint> | null = null;
let seq = 0;
const now = () => new Date().toISOString();

function find(id: string): QueueItem {
  const item = queue.find((q) => q.id === id);
  if (!item) throw new Error(`Request ${id} not found`);
  return item;
}

const emptyInternal = (note: string): InternalFields => ({
  effort: "Quick win",
  roi: { perWeek: 0, minutesEach: 0, people: 0, hoursPerYear: 0, basis: "requester's estimate" },
  notes: [note],
});

export const mockAdapter: HostAdapter = {
  async getUser() {
    return user;
  },
  async complete({ messages }) {
    const last = messages[messages.length - 1]?.content ?? "";
    return { ok: true, text: JSON.stringify({ mock: true, echo: last.slice(0, 200) }) };
  },
  async listConnectedApps() {
    return [{ app: "m365", name: "Microsoft 365", connected: true }];
  },
  async saveDraft(b) {
    draft = b;
  },
  async loadDraft() {
    return draft;
  },
  async submitRequest({ kind, blueprint, internal }) {
    seq += 1;
    const id = `BS-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;
    queue.push({
      id, kind, status: "New", blueprint, submittedAt: now(), updatedAt: now(),
      messages: [], internal, history: [{ at: now(), by: user.email, change: "Submitted" }],
    });
    console.info(`[mock] notify i-Tech admins: ${id}`);
    return { id };
  },
  async listMyRequests() {
    return queue.filter((q) => q.blueprint.requester.userId === user.userId).map(toRequesterView);
  },
  async replyToRequest(id, text) {
    find(id).messages.push({ at: now(), by: user.email, fromItech: false, text });
  },
  async listRequests(filter) {
    return queue.filter(
      (q) => (!filter?.status || q.status === filter.status) && (!filter?.kind || q.kind === filter.kind)
    );
  },
  async updateRequest(id, patch) {
    const item = find(id);
    Object.assign(item, patch, { updatedAt: now() });
    item.history.push({ at: now(), by: user.email, change: `Updated: ${Object.keys(patch).join(", ")}` });
    if (patch.status) console.info(`[mock] notify requester: ${id} is now ${patch.status}`);
    return item;
  },
  async addComment(id, text, visibility) {
    const item = find(id);
    if (visibility === "requester") {
      item.messages.push({ at: now(), by: user.email, fromItech: true, text });
      console.info(`[mock] notify requester: new message on ${id}`);
    } else {
      item.internal.notes.push(text);
    }
  },
  async submitSkillForApproval(file, blueprint) {
    return this.submitRequest({
      kind: "Approval",
      blueprint,
      internal: emptyInternal(`Skill file attached (${file.size} bytes)`),
    });
  },
};
