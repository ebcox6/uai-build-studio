import type { StudioDraft } from "../../schema/draft";

// Finds systems people name in their typed answers, even when they ticked a different box.
export interface Detected { name: string; read: string; }

const SYSTEMS: Array<[RegExp, string, string]> = [
  [/\bgmail\b/i, "Gmail", "gmail.read"],
  [/\bgoogle\s+(docs?|sheets?|drive|workspace)\b/i, "Google Docs, Sheets or Drive", "google.files.read"],
  [/\bklaviyo\b/i, "Klaviyo", "klaviyo.read"],
  [/\bmailchimp\b/i, "Mailchimp", "email_marketing.read"],
  [/\bhubspot\b/i, "HubSpot", "crm.read"],
  [/\bsalesforce\b/i, "Salesforce", "crm.read"],
  [/\binstagram\b/i, "Instagram", "social.read"],
  [/\bfacebook\b/i, "Facebook", "social.read"],
  [/\byoutube\b/i, "YouTube", "social.read"],
  [/(?<!email )\bThreads\b/, "Threads", "social.read"],
  [/\btik\s?tok\b/i, "TikTok", "social.read"],
  [/\blinkedin\b/i, "LinkedIn", "social.read"],
  [/\bquickbooks\b/i, "QuickBooks", "accounting.read"],
  [/\bshopify\b/i, "Shopify", "commerce.read"],
];

export function answerCorpus(d: StudioDraft): string {
  const parts: string[] = [];
  for (const a of Object.values(d.answers)) {
    if (typeof a === "string") parts.push(a);
    else if (Array.isArray(a)) parts.push(...a);
    else parts.push(...Object.values(a));
  }
  parts.push(...Object.values(d.branches), ...Object.values(d.followUps));
  return parts.join("\n");
}

export function detectSystems(d: StudioDraft): Detected[] {
  const t = answerCorpus(d);
  return SYSTEMS.filter(([re]) => re.test(t)).map(([, name, read]) => ({ name, read }));
}
