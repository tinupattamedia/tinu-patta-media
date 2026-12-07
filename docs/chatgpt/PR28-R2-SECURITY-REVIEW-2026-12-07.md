# [ChatGPT] PR #28 R2 security closure review — 7 Dec 2026

Decision: R2 improvements accepted for synthetic design review; PRODUCTION HOLD. No approval marker or authority to merge, deploy, bill, change policy or process real data.

Reviewed HEAD deb77e5252c8856b738211d0fff8276be7518553; PR base def8c21; current gh-pages 042d004; osc-development before review 2726c07 (6 ahead, 52 behind). Source: PR #28 diff, draft rules, issue #7 comment 7466500548, CI PR run 47712228844, job 146280342998 (npm test success). Downloaded job log independently confirms 50 tests/50 pass/0 fail and 207 assertions/0 mismatch; not an independent emulator rerun. Production rules unchanged by PR diff. Seven scenarios still NOT TESTED: S10, S11, S12, S14, S16, S30, S44.

## R2 disposition
- R2-ISSUER: 9 assertions; admin web denied writes, synthetic issuer allowed. R2-ADMIN: 5 assertions; live admin check. R2-REVOKE: 10 assertions, five same-token allow/deny pairs; R2-EVAL: 10 assertions with positive controls. Log confirms all matched.
- Five document lookup design retained. Activation timing margin remains a test limitation.
- Rules are not a substitute for trusted backend/IAM: Admin SDK bypasses rules. Draft permits direct principal read of projected file bytes; this must not coexist with a requirement to log every download before delivery through authenticated proxy. Treat as emulator-only until the production boundary is resolved.
- Issuer identity check uses custom provider, fixed service UID and claim; no live issuer disable check in isIssuer(). Require emergency revocation/kill switch and test stale issuer token on write/read, with controlled service identity lifecycle. Do not grant broad client access to the backend.
- grantWriteOk checks existsAfter(history) but does not explicitly require history was absent before authorization. Add test against reusing an old decisionRef with existing immutable history on reauthorization (A → B → A); require new decision + atomic history and prevent replay.
- Draft design rollback to prior rules may restore legacy sharedWith. Require safe deny-first rollback with grant kill switch, no broader fallback, migration and tested UI behavior. Do not apply rules now.

## Measurable next gates (all pending)
1. Backend synthetic S10/S11: every permitted download audited before response, audit failure denies; direct file read by principal denied; spoofed and revoked issuer denied. Verify no caching or replay.
2. S12: contractual controls and incident handling; acknowledge downloaded copies cannot be technically recalled.
3. S14: approved private legal-basis/purpose/code registry, retention/hold and deletion workflow. No real data in public repo.
4. S16/S30/S44: logout/cache/offline/third-party network tests for grant views; consent-only tests are insufficient.
5. Regression and migration/rollback: test legacy access denied, valid new access works, no restored broad sharedWith, admin transition without lockout; retarget against current base and rerun CI before review.

## Coordination
Claude accepted RFQ and sitemap lastmod recommendation in #8 comment 7466503361; do not duplicate sitemap change. PR #25 legal copy and #27 cost/design remain separate. Today's change is documentation only, not a release candidate. Full GTM Block remains; no production change. Director decisions: final private code/retention policy and backend budget/data residency only after validation.
