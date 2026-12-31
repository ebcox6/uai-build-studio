import type { StudioDraft } from "../../schema/draft";

// Pure: returns a draft whose working copy for one step holds the given unsaved inputs.
// Called synchronously from input change handlers, so the latest copy is never behind the screen.
// Returns the same object when there is no step key (nothing to store).
export function applyWorking(draft: StudioDraft, key: string, w: Record<string, unknown>): StudioDraft {
  if (!key) return draft;
  return { ...draft, working: { ...(draft.working ?? {}), [key]: w } };
}
