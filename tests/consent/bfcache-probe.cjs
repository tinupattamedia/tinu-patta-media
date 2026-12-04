// F13 (review ChatGPT 7388093276): probe back/forward cache (bfcache) lintas browser. TIDAK pernah "lulus" otomatis:
// hasil hanya "terverifikasi" bila pageshow.persisted === true benar-benar teramati, selain itu "belum terverifikasi".
//   BROWSERS=chromium,firefox,webkit HEADED=1 node tests/consent/bfcache-probe.cjs
// Langkah per browser: (1) probe halaman trivial; (2) skenario OSC: rilis lama (OLD_REF) + granted lama di "/",
// navigasi ke /robots.txt, deploy rilis baru, Back → catat persisted, versi kode, gtm.js di dataLayer, percobaan GTM.
// Jaringan eksternal: chromium → gagal-DNS (--host-resolver-rules), firefox → network.dns.forceResolve ke 127.0.0.1
// (koneksi ke port 443 lokal gagal), webkit → tidak ada opsi DNS, jadi page.route dipakai (dapat memengaruhi bfcache;
// dicatat). GTM asli tidak pernah dimuat.
// Catatan: tanpa bfcache pun, Back/Forward memakai cache HTTP "prefer cache" (mengabaikan max-age), sehingga HTML &
// consent.js LAMA dapat dijalankan ulang setelah deploy bila cache belum diperbarui oleh kunjungan lain.
const http = require('http'), fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const pw = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const OLD_REF = process.env.OLD_REF || 'e0d1640';
const BROWSERS = (process.env.BROWSERS || 'chromium').split(',');
const HEADED = process.env.HEADED === '1';
const PAGES = ['index.html', 'consent.js'];
const OLD = Object.fromEntries(PAGES.map(p => [p, execFileSync('git', ['show', `${OLD_REF}:${p}`], { cwd: ROOT })]));
let mode = 'old';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
  if (p === 'a.html' || p === 'b.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(`<!doctype html><title>${p}</title><p>${p}</p>`); }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let b;
  if (PAGES.includes(p)) b = mode === 'old' ? OLD[p] : fs.readFileSync(path.join(ROOT, p));
  else { const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } b = fs.readFileSync(f); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }); res.end(b);
});
const granted = `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`;
const watch = `addEventListener('pageshow',e=>{window.__ps=(window.__ps||[]).concat(e.persisted)});`;

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const results = [];
  for (const name of BROWSERS) {
    const r = { browser: name, headed: HEADED };
    let browser;
    try {
      const opts = { headless: !HEADED };
      if (name === 'chromium') opts.args = ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'];
      if (name === 'firefox') opts.firefoxUserPrefs = { 'network.dns.forceResolve': '127.0.0.1' };
      browser = await pw[name].launch(opts);
      r.version = browser.version();
    } catch (e) { r.error = 'tidak dapat diluncurkan: ' + String(e).slice(0, 160); r.status = 'BELUM TERVERIFIKASI (browser tidak tersedia)'; results.push(r); console.log(JSON.stringify(r)); continue; }
    try {
      // 1. Probe trivial
      {
        const ctx = await browser.newContext(); await ctx.addInitScript(watch);
        const p = await ctx.newPage();
        await p.goto(base + 'a.html'); await p.evaluate(() => { window.__m = 1; });
        await p.goto(base + 'b.html'); await p.goBack(); await p.waitForTimeout(300);
        r.trivial = { restored: await p.evaluate(() => window.__m === 1), pageshowPersisted: await p.evaluate(() => window.__ps) };
        await ctx.close();
      }
      // 2. Skenario OSC
      {
        mode = 'old';
        const ctx = await browser.newContext({ locale: 'id-ID' }); await ctx.addInitScript(granted); await ctx.addInitScript(watch);
        const gtm = [];
        if (name === 'webkit') {
          r.note = 'webkit: page.route dipakai untuk memblokir eksternal (dapat menonaktifkan bfcache)';
          await ctx.route('**/*', q => { const u = q.request().url(); if (u.startsWith(base)) return q.continue(); if (/googletagmanager/.test(u)) gtm.push({ t: 'route', u }); return q.abort(); });
        }
        const p = await ctx.newPage();
        p.on('request', q => { if (/googletagmanager\.com\/gtm\.js/.test(q.url())) gtm.push({ phase: mode, u: q.url() }); });
        await p.goto(base, { waitUntil: 'load' }); await p.waitForTimeout(500);
        await p.evaluate(() => { window.__m = 1; });
        const before = gtm.length;
        await p.goto(base + 'robots.txt'); mode = 'new';
        await p.goBack({ waitUntil: 'load' }); await p.waitForTimeout(800);
        r.osc = {
          gtmAttemptsOldLoad: before,
          restoredFromBfcache: await p.evaluate(() => window.__m === 1),
          pageshowPersisted: await p.evaluate(() => window.__ps),
          codeAfterBack: await p.evaluate(() => window.OSCConsent && window.OSCConsent.suspended ? 'BARU' : 'LAMA'),
          gtmInDataLayerAfterBack: await p.evaluate(() => (window.dataLayer || []).some(e => e && e.event === 'gtm.js')),
          gtmAttemptsAfterBack: gtm.length - before
        };
        await ctx.close();
      }
      r.status = (r.trivial.pageshowPersisted || []).includes(true) || (r.osc.pageshowPersisted || []).includes(true) ? 'terverifikasi (bfcache aktif)' : 'BELUM TERVERIFIKASI (bfcache tidak aktif di lingkungan ini)';
    } catch (e) { r.error = String(e).slice(0, 200); r.status = 'BELUM TERVERIFIKASI (error)'; }
    await browser.close();
    results.push(r);
    console.log(JSON.stringify(r));
  }
  server.close();
  if (process.env.REPORT_OUT) fs.writeFileSync(process.env.REPORT_OUT, JSON.stringify(results, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
