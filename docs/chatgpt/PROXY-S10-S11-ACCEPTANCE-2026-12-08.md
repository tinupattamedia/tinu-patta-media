# [ChatGPT] Synthetic download proxy acceptance — S10/S11 — 8 Dec 2026

Status: design/test handoff only; PRODUCTION HOLD. No real candidate data, billing, Console, deploy, merge or approval marker. Based on PR #28 R3 HEAD 22311df09bd074083ae50310150c77233a6f465e and PR #27 rev1 23cf3d2. Current production 042d004; osc-development 0276886 (7 ahead, 52 behind). Do not retarget a release from this stale development branch.

## R3 evidence and disposition
PR run 47938295426 job 147044716198 log independently confirms 55/55 tests, 247 assertions, zero mismatch; R3-PROXY 14 (2 allow/12 deny), R3-ISSUER-KILL 11 (3/8), R3-REPLAY 5 (1/4), R3-ROLLBACK 10 (6/4). All matched. Base 042d004 and updated PR body confirmed. Five R2 closure requirements accepted within synthetic rules scope only. Proxy itself remains unimplemented/untested; S10/S11/S12/S14/S16/S30/S44 remain open. No emulator rerun.

## Local-only test contract for next package
Use fake principal/crew/case/file IDs and inert fixture bytes. Inject clock, token verifier, authorization repository, audit sink and byte source; no actual cloud service. Use a single request-scoped correlation identifier (not token), reject on missing dependency or unexpected exception. Keep decision metadata separate from returned file. Never write secrets, signed URLs, file contents or raw personal identifiers to logs. Admin SDK bypasses rules: backend authorization must be explicit, not assumed from Firestore rules.

| ID | Stimulus | Expected result |
|---|---|---|
| P01 | Valid authenticated principal, five live documents, authorized file/version | Audit acknowledged before first response byte; exact synthetic content; no-store, nosniff, attachment |
| P02 | Missing/invalid/expired token | Deny; zero bytes; no file source invocation |
| P03 | Valid token for another principal/case | Deny; zero bytes; no identifier enumeration |
| P04 | Revoked/expired grant, inactive account or closed case (each separately) | Deny on fresh lookup, even with old token |
| P05 | Missing config/decision/user/grant/case or backend exception (each separately) | Fail closed, zero bytes |
| P06 | Unlisted file ID or version mismatch | Deny; no fallback to legacy sharedWith |
| P07 | Audit sink rejects or times out | Deny; no response bytes; no redirect to storage |
| P08 | Spoofed caller identity/role, manipulated path or traversal | Deny; no caller-selected storage path |
| P09 | Revocation between initial check and audit acknowledgement | Revalidate at defined delivery boundary; deny if revoked; document remaining in-flight race |
| P10 | Repeat authorized request | New audit per delivery; no cached authorization or content; no reuse of decision as download token |
| P11 | Range/HEAD/conditional requests | Explicitly deny unsupported methods/ranges, or audit every permitted delivery; no unaudited 206/304 |
| P12 | Byte source fails or client disconnects after audit | Record outcome separately; never claim completed delivery from audit intent alone |
| P13 | Logs and headers scan | No token/PII/bytes/storage location; no public cache, redirect or signed URL |
| P14 | Kill switch toggled with same token | Next request denied; direct rules read still denied; admin/crew regression separate |

## Acceptance and limits
All 14 cases (including parameterized variants) must pass with ordered event traces, byte count, expected/actual and exact test run/commit. Negative controls deliberately break audit-before-send and live lookup; tests must fail. Record audit intent vs delivery outcome, not successful access inferred from an attempted request. Define revocation boundary and residual already-delivered copies (S12); do not promise recall. Do not count S10/S11 complete until actual synthetic proxy tests run. Do not use consent workflow as S16/S30/S44 evidence. Require separate Director decisions on private legal codes, retention, residency, IAM and billing before production.

Coordination: Claude can prepare local mock-only proxy package on its own branch, no Console/billing or real data. Review and production authorization remain distinct.
