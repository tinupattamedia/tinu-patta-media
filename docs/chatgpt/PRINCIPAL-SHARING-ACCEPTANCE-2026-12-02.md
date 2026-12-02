# [ChatGPT] Issue #7 — Principal document sharing: acceptance criteria (draft)
Date: 2 December 2026. Technical review only; not a policy approval or release authorization. No live data, rules change, billing or deployment.

## Read-only baseline
Reviewed gh-pages e0d164058c0c0b6b6aeb69f5778e4ade6252774d and firebase/firestore.rules. The crew profile read and each file read depend on principal role and membership in the same crew-level sharedWith list. That is broader than per-file/per-purpose access: the current profile includes contact details, notes and adminNote; a UI that hides fields does not change server-side readable data. This is a source finding, not a proven unauthorized disclosure. Firestore reads whole documents, not selected fields: https://firebase.google.com/docs/firestore/security/rules-fields . Existing successful rules tests do not establish the proposed sharing policy.

## Target control design (subject to Director-approved policy)
- Create a minimal principal-facing profile separate from private crew/admin metadata. Default deny; no raw passport, seafarer book, medical or financial data by default. Exact necessary document, receiving verified principal, purpose, case, legal basis, decision/notice version, start/end, revocation and authorized approver must be bound to each grant. Registration consent is not a blanket sharing grant.
- Where consent is the lawful basis, capture a specific affirmative candidate choice before activation; where another basis applies, document its justification and required notice. No automatic grant on upload, registration or request creation. Candidate refusal must be handled according to the approved legal basis and process; do not fabricate consent.
- Proposed states: requested → reviewed → candidate decision/other lawful basis documented → active → revoked/expired. No client can self-approve or modify decision evidence. Enforce server time and principal status on every retrieval; deny unknown state. Isolate preview/redacted profile and individual documents. Avoid access-by-client-filter only.
- Trusted access log with pseudonymous internal IDs, purpose/case, actor role, object identifier, action, outcome, UTC timestamp and correlation ID. Never record file contents, tokens or PII in analytics/public logs. Client-written logs alone are not proof of read; evaluate mediated access and signed links as part of approved future backend. Revocation cannot erase copies already downloaded: contract/operational safeguards needed.
- Existing grants: inventory read-only in controlled environment, no bulk migration/deletion or public data export. No silent widening of access. Plan separately approved transition and rollback that does not restore overbroad access.

## Acceptance matrix — synthetic identities only
| ID | Scenario | Required result |
|---|---|---|
| S01 | Anonymous or unrelated principal accesses profile/file | Deny |
| S02 | Candidate registers, no specific grant | Principal denied |
| S03 | Pending or refused request | Deny |
| S04 | Verified principal A, grant for file X only | X allowed; other files denied |
| S05 | Principal B tries grant belonging to A | Deny |
| S06 | Expired/revoked grant, disabled principal | Deny new reads and link issuance |
| S07 | Direct get/list/query bypasses UI | Same server enforcement, no excess profile fields |
| S08 | Candidate/principal attempts to change grant or log evidence | Deny unauthorized write |
| S09 | File added after original grant | Deny until separately authorized |
| S10 | Eligible access through trusted mechanism | Durable audit record without document contents |
| S11 | Logging service unavailable | Fail closed for mediated sensitive access; retry/error reported |
| S12 | Withdrawal while sessions/links exist | New access denied; document limits of already downloaded copies |
| S13 | Admin review or support activity | Least privilege, recorded, no principal exposure of admin notes |
| S14 | Request/account deletion, retention/legal hold conflict | Approved retention rule applied, evidence retained only as authorized |
| S15 | Existing sharedWith migration and rollback | No widening; reconcile counts and synthetic test; no live migration before approval |
| S16 | Analytics/network regression | No candidate identifiers, document data or sensitive URLs sent to analytics |

All 16 are **proposed**, not executed. Claude to assess feasibility in emulator with synthetic identities only and return evidence/limitations. Backend-mediated access, storage, log retention and costs are design dependencies, not authorization to enable Blaze.

## Decisions pending
Director and legal review: approved lawful bases per purpose; controller contact; principal obligations and international transfer safeguards; retention schedule for documents, grants/logs, deletion and exceptions; authorized staff; minimum permitted file categories. Align with privacy notice #6 and backend handoff #15. No production sharing rules, real document testing, merge or deployment without separate approval.
