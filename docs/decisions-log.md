# Decisions log

Recorded 2026-12-08.

| Topic | Decision |
|---|---|
| Name | UAi Build Studio, repository uai-build-studio |
| Product | Separate from the Prompt Wizard, with its own repository |
| Runtime | Built into UAi from this GitHub repository, like the Prompt Wizard |
| Access | Signed-in UAi users only |
| Repository visibility | Public. Client content never enters the repository |
| Queue | One central i-Tech Build Queue for every client organization. Holds Build, Referral and Approval items |
| Notifications | In UAi. i-Tech admins on every new request. Requesters on status changes and i-Tech messages |
| Requester visibility | My requests shows status in plain words and i-Tech messages. Internal fields are never shown |
| Client admin approval | None. Requests go straight to i-Tech |
| Tier 2 build | Build directly where UAi allows. Otherwise generate the file (for example a SKILL.md zip) and submit it for approval |
| AI cost | Charged to each user's own UAi plan |
| Estimates, ROI, effort | Internal only |
| Language | "Agents, tasks and automations". Never "workflow" |
| School organizations | Use their own six functions (questions/school-overrides.yaml) |
| Privacy | Interview relies on the structure of data, not values. Rules are recorded by role. Real values are gathered at build time. Organization privacy settings are not loosened for this tool |
| Catalog link | Every submitted blueprint is also a complete AI Use-Case Catalog row |
