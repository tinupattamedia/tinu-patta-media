// Pemeriksaan PRODUKSI read-only + pemicu darurat (issue #6, PR #22; review ChatGPT F05/F06/F09–F11).
//   node tests/consent/prod-check.cjs                                  → laporan saja (exit 0, tanpa asersi)
//   EXPECT=release EXPECT_V=20261203 node tests/consent/prod-check.cjs → mode rilis, FAIL-CLOSED (exit 1 bila ada
//                                                                        kegagalan, bukti tidak lengkap, atau error)
// Mode rilis mewajibkan, untuk /, /shore-based/, /portal/, /consent.js, /consent.js?v=<V>:
//   HTTP 200 tanpa redirect; origin respons == origin yang diharapkan (perbandingan eksak); Content-Type sesuai;
//   SHA-256 konten == manifest rilis yang disetujui (docs/claude/release/manifest-<V>.json atau MANIFEST=...);
//   HTML: tepat satu <script src="/consent.js?v=<V>">, tanpa googletagmanager.com.
// Lalu di browser (Playwright WAJIB; service worker DIBLOKIR agar jaringan teramati langsung — sw.js produksi hanya
// meneruskan navigasi ke jaringan, jadi pemblokiran tidak mengubah perilaku yang diuji; batasan: pemeriksa tidak
// mewakili pengunjung yang SW lamanya sudah terpasang): pengunjung dengan persetujuan "granted" lama (kasus terburuk),
// SEMUA permintaan non-origin dicatat lalu DIBLOKIR (GTM asli tidak pernah dimuat). Wajib per halaman: navigasi 200,
// tanpa error JS, window.OSCConsent.suspended === true, 0 percobaan GTM/GA4.
// Pemicu darurat yang gagal BUKAN izin otomatis untuk deploy rollback (lihat docs/claude/ROLLBACK-PR22.md §2).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..', '..');
const HOST = process.env.PROD_HOST || 'https://osc-crew.com';
const ORIGIN = new URL(HOST).origin;
const EXPECT = process.env.EXPECT === 'release';
const V = process.env.EXPECT_V || '20261203';
// RELEASE_ID: id manifest rilis bila HTML berubah tanpa consent.js berubah (?v tetap V). Default = V (perilaku PR #22).
const RID = process.env.RELEASE_ID || V;
const MANIFEST = process.env.MANIFEST || path.join(ROOT, 'docs/claude/release', `manifest-${RID}.json`);
const PAGES = { '/': 'index.html', '/shore-based/': 'shore-based/index.html', '/portal/': 'portal/index.html' };
const JS = { '/consent.js': 'consent.js', [`/consent.js?v=${V}`]: 'consent.js' };
const HDR = ['cache-control', 'etag', 'last-modified', 'age', 'expires', 'x-cache', 'x-cache-hits', 'x-served-by', 'via', 'content-type', 'location'];
const ANALYTICS = /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com)$/;
const out = { checkedAt: new Date().toISOString(), host: HOST, mode: EXPECT ? `release v=${V}${RID !== V ? ` id=${RID}` : ''}` : 'report-only', manifest: null, resources: {}, network: {}, failures: [] };
const fail = m => out.failures.push(m);

