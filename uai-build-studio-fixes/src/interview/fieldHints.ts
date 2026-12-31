// Suggests the details a build might look at, from the sources picked and words used in earlier answers.
const BY_SOURCE: Record<string, string[]> = {
  "Outlook email": ["Sender", "Subject", "Date received", "Message text", "Attachments"],
  Calendar: ["Event title", "Date and time", "Location", "Attendees", "Event description"],
  "OneDrive or SharePoint files": ["File name", "Document title", "Headings or sections", "Tables", "Last updated"],
  Teams: ["Channel", "Who posted", "Message text", "Date posted"],
  ConnectWise: ["Ticket number", "Client", "Status", "Priority", "Assigned to", "Due date"],
  Acumatica: ["Customer or vendor", "Document number", "Amount", "Due date", "Status"],
  "Files I upload": ["File name", "Headings or sections", "Tables", "Dates", "Names"],
  "Text I paste in chat": ["Names", "Dates", "Amounts", "Key facts", "Notes or comments"],
  "The web": ["Page title", "Web address", "Publish date", "Key facts"],
};

const BY_WORD: Array<[RegExp, string[]]> = [
  [/invoice|payment|bill|overdue|receivable/i, ["Customer", "Invoice number", "Amount", "Due date", "Days overdue"]],
  [/ticket|\bsla\b|support/i, ["Ticket number", "Client", "Status", "Priority", "Last update"]],
  [/order|shipment|delivery/i, ["Order number", "Customer", "Items", "Ship date", "Tracking number"]],
  [/post|social|comment|instagram|facebook|youtube|linkedin|tiktok/i, ["Post text", "Comments", "Platform", "Date posted", "Likes or views"]],
  [/newsletter|email list|subscriber|klaviyo|mailchimp/i, ["Subscriber name", "Email subject", "Reply text", "Open rate"]],
  [/quote|estimate|\bbid\b/i, ["Customer", "Items or scope", "Quantities", "Prices", "Past job number"]],
  [/policy|handbook|procedure|guide/i, ["Policy name", "Section", "Effective date", "Question asked"]],
  [/student|class|grade|parent|famil/i, ["Class or group", "Grade level", "Date", "Teacher"]],
];

export function suggestFields(sources: string[], text: string): string[] {
  const out: string[] = [];
  const add = (xs: string[]) => xs.forEach((x) => { if (!out.includes(x)) out.push(x); });
  BY_WORD.forEach(([re, xs]) => { if (re.test(text)) add(xs); });
  sources.forEach((s) => add(BY_SOURCE[s] ?? []));
  if (!out.length) add(["Names", "Dates", "Amounts", "Status", "Notes or comments"]);
  return out.slice(0, 12);
}
