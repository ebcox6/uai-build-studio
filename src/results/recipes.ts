import { parse } from "yaml";
import recipesRaw from "../../patterns/recipes.yaml?raw";
import type { BuildType, ComponentKind, HumanInTheLoop, Tier } from "../../schema/blueprint";

export interface Recipe {
  id: string; title: string; function: string; type: BuildType; human_in_the_loop?: HumanInTheLoop;
  needs_in_place_first?: string[]; industries?: string[]; components?: ComponentKind[];
  expected_tier: Tier; referral_to?: string; raises_tier?: string[]; provisional?: boolean;
}
export interface RecipeMatch { recipe: Recipe; fit: "exact" | "close"; }

const raw = (parse(recipesRaw) as { recipes?: Recipe[] }).recipes ?? [];

export const RECIPES: Recipe[] = raw.map((r) => ({
  ...r,
  expected_tier: (String(r.expected_tier) === "R" ? "R" : Number(r.expected_tier)) as Tier,
}));

const STOP = new Set(["the", "and", "for", "from", "with", "into", "each", "every", "my", "our", "your",
  "to", "of", "in", "on", "or", "before", "by", "that", "this", "all", "any"]);

function words(s: string): Set<string> {
  return new Set(s.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

export function matchRecipe(task: string | undefined, fn: string | undefined): RecipeMatch | null {
  if (!task || !task.trim()) return null;
  const t = task.trim().toLowerCase();
  const exact = RECIPES.find((r) => r.title.toLowerCase() === t);
  if (exact) return { recipe: exact, fit: "exact" };
  const taskWords = words(task);
  let best: { recipe: Recipe; score: number } | null = null;
  for (const r of RECIPES) {
    const titleWords = Array.from(words(r.title));
    if (!titleWords.length) continue;
    const shared = titleWords.filter((w) => taskWords.has(w)).length;
    const score = shared / titleWords.length + (r.function === fn ? 0.2 : 0);
    if (!best || score > best.score) best = { recipe: r, score };
  }
  return best && best.score >= 0.6 ? { recipe: best.recipe, fit: "close" } : null;
}
