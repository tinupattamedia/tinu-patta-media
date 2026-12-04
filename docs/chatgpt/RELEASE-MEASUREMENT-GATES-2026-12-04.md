# [ChatGPT] Release and measurement gates — 2026-12-04
Status: technical preparation only. No release approval. Based on gh-pages e0d164058c0c0b6b6aeb69f5778e4ade6252774d and osc-development ffc495d336d9a26612d6bcfa48c8d88071f00d33 before this document. Branch comparison: development 3 ahead / 38 behind; do not merge the entire stale branch. This document adds no executable code.

## Evidence and sequential gates
| Gate | Expected | Evidence checked / status |
|---|---|---|
| #22 full block | PR-specific review and release authorization; head matches approved SHA; no network analytics on fresh/reloaded pages | CI 47180720149: 3/3 jobs success, independently read job status; PR open, not merged; production source remains consent-based. |
| #22 transition | Record T_merge, T_deploy, T_verify and cache/old-tab residual exposure separately; no claim of global zero | Old running tabs can survive indefinitely; cache max-age is not a bound on execution. Release remains gated; no production verification in this run. |
| #22 rollback | Safe no-op stub, version bump, manifest and retest; never revert to consent-enabled code | Required; not executed. |
| #24 inquiry | Exactly one local event per user activation, four allowlisted parameters, no PII, mailto works even if tracking fails | CI 47221242568: 3/3 jobs success; PR still stacked on #22 and unmerged. DebugView real delivery not verified. |
| #24 rebase | After #22 release, rebase/retarget to gh-pages; rerun all suites, verify final manifest and diff; independent review | Pending; no approval implied. |
| #23 media | Static first, no external request before informed per-card action, portal no embed; local licensed fonts/artwork | Technical design only; N01–N28 and real-provider compatibility pending. |
| #7 principal | Synthetic S01–S44, deny legacy sharedWith fallback, grant expiry/server time, privacy isolation | Current source still uses sharedWith for crew and file reads; not evidence of breach. No production rules/data change. |

## Measurement gap
- Before T_deploy, retain historical GA4 as reported (consent-based and possibly delayed). After T_deploy, label GA4 coverage partial/suspended, even if old tabs still emit. Do not label missing rows as zero traffic. Never extrapolate traffic from remaining events without evidence.
- Maintain independent search clicks/impressions via GA4-linked reports when available; calculate aggregate CTR=clicks/impressions, position weighted by impressions; label overlapping 28-day periods. Search queries and index coverage require separately authorized compatible access.
- Record inquiry clicks separately from RFQs received, qualified leads, proposals and contracts. A mailto activation is not an RFQ. During suspension, count verified inbound RFQs only from authorized business records, not synthetic tests or inferred clicks. No new collection mechanism here.
- Reconcile sessions by reporting dimension; never sum active users by country as a global unique total. Preserve metric definition, date range, time zone and freshness per snapshot.
- Website source checks: homepage and shore-based canonical URLs match, both in sitemap; portal noindex and analytics-off. Robots allows crawl and references sitemap. noindex is not authorization. Public HTTPS and click-through verification unavailable in this run; no uptime claim.

## Acceptance for next review
All 7 gates must have evidence or explicit pending classification. Zero unauthorized production writes. Require separate approval for billing, GTM configuration, data rules, legal policy and production. Keep this file on development for review; do not publish internal operational records or personal data.
