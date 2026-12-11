import { parse } from "yaml";
import bankRaw from "../../questions/question-bank.yaml?raw";
import schoolRaw from "../../questions/school-overrides.yaml?raw";
import { BUSINESS_EXAMPLES } from "../data/examples";
import { BUSINESS_FUNCTIONS } from "../data/functions";
import { RECIPES } from "../results/recipes";

type OrgType = "business" | "school";
type OrgList = string[] | Partial<Record<OrgType, string[]>>;
type InputKind = "choice" | "multi_choice" | "text" | "text_per_source" | "text_or_upload" | "structured" | "date" | "fields_pick";
export type VagueRule = string[] | { steps_less_than: number };
export type Depth = "light" | "standard" | "deep";

interface RawQuestion {
  id: string; section: string; prompt: string; help?: string; input: InputKind;
  options?: OrgList; options_from?: unknown; examples?: OrgList; fields?: string[];
  destination_options?: string[]; required?: boolean; vague_if?: VagueRule;
  follow_up?: string; branches?: Record<string, string>; note?: string;
  step_starters?: string[]; field_options?: Record<string, string[]>; branch_inputs?: Record<string, string>;
  depth?: Depth; recommend?: string; allow_other?: boolean; coach?: string[]; coach_join?: "steps" | "sentences";
  placeholder?: string;
}

export interface Question {
  id: string; section: string; prompt: string; help?: string; input: InputKind;
  options: string[]; examples: string[]; fields: string[]; destinationOptions: string[];
  required: boolean; vagueIf?: VagueRule; followUp?: string; branches: Record<string, string>; note?: string;
  stepStarters: string[]; fieldOptions: Record<string, string[]>; branchInputs: Record<string, string>;
  depth: Depth; recommend?: string; allowOther: boolean; coach: string[]; coachJoin: "steps" | "sentences";
  placeholder?: string;
}

interface SchoolOverrides {
  functions: string[];
  overrides?: Record<string, Partial<RawQuestion>>;
  examples_by_function?: Record<string, string[]>;
}

const bank = parse(bankRaw) as {
  questions: RawQuestion[];
  checkpoints_after?: string[];
  technical_section?: Array<{ id: string; prompt: string }>;
  after_submit?: { message?: string };
};
const school = parse(schoolRaw) as SchoolOverrides;

export const CHECKPOINTS: string[] = bank.checkpoints_after ?? [];
export const TECHNICAL: Array<{ id: string; prompt: string }> = bank.technical_section ?? [];
export const AFTER_SUBMIT: string = bank.after_submit?.message ?? "Your request is in. Track it any time under My requests.";

export const SECTION_LABELS: Record<string, string> = {
  start: "Getting started", outcome: "The outcome", today: "How it works today", trigger: "When it runs",
  inputs: "Where the information comes from", process: "What should happen", output: "What comes out",
  actions: "What it can change", review: "Who stays involved", sensitivity: "Sensitive information",
  value: "How often", success: "What success looks like",
};

export const QUESTION_LABELS: Record<string, string> = {
  q00: "Area of work", q01: "Request", q02: "Outcome", q03: "How it works today", q04: "When it runs",
  q05: "Sources", q06: "Which items", q07: "What should happen", q08: "Details it looks at",
  q09: "Output", q10: "What it can change", q11: "Human involvement", q12: "Sensitive information",
  q13: "How often", q14: "A good result", q15: "Needed by",
};

function pick(v: OrgList | undefined, org: OrgType): string[] {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  return v[org] ?? v.business ?? [];
}

export function loadQuestions(org: OrgType): Question[] {
  return bank.questions.map((raw) => {
    const q: RawQuestion = org === "school" ? { ...raw, ...(school.overrides?.[raw.id] ?? {}) } : raw;
    const options = q.options_from ? (org === "school" ? school.functions : [...BUSINESS_FUNCTIONS]) : pick(q.options, org);
    return {
      id: q.id, section: q.section, prompt: q.prompt, help: q.help, input: q.input, options,
      examples: pick(q.examples, org), fields: q.fields ?? [], destinationOptions: q.destination_options ?? [],
      required: q.required !== false, vagueIf: q.vague_if, followUp: q.follow_up, branches: q.branches ?? {}, note: q.note,
      stepStarters: q.step_starters ?? [], fieldOptions: q.field_options ?? {}, branchInputs: q.branch_inputs ?? {},
      depth: q.depth ?? "light", recommend: q.recommend, allowOther: q.allow_other === true,
      coach: q.coach ?? [], coachJoin: q.coach_join ?? "sentences", placeholder: q.placeholder,
    };
  });
}

// Always up to three examples: ideas for the chosen area first, then the question's own examples.
export function examplesFor(q: Question, org: OrgType, fn?: string): string[] {
  let list: string[] = [];
  if (q.id === "q01" && fn) {
    list = org === "school"
      ? school.examples_by_function?.[fn] ?? []
      : BUSINESS_EXAMPLES[fn] ?? RECIPES.filter((r) => r.function === fn && r.expected_tier !== "R").map((r) => r.title);
  }
  return Array.from(new Set([...list, ...q.examples])).slice(0, 3);
}
