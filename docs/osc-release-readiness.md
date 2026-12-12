# OSC website release readiness

Development review checklist — 2026-11-29. This document is not a production deployment authorization.

## Acceptance gates

- Confirm HTTPS and redirects for the canonical hostname; verify email DNS independently before any DNS changes.
- Validate robots.txt, XML sitemap and canonical URLs; include only approved public pages in the sitemap.
- Confirm bilingual service descriptions against current business permissions before publishing.
- Verify every navigation destination and social link, including mobile layouts and keyboard navigation.
- Before enabling any candidate or staff portal for real use, require independently verified server-side authentication, authorization, secure data handling, retention controls and privacy notice. Test with synthetic data only. A noindex directive is not an access control.
- Keep candidate records, credentials and private operational information out of public repositories. Review changes for accidental disclosure before committing.
- Verify analytics consent and data minimization; measure traffic only from authorized analytics access.
- Preserve approved logo and visual identity. Review development changes against the production branch before any release.

## Baseline and measurable checks

Public homepage, robots.txt and sitemap.xml were reachable over HTTPS on 2026-11-29. Sitemap contained one public URL. Homepage canonical and description were present. These checks do not establish uptime, security certification, search indexing or email availability.

Release target: all eight acceptance gates reviewed, zero unresolved critical security or privacy findings, and all intended public URLs returning successful responses. Record evidence in an access-controlled review system, not in this public repository.

No production deployment, DNS change or real personal-data test is part of this review.

## Read-only release isolation checkpoint — 2026-12-12

- Observed production HEAD `250bedf70ce8e7fcec6f77c1e0e75b203c1674e4`, development HEAD before this documentation update `f3a033df1e50364a0c7197ecbd96244474b7fdd8`. Compare reported development 10 ahead / 65 behind; do not merge the whole branch into production.
- Static production-source checks: robots declares the canonical sitemap; sitemap lists only homepage and shore-based page. Both HTML heads have canonical HTTPS URLs and a single versioned consent.js reference, with no direct external GTM script src detected by the static check. This does not prove runtime network isolation. Shore-based sitemap lastmod remains 2026-12-01; follow-up is already owned by Claude under issue #8; avoid a competing change.
- Homepage description and OG description still refer to placement of seafarers. Require a legal/permissions copy review before a separately scoped SEO update; do not infer license coverage from the current public text or change approved shore-based copy. No change to claims in this documentation commit.
- Production verification run [48892208501](https://github.com/tinupattamedia/tinu-patta-media/actions/runs/48892208501): consent job success; old-tab-longrun and bfcache-probe skipped. This is not a full lifecycle acceptance. Issue #6 records the measurement gap from 5 December 2026 05:04 WITA; GA4 is partial until separately authorized reactivation. No event or tag changes.
- Direct HTTP checks on homepage, shore-based, robots and sitemap were inaccessible from the review environment; no independent current TLS, redirects, uptime, or link traversal claim. Source checks only. PR #32 mock closure and release gates remain separate; production hold remains in force.

Next measurable gate: isolate approved metadata-only changes into a new review package based on current production, verify exact diff, link/canonical checks, no direct analytics loads and legal copy acceptance. This note is not an approval or deploy instruction.
