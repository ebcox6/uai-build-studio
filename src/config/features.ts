// Feature switches. Change these only with i-Tech approval.
export const FEATURES: { buildNow: boolean; sanitizedStarterWhenReviewPending: boolean } = {
  // Build now and the older "Build it for me" stay off until UAi proves it can create,
  // verify and open the exact saved prompt in an authorized test workspace (BN-01 to BN-10).
  buildNow: false,
  // While a governance review is pending, offer a starter for made-up or de-identified data only.
  // Set to false if i-Tech policy does not allow even that.
  sanitizedStarterWhenReviewPending: true,
};

// Mirrors src/host.ts: local development and the public demo run without a real UAi host.
export function isDemoEnv(userId?: string): boolean {
  const env = import.meta.env;
  return !!env.DEV || env.VITE_DEMO_MODE === "true" || userId === "u-demo";
}
