# Host contract

Build Studio runs inside UAi and talks to it only through host/adapter.ts. This page lists what UAi must provide. It is the hand-off for whoever maintains the UAi integration.

## Status key

- Exists: documented for UAi saved artifacts. Needs confirming for pages loaded from GitHub.
- New: needs platform work.
- Unknown: not documented anywhere we could find.

## Functions

| Function | Purpose | Status |
|---|---|---|
| getUser | Requester name, email, organization, organization type (business or school), org admin and i-Tech admin flags | New |
| complete | AI calls for the interview, vagueness checks, blueprint updates and playback | Exists |
| listConnectedApps | Live Connected chip for each system the user names | Exists |
| saveDraft, loadDraft | Stop and resume an interview | Exists (personal storage) |
| submitRequest | Write Build, Referral and Approval items to the central queue | New |
| listMyRequests, replyToRequest | My requests view and replies to i-Tech messages | New |
| listRequests, updateRequest, addComment | i-Tech admin Build Queue view | New |
| createComponent | Create a skill, vault, project or scheduled task for the user | Unknown |
| submitSkillForApproval | Place a generated SKILL.md zip in the queue as an Approval item | New |

## Rules the platform must enforce

1. submitRequest stores every item in one queue across all organizations.
2. Requesters can read only their own items. listMyRequests returns the requester view and never the internal block or history. Filtering happens on the server. toRequesterView in schema/queue-item.ts is a reference only.
3. listRequests, updateRequest and internal comments work only for i-Tech admins.
4. Notifications fire on the server: i-Tech admins when a request is submitted, and the requester when status changes or i-Tech posts a message. The app never sends notifications itself.
5. AI calls are charged to the signed-in user's plan.

## Asks for the platform team

1. A cross-organization Build Queue store with the access rules above.
2. In-UAi notifications for i-Tech admins and requesters.
3. Component creation. If not possible, the SKILL.md approval route covers skills.
4. Confirm whether pages loaded from GitHub receive the same AI, identity and connected-app access as saved artifacts, and how the adapter is provided (proposed: window.uaiBuildStudioHost).
