// Feature switches. Change these only with i-Tech approval.
export const FEATURES: { buildNow: boolean; sanitizedStarterWhenReviewPending: boolean } = {
  // Build now and the older "Build it for me" stay off until UAi proves it can create,
  // verify and open the exact saved prompt in an authorized test workspace (BN-01 to BN-10).
  buildNow: false,
  // While a governance review is pending, offer a starter for made-up or de-identified data only.
  // Set to false if i-Tech policy does not allow even that.
  sanitizedStarterWhenReviewPending: true,
};

// Demo copy: wording that promises i-Tech action must not appear when nothing reaches i-Tech.
export const DEMO_NOTICE = "Demo: saved in this browser only. Nothing was sent to i-Tech, and no one will follow up.";
export function demoLine(text: string): string {
  return text
    .replace("The i-Tech team will confirm.", "Not confirmed in this demo.")
    .replace("The i-Tech team will help decide.", "Nothing is sent to i-Tech in this demo, so decide with what you have now.")
    .replace("The i-Tech team will review this design.", "No one reviews a demo design.")
    .replace("The i-Tech team reviews it after you send the request.", "Nothing is sent to i-Tech in this demo, so no one reviews it.");
}

// Mirrors src/host.ts: local development and the public demo run without a real UAi host.
export function isDemoEnv(userId?: string): boolean {
  const env = import.meta.env;
  return !!env.DEV || env.VITE_DEMO_MODE === "true" || userId === "u-demo";
}
