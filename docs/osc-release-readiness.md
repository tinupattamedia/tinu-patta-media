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
