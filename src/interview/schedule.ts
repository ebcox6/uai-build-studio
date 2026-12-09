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
