// F05/F06 (review ChatGPT 7378905031): pemeriksaan PRODUKSI read-only — header cache, versi consent.js, dan
// percobaan jaringan GTM/GA4 — TANPA memuat GTM asli.
//   node tests/consent/prod-check.cjs                       → hanya laporan (exit 0)
//   EXPECT=release EXPECT_V=20261203 node tests/consent/prod-check.cjs   → pemicu darurat: exit 1 bila gagal
// Hanya GET ke osc-crew.com. Di browser, SEMUA permintaan non-osc-crew.com dicatat lalu DIBLOKIR (GTM tidak pernah dimuat).
// Pengunjung disimulasikan dengan persetujuan "granted" lama (kasus terburuk). Tanpa data pribadi, tanpa login.
const fs = require('fs');
const HOST = process.env.PROD_HOST || 'https://osc-crew.com';
const EXPECT = process.env.EXPECT === 'release';
const EXPECT_V = process.env.EXPECT_V || '20261203';
const PAGES = ['/', '/shore-based/', '/portal/'];
const HDR = ['cache-control', 'etag', 'last-modified', 'age', 'expires', 'x-cache', 'x-cache-hits', 'x-served-by', 'via', 'x-github-request-id', 'content-type'];
const out = { checkedAt: new Date().toISOString(), host: HOST, expect: EXPECT ? `release v=${EXPECT_V}` : 'report-only', resources: {}, network: {}, failures: [] };
const failIf = (c, m) => { if (c) out.failures.push(m); };

(async () => {
  const get = async p => {
    const r = await fetch(HOST + p, { redirect: 'manual', headers: { 'User-Agent': 'OSC-prod-check/1 (read-only)' } });
    const text = await r.text();
    out.resources[p] = { status: r.status, headers: Object.fromEntries(HDR.filter(h => r.headers.get(h) !== null).map(h => [h, r.headers.get(h)])) };
    return text;
  };
  for (const p of PAGES) {
    const html = await get(p);
    const refs = [...html.matchAll(/<script[^>]+src="(\/consent\.js[^"]*)"/g)].map(m => m[1]);
    out.resources[p].consentRefs = refs;
    out.resources[p].mentionsGTM = /googletagmanager\.com/.test(html);
    if (EXPECT) {
      failIf(!refs.includes(`/consent.js?v=${EXPECT_V}`), `${p}: HTML tidak merujuk /consent.js?v=${EXPECT_V} (${refs})`);
      failIf(out.resources[p].mentionsGTM, `${p}: HTML menyebut googletagmanager.com`);
    }
  }
  for (const p of ['/consent.js', `/consent.js?v=${EXPECT_V}`]) {
    const js = await get(p);
    out.resources[p].suspended = /ANALYTICS_SUSPENDED = true/.test(js);
    out.resources[p].stub = /STUB ROLLBACK AMAN/.test(js);
    out.resources[p].hasGtmLoader = /googletagmanager\.com\/gtm\.js/.test(js);
    if (EXPECT) failIf(!(out.resources[p].suspended || out.resources[p].stub), `${p}: bukan versi blokir/stub`);
  }

  // Percobaan jaringan di browser (GTM diblokir sebelum keluar)
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { out.network.skipped = 'playwright tidak tersedia'; }
  if (chromium) {
    const browser = await chromium.launch();
    const origin = new URL(HOST).origin;
    for (const p of PAGES) {
      const ctx = await browser.newContext({ locale: 'id-ID' });
      await ctx.addInitScript(`try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`);
      const ext = new Set(), analytics = [];
      await ctx.route('**/*', r => {
        const u = r.request().url();
        if (u.startsWith(origin)) return r.continue();
        const x = new URL(u); ext.add(x.host);
        if (/googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net/.test(x.host)) analytics.push(x.host + x.pathname);
        return r.abort();
      });
      const page = await ctx.newPage();
      await page.goto(HOST + p, { waitUntil: 'load' }); await page.waitForTimeout(1500);
      out.network[p] = { analyticsAttemptsBlocked: analytics, externalHostsBlocked: [...ext].sort(), suspendedFlag: await page.evaluate(() => !!(window.OSCConsent && window.OSCConsent.suspended)) };
      if (EXPECT) failIf(analytics.length > 0, `${p}: percobaan GTM/GA4 terdeteksi (diblokir oleh pemeriksa): ${analytics}`);
      await ctx.close();
    }
    await browser.close();
  }
  if (process.env.PROD_OUT) fs.writeFileSync(process.env.PROD_OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  if (EXPECT && out.failures.length) { console.log('PEMICU DARURAT: ' + out.failures.length + ' kegagalan'); process.exit(1); }
  console.log(EXPECT ? 'Produksi sesuai rilis.' : 'Mode laporan (tanpa asersi).');
})().catch(e => { console.error(e); process.exit(EXPECT ? 2 : 0); });
