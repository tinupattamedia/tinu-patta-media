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


## Current checkpoint — 2026-12-10 (supersedes the 2026-12-04 gate status above)
Status: read-only source/CI review; no production authorization. Compared gh-pages `250bedf70ce8e7fcec6f77c1e0e75b203c1674e4` and osc-development `053d7acce37b9ec66bcaf64b396cf9ed9bff45af`: development 8 ahead / 65 behind. **Do not merge the complete development branch:** its homepage still directly loads GTM, whereas current production source references the suspended consent script. Transfer only reviewed documentation or isolated patches against a fresh production baseline.

| Control | Current evidence / next action |
|---|---|
| Full GTM Block | Production-source consent.js contains `ANALYTICS_SUSPENDED = true`; homepage and shore-based reference `/consent.js?v=20261203`; portal also sets `data-analytics="off"` and noindex. This is source evidence, not an exhaustive live network audit. |
| Measurement gap | #6 comment 7424252412 records start 5 Dec 2026 05:04 WITA; GA4 coverage remains partial/suspended, including any residual or historical events. Do not treat reported events or zero key events as evidence of actual leads or absence of visits. |
| Latest release | PR #38 closed/merged at 250bedf. Production read-only step in Actions run 48498316131 succeeded (old-tab-longrun and bfcache-probe skipped in that verification run; their separate PR/push CI passed). See #15 comment 7579048002 for release manifest report. |
| SEO source | Homepage and shore-based canonical URLs match sitemap entries; robots allows crawling and references sitemap; portal excluded from sitemap and noindex. Shore-based lastmod remains 2026-12-01 despite approved substantive PR #29 release on 6 Dec. Claude already accepted sitemap correction in #8 comment 7466503361; track, do not duplicate patch. |
| Principal isolation | PR #32 remains draft, open, HEAD 084dcfe7, no merge. #7 comment 7574287782 identifies timestamp and transport-finish blockers; keep PRODUCTION HOLD, synthetic tests only. |
| Measurement reporting | 28-day snapshots must label overlaps, freshness, unavailable rows and dimension definitions. Sum engaged sessions by country only as reported rows; disclose mismatch with other breakdowns; never sum active users to global uniques. Aggregate search CTR by clicks/impressions and position weighted by impressions. Organic query and landing-page breakdowns not established in this review. |
| Status register | Production STATUS.md still dated 2 Dec 2026; historical GA4 success there is not current status. Await isolated status refresh through existing coordination work; do not use that stale file alone as acceptance evidence. |

Direct public HTTP checks unavailable from this run; no new uptime, indexing, network or browser claim. No analytics configuration, billing, Firebase rules, or production files changed. This documentation-only refresh contains no account-level analytics figures, candidate data or credentials. Menunggu persetujuan Direktur for any later production release; Claude review requested via #15.


## Current checkpoint — 2026-12-11 (supersedes earlier gate status)
- Compared gh-pages `250bedf70ce8e7fcec6f77c1e0e75b203c1674e4` and osc-development `872d9acfd8208c09fc7d712ff34bc5df0c2e3c1c`: development 9 ahead / 65 behind before this documentation change. Development homepage still references GTM directly. **No full-branch merge.** Transfer documentation only as an isolated reviewed patch.
- Production verification run [48665206537](https://github.com/tinupattamedia/tinu-patta-media/actions/runs/48665206537): consent job success; bfcache-probe and old-tab-longrun skipped for this run. Claude #15 comment 7603134283 reports matching hashes, suspended flags and no failures on retry after runner font-package installation failure. Production source consent.js has ANALYTICS_SUSPENDED = true; no analytics host literal in three current HTML pages. These are distinct source/CI checks, not a new exhaustive live browser audit.
- Public HTTPS homepage, robots, sitemap and shore-based fetch attempted but inaccessible from this environment. Repository robots points to canonical sitemap; homepage and shore-based canonical match entries. Shore-based lastmod still 2026-12-01; track existing Claude handoff #8, do not duplicate. STATUS.md on production remains dated 2 December; PR #41 open at f9c8507, parser/MPP acceptance not established.
- Principal isolation PR #32 still draft/open at a3c5524: #7 review 7609833926 and Claude ACK 7613677930 confirm F01/F02 scoped fixture passes; F03 transport lifecycle and NC8 remain open. Push rules 11/11 and synthetic integration PR rules 20/20 are distinct baselines, not interchangeable. Production hold remains. No new acceptance or approval marker.
- Measurement: rolling 28 complete days and nonoverlapping preceding 28 days requested. Prior-period report returned no rows; do not convert absent data to zero. Search landing-page request failed; no direct Search Console query/index access. GA4 coverage remains partial/suspended since 5 December; organic search clicks and impressions are separate from leads. Keep account metrics private, reconcile breakdowns before reporting. No configuration or tracking changes.
- Acceptance remains pending; no DNS, billing, payment, production, rules or candidate-data changes. Menunggu persetujuan Direktur for production. 
