# Release blockers that the repository cannot clear

These depend on the UnifiedAI platform. A repository change, a mock adapter or the public demo cannot mark them done.
Each one needs evidence from an authorized staging workspace.

| Blocker | Owner | Status | Evidence required |
|---|---|---|---|
| Governance approval enforced at the trusted host before real HR, student or health data is used (F2) | UnifiedAI platform | Open | A pending-review request is refused creation or activation by the host, including direct API calls |
| Durable queue acceptance behind every production receipt (F6) | UnifiedAI platform; i-Tech queue owner | Open | A real request ID that appears in the i-Tech queue; no receipt when the queue refuses it |
| Notification status reported separately from acceptance (F6) | UnifiedAI platform | Open | Delivered, failed and unknown notification states visible to Build Studio |
| Build now: create, verify and open the exact saved prompt (BN-01 to BN-10) | UnifiedAI platform; Build Studio | Open, feature off | All MVP acceptance tests pass in staging. Until then `FEATURES.buildNow` stays `false` |
| Working-draft storage isolated by account and workspace (F5) | UnifiedAI platform | Open | A draft never appears for another account or workspace |

Policy decision for i-Tech: `FEATURES.sanitizedStarterWhenReviewPending` is `true`, so a sample-data starter is offered while a review is pending. Set it to `false` if policy does not allow that.