async function main() {
  let manifest = null;
  if (EXPECT) {
    try { manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); out.manifest = { path: path.relative(ROOT, MANIFEST), version: manifest.version }; }
    catch (e) { fail(`manifest tidak terbaca: ${MANIFEST}`); }
    if (manifest && manifest.version !== RID) fail(`versi manifest ${manifest.version} ≠ ${RID}`);
  }
  const get = async (p, kind) => {
    const r = await fetch(HOST + p, { redirect: 'manual', headers: { 'User-Agent': 'OSC-prod-check/2 (read-only)' } });
    const buf = Buffer.from(await r.arrayBuffer());
    const ct = r.headers.get('content-type') || '';
    const rec = out.resources[p] = {
      status: r.status, url: r.url, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      headers: Object.fromEntries(HDR.filter(h => r.headers.get(h) !== null).map(h => [h, r.headers.get(h)]))
    };
    if (EXPECT) {
      if (r.status !== 200) fail(`${p}: HTTP ${r.status} (wajib 200, redirect ditolak)`);
      if (new URL(r.url).origin !== ORIGIN) fail(`${p}: origin respons ${new URL(r.url).origin} ≠ ${ORIGIN}`);
      if (kind === 'html' && !/^text\/html\b/i.test(ct)) fail(`${p}: Content-Type ${ct} (wajib text/html)`);
      if (kind === 'js' && !/^(application|text)\/javascript\b/i.test(ct)) fail(`${p}: Content-Type ${ct} (wajib javascript)`);
      const want = manifest && manifest.files && manifest.files[kind === 'js' ? JS[p] : PAGES[p]];
      if (!want) fail(`${p}: tidak ada di manifest`);
      else if (rec.sha256 !== want) fail(`${p}: SHA-256 ${rec.sha256.slice(0, 12)}… ≠ manifest ${want.slice(0, 12)}…`);
    }
    return buf.toString('utf8');
  };
  for (const p of Object.keys(PAGES)) {
    const html = await get(p, 'html');
    const refs = [...html.matchAll(/<script[^>]+src="([^"]*consent\.js[^"]*)"/g)].map(m => m[1]);
    Object.assign(out.resources[p], { consentRefs: refs, mentionsGTM: /googletagmanager\.com/.test(html) });
    if (EXPECT) {
      if (refs.length !== 1 || refs[0] !== `/consent.js?v=${V}`) fail(`${p}: referensi consent.js ${JSON.stringify(refs)} ≠ ["/consent.js?v=${V}"]`);
      if (out.resources[p].mentionsGTM) fail(`${p}: HTML menyebut googletagmanager.com`);
    }
  }
  for (const p of Object.keys(JS)) {
    const js = await get(p, 'js');
    Object.assign(out.resources[p], { suspended: /ANALYTICS_SUSPENDED = true/.test(js), stub: /STUB ROLLBACK AMAN/.test(js), hasGtmLoader: /googletagmanager\.com\/gtm\.js/.test(js) });
  }

  // Bukti jaringan di browser — wajib di mode rilis
  let chromium = null;
  if (!process.env.PROD_CHECK_NO_PLAYWRIGHT) { try { ({ chromium } = require('playwright')); } catch (e) {} }
  if (!chromium) { out.network.unavailable = 'playwright tidak tersedia'; if (EXPECT) fail('Playwright tidak tersedia — bukti jaringan tidak lengkap'); return; }
  let browser;
  try { browser = await chromium.launch(process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {}); }
  catch (e) { out.network.unavailable = 'browser gagal diluncurkan: ' + String(e).slice(0, 200); if (EXPECT) fail('browser gagal diluncurkan — bukti jaringan tidak lengkap'); return; }
  try {
    for (const p of Object.keys(PAGES)) {
      const ev = { complete: false, analyticsAttemptsBlocked: [], externalHostsBlocked: [], pageErrors: [] };
      out.network[p] = ev;
      const ctx = await browser.newContext({ locale: 'id-ID', serviceWorkers: 'block' });
      try {
        await ctx.addInitScript(`try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`);
        const ext = new Set();
        await ctx.route('**/*', r => {
          const x = new URL(r.request().url());
          if (x.origin === ORIGIN) return r.continue();
          ext.add(x.host);
          if (ANALYTICS.test(x.hostname)) ev.analyticsAttemptsBlocked.push(x.host + x.pathname);
          return r.abort();
        });
        const page = await ctx.newPage();
        page.on('pageerror', e => ev.pageErrors.push(String(e).slice(0, 200)));
        const resp = await page.goto(HOST + p, { waitUntil: 'load', timeout: 20000 });
        ev.navStatus = resp ? resp.status() : null;
        await page.waitForTimeout(1500);
        ev.suspendedFlag = await page.evaluate(() => window.OSCConsent ? window.OSCConsent.suspended : '(OSCConsent tidak ada)');
        ev.consentVersion = await page.evaluate(() => window.OSCConsent ? window.OSCConsent.version : null);
        ev.externalHostsBlocked = [...ext].sort();
        ev.complete = true;
      } catch (e) { ev.error = String(e).slice(0, 200); }
      await ctx.close();
      if (EXPECT) {
        if (!ev.complete) fail(`${p}: bukti jaringan tidak lengkap (${ev.error})`);
        else {
          if (ev.navStatus !== 200) fail(`${p}: navigasi browser HTTP ${ev.navStatus}`);
          if (ev.pageErrors.length) fail(`${p}: error JS ${ev.pageErrors.join(' | ')}`);
          if (ev.suspendedFlag !== true) fail(`${p}: OSCConsent.suspended = ${JSON.stringify(ev.suspendedFlag)} (wajib true)`);
          if (ev.analyticsAttemptsBlocked.length) fail(`${p}: percobaan GTM/GA4 (diblokir pemeriksa): ${ev.analyticsAttemptsBlocked.join(', ')}`);
        }
      }
    }
  } finally { await browser.close(); }
}

main().then(() => {
  if (EXPECT && Object.keys(out.network).filter(k => k in PAGES && out.network[k].complete).length !== 3 && !out.failures.length) fail('bukti jaringan tidak lengkap');
}).catch(e => { out.fatal = String(e).slice(0, 300); if (EXPECT) fail('error pemeriksa: ' + out.fatal); })
  .finally(() => {
    if (process.env.PROD_OUT) fs.writeFileSync(process.env.PROD_OUT, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
    if (EXPECT) {
      if (out.failures.length) { console.log(`PEMICU DARURAT: ${out.failures.length} kegagalan — produksi TIDAK sesuai rilis yang disetujui`); process.exit(1); }
      console.log('Produksi sesuai manifest rilis.'); process.exit(0);
    }
    console.log('Mode laporan (tanpa asersi).'); process.exit(0);
  });
