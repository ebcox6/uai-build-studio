// Turns the "how often" dropdown answers into numbers for the internal hours-per-year estimate.
const ESTIMATES: Record<string, number> = {
  "Less than once a week": 0.5,
  "About once a week": 1,
  "2 to 3 times a week": 2.5,
  "About once a day": 5,
  "Several times a day": 15,
  "Under 5 minutes": 3,
  "5 to 15 minutes": 10,
  "15 to 30 minutes": 22,
  "30 minutes to 1 hour": 45,
  "1 to 2 hours": 90,
  "More than 2 hours": 150,
  "Just me": 1,
  "2 to 3 people": 2.5,
  "4 to 10 people": 7,
  "More than 10 people": 15,
  "Not sure": 0,
};

// Dropdown answers use the table. Typed answers and older numeric answers use the first number found.
export function estimate(v?: string): number {
  if (!v) return 0;
  if (v in ESTIMATES) return ESTIMATES[v];
  const m = v.match(/\d+(\.\d+)?/);
  const x = m ? Number(m[0]) : 0;
  return Number.isFinite(x) && x > 0 ? x : 0;
}
