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
