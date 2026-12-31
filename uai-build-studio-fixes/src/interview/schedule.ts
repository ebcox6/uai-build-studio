// Dropdown choices for the "On a schedule" follow-up question.

export const SCHEDULE_DAYS: string[] = [
  "Every weekday (Monday to Friday)",
  "Every day",
  "Every Monday",
  "Every Tuesday",
  "Every Wednesday",
  "Every Thursday",
  "Every Friday",
  "Every Saturday",
  "Every Sunday",
  "Monday, Wednesday and Friday",
  "Tuesday and Thursday",
  "First weekday of each month",
  "Last weekday of each month",
];

export const SCHEDULE_TIMES: string[] = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = i % 2 ? "30" : "00";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${h < 12 ? "AM" : "PM"}`;
});

export interface Zone {
  label: string;
  iana: string[];
}

export const TIMEZONES: Zone[] = [
  { label: "Eastern Time (ET)", iana: ["America/New_York", "America/Detroit", "America/Toronto", "America/Indiana/Indianapolis", "America/Kentucky/Louisville"] },
  { label: "Central Time (CT)", iana: ["America/Chicago", "America/Winnipeg", "America/Indiana/Knox", "America/Menominee"] },
  { label: "Mountain Time (MT)", iana: ["America/Denver", "America/Boise", "America/Edmonton"] },
  { label: "Arizona (MST, no daylight saving)", iana: ["America/Phoenix"] },
  { label: "Pacific Time (PT)", iana: ["America/Los_Angeles", "America/Vancouver"] },
  { label: "Alaska Time (AKT)", iana: ["America/Anchorage", "America/Juneau"] },
  { label: "Hawaii Time (HT)", iana: ["Pacific/Honolulu"] },
];

// Picks the user's time zone from their browser, or Eastern if it is not in the list.
export function defaultTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const hit = TIMEZONES.find((z) => z.iana.includes(tz));
    if (hit) return hit.label;
  } catch {
    // Fall through to the default.
  }
  return TIMEZONES[0].label;
}

export function formatSchedule(days: string, time: string, zone: string): string {
  return `${days} at ${time}, ${zone}`;
}

// Reads a saved answer back into its three parts. Older free-text answers return empty parts.
export function parseSchedule(s: string): { days?: string; time?: string; timezone?: string } {
  if (!s) return {};
  const days = [...SCHEDULE_DAYS].sort((a, b) => b.length - a.length).find((d) => s.startsWith(d));
  const time = SCHEDULE_TIMES.find((t) => s.includes(` at ${t},`));
  const timezone = TIMEZONES.find((z) => s.endsWith(z.label))?.label;
  return { days, time, timezone };
}

// Reads the time and zone a person wrote in their goal, e.g. "Every Monday at 9 a.m. Eastern" or "2:30 pm CT".
// Returns only what it can match exactly to the dropdown choices; anything else is left out so the default stays.
// Words match in any case; abbreviations must be upper case so "et al." is not read as Eastern.
const ZONE_PATTERNS: { label: string; words: RegExp; abbr: RegExp }[] = [
  { label: "Eastern Time (ET)", words: /\beastern\b/i, abbr: /\b(?:ET|EST|EDT)\b/ },
  { label: "Central Time (CT)", words: /\bcentral\b/i, abbr: /\b(?:CT|CST|CDT)\b/ },
  { label: "Arizona (MST, no daylight saving)", words: /\barizona\b/i, abbr: /(?!)/ },
  { label: "Mountain Time (MT)", words: /\bmountain\b/i, abbr: /\b(?:MT|MST|MDT)\b/ },
  { label: "Pacific Time (PT)", words: /\bpacific\b/i, abbr: /\b(?:PT|PST|PDT)\b/ },
  { label: "Alaska Time (AKT)", words: /\balaska\b/i, abbr: /\b(?:AKT|AKST|AKDT)\b/ },
  { label: "Hawaii Time (HT)", words: /\bhawaii\b/i, abbr: /\b(?:HT|HST)\b/ },
];

export function parseGoalTime(goal: string): string | undefined {
  if (!goal) return undefined;
  if (/\bnoon\b/i.test(goal)) return "12:00 PM";
  if (/\bmidnight\b/i.test(goal)) return "12:00 AM";
  const m = goal.match(/(?<![\d:.])(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![a-z])/i);
  if (!m) return undefined;
  const mm = m[2] ?? "00";
  const t = `${Number(m[1])}:${mm} ${m[3].toLowerCase().startsWith("p") ? "PM" : "AM"}`;
  return SCHEDULE_TIMES.includes(t) ? t : undefined;
}

export function parseGoalZone(goal: string): string | undefined {
  if (!goal) return undefined;
  let best: { label: string; at: number } | undefined;
  for (const z of ZONE_PATTERNS) {
    for (const rx of [z.words, z.abbr]) {
      const hit = rx.exec(goal);
      if (hit && (!best || hit.index < best.at)) best = { label: z.label, at: hit.index };
    }
  }
  return best?.label;
}

// The schedule prefill: a saved answer wins, then what the goal states, then the defaults (8:00 AM, the user's zone).
export function schedulePrefill(storedText: string, goal: string): { days: string; time: string; timezone: string } {
  const stored = parseSchedule(storedText);
  return {
    days: stored.days ?? "",
    time: stored.time ?? parseGoalTime(goal) ?? "8:00 AM",
    timezone: stored.timezone ?? parseGoalZone(goal) ?? defaultTimezone(),
  };
}
