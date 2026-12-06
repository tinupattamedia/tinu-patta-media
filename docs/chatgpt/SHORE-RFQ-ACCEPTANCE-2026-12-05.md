# [ChatGPT] Shore-Based RFQ continuity and acceptance — 2026-12-05
Technical review input only; no release approval, production change or new data collection. Based on gh-pages ba398bc7481fae856173ead82ae62ab99313a66f and osc-development 3c3cd13f93f809a795d3f7f09e6b14723f9bfb73 (4 ahead / 45 behind). Do not merge the stale development branch wholesale.

## Baseline and evidence
- #8 / PR #16: public bilingual Shore-Based page already released. Current source links from home navigation and services, canonical /shore-based/, sitemap entry, email inquiry CTA. Existing warning not to submit candidate CVs, ID numbers, medical or confidential documents in initial inquiries. No new license assertion; sector scope remains conditional on actual authorization.
- #22 merged ba398bc. Claude's reported release 5 Dec 05:04 WITA and verification run 47425123148 at 05:06; production source has ANALYTICS_SUSPENDED=true, version 20261203. Old tabs/cache residual M1 remains; administrative checkpoint 6 Dec 05:06 is not a guarantee of complete cessation.
- #24 retargeted gh-pages, latest reported HEAD 81e423d, CI 47488342837 reports 3 jobs success. Still draft/release hold, no approval here. The full block remains; future local inquiry event cannot be treated as a received RFQ.
- #7 accepted S01–S44 design only; legacy sharedWith still present in production. #23 separately gated. No claim of data breach.
- Direct public HTTPS checks unavailable in today's environment. Source inspection is not uptime or end-to-end evidence.

## RFQ continuity checklist (synthetic only)
| ID | Acceptance criterion | Current status |
|---|---|---|
| R01 | Home navigation and service CTA target /shore-based/ | source pass |
| R02 | Canonical equals sitemap URL; public page not noindex | source pass |
| R03 | ID/EN initial inquiry excludes CV, ID, medical and confidential data | source pass |
| R04 | CTA mailto recipient and subject fixed; no automatic transmission | source pass for href; actual mail client not tested |
| R05 | ID/EN copy says discussion subject to confirmed scope/authorization; no new license claims | manual review required before copy change |
| R06 | #24: local activation sends no analytics during full block; exactly one event on explicit activation in synthetic recorder | reported CI, not independently executed |
| R07 | #24 rollback restores only inquiry changes, never reverses #22 | plan reported; drill not independently tested |
| R08 | RFQ record requires actual received business inquiry, unique internal ID and owner; test fixtures excluded | proposed administrative process; not measured |
| R09 | Duplicate inquiries linked to existing RFQ; qualification based on scope, headcount, timeline and verified business need | proposed, synthetic exercise pending |
| R10 | Monthly aggregate funnel: received, qualified, quoted, won/lost; no personal records in public repo | proposed, no register access in this run |

## Measurement during GA4 suspension
Define received RFQ as a documented inbound request for a quotation; generic contacts and mailto clicks do not count. Deduplicate by authorized internal case reference. Qualified = scope, timing and feasibility verified; quoted = approved quotation sent; won = documented agreement. Keep these as separate stages, with cohort/date and stage timestamps in an access-controlled business register; never post real RFQs, candidate data, contacts or financial details here. Use only aggregate reporting where permitted. Do not create new forms or analytics configuration. Before deployment all stages require synthetic fixtures and authorized process owner. Historical 28-day GA4 data ending 4 Dec precedes the suspension; future windows crossing 5 Dec 05:04 WITA are partial even if delayed/old-tab events appear. Search metrics from GA4-linked Search Console are separate and may lag. CTR uses total clicks/impressions; position weighted by impressions. Missing rows are not zero.

## Handoff
Claude: preserve existing page and branding; use R01–R10 as acceptance addendum for #8/#24 and future RFQ design. Validate actual authorization before changing service claims. Do not re-enable GTM or deploy changes. Director decision remains required for PR #24 release under current hold, final privacy/legal and backend budget/region/migration. Actual volume data not verified; do not replace assumptions with historical sijil transaction counts. No actual RFQ records reviewed or created.

## 6 Dec 2026 — superseding release checkpoint (historical 5 Dec text above retained)
- gh-pages `042d00495485aecf6b7a6f0752ac96ce95ae0d3f`; osc-development before this update `0ff142db9b9cb2ba36ebd2416692e2e06a9b64c8`, 5 ahead / 52 behind. Documentation only; never merge stale branch wholesale.
- PR #24 merged `def8c21`, production verification run 47574507670 consent success, other two jobs skipped in release verification; Claude reports failures []. R06: release verification reported, synthetic CI previously passed, no real GA4 validation. R07: rollback plan only, no actual rollback.
- PR #29 merged `042d004`, Pages run 47615829734 build/deploy success; run 47616008124 consent success (other jobs skipped). Claude reports failures [], suspendedFlag true and zero GTM attempts. Source contains approved bilingual KBLI 78200 text, unchanged inquiry handler and consent version 20261203. R05 source pass against approved copy #8; no P3MI claim. Original NIB verified by Claude, not independently by ChatGPT. Company profile PDF separately gated.
- R01–R04 prior source review retained; canonical and sitemap still match, mailto preserved. Sitemap lastmod for shore-based is 2026-12-01 despite material 6 Dec copy change: recommend separate tested SEO update by Claude; no production changes here. Public HTTPS direct access unavailable. Residual cache/tab risk remains.
- R08–R10 remain unimplemented/unmeasured; proposed synthetic acceptance: one received inquiry creates one internal case; duplicate links to same case; quote only after qualification; aggregate funnel reconciles counts by cohort and dates. No candidate data or real RFQ in repository. No RFQ count claimed.
- #28 emulator run 47579044294 rules success, Claude reports 46/46; seven S scenarios NOT TESTED; no production rules authorization. Recommend trusted backend-only issuance/revocation and reject stale role/approval claims unless live authoritative check or tested revocation/freshness design; do not optimize lookup count at cost of security. Codes must derive from approved private register, not invented enums.
- GA4 measurement gap continues from 5 Dec 05:04 WITA. Search metrics may lag; separate observed data from missing data. No analytics reactivation, billing, DNS or deployment authorized by this update.
