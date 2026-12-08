// Build Studio blueprint. A submitted blueprint is also a complete AI Use-Case Catalog row.
// Internal fields (effort, estimates, ROI, notes) live on the queue item, never here.

export type BusinessFunction =
  | "Finance and accounting" | "Purchasing and procurement" | "Sales, estimating, and quoting"
  | "Customer service" | "Operations and inventory" | "Projects and field work"
  | "People and HR" | "Admin and knowledge" | "Marketing and creative"
  | "Leadership reporting" | "Security and governance";

export type SchoolFunction =
  | "Instruction and classroom" | "Student services" | "Front office and communications"
  | "Administration and reporting" | "Facilities and operations" | "Technology";

export type HumanInTheLoop = "Drafts, person approves" | "Flags, person decides" | "Runs on its own";
export type BuildType = "AI" | "Automation" | "Built-in feature" | "Process fix";
export type Tier = 1 | 2 | 3 | 4 | "R";
export type Confidence = "confirmed" | "inferred" | "missing";
export type ConnectorStatus =
  | "connected" | "available_not_enabled" | "exists_externally"
  | "workaround" | "custom_required" | "unknown";
export type ComponentKind =
  | "prompt" | "vault" | "project" | "skill" | "scheduled_task"
  | "saved_tool" | "connector" | "image_studio";

export interface Requester {
  userId: string;
  name: string;
  email: string;
  orgId: string;
  orgName: string;
  orgType: "business" | "school";
  role?: string;
}

export interface Blueprint {
  schemaVersion: "1.0";
  id: string;
  createdAt: string;
  updatedAt: string;
  requester: Requester;

  // Catalog fields
  function: BusinessFunction | SchoolFunction;
  task: string;
  today: string;
  whatChanges: string;
  humanInTheLoop: HumanInTheLoop;
  type: BuildType;
  needsInPlaceFirst: string[];
  industries: string[];

  // Trigger, input, process, output, review
  trigger: {
    kind: "on_demand" | "schedule" | "on_change";
    schedule?: { days: string[]; time: string; timezone: string };
    changeSource?: string;
  };
  inputs: Array<{
    system: string;
    scope: string;
    shape?: string;
    connector: ConnectorStatus;
    source?: string;
    lastVerified?: string;
  }>;
  process: { steps: string[]; rules: Array<{ when: string; then: string }> };
  output: { format: string; destination: string; audience: string; length?: string };
  actions: { level: "read" | "draft" | "write"; writeTargets: string[] };
  review: { reviewerRole: string; before: "anything_leaves" | "external_only" | "none" };

  sensitivity: {
    categories: Array<"client" | "financial" | "hr" | "health" | "student" | "none">;
    governanceFlags: string[];
  };
  acceptanceTest: { example: string; expected: string };
  components: Array<{ kind: ComponentKind; name: string; purpose: string; draft?: string }>;
  routing: {
    tier: Tier;
    reasons: string[];
    hardStops: string[];
    referralTo?: "ERP team" | "vCIO" | "Technical team" | "Onboarding";
    provisional: boolean;
  };
  recipeMatch?: { recipeId: string; fit: "exact" | "close" | "none" };
  confidence: Record<string, Confidence>;
  openQuestions: string[];
  neededBy?: string;
}
