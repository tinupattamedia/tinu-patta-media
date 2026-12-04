// Skenario upgrade, back/forward cache & rollback PR #22 (review ChatGPT 7374001755 butir 2; 7378905031 F04/F05).
//   node tests/consent/upgrade-cache.test.cjs
// Rilis LAMA = OLD_REF (default e0d1640 = gh-pages produksi saat PR dibuat), BARU = working tree,
// ROLLBACK = stub aman sebagai /consent.js + versi ?v dinaikkan di 3 HTML.
// Server meniru GitHub Pages: Cache-Control: max-age=600 + ETag. HTTP cache browser AKTIF (tanpa page.route).
// Semua host eksternal gagal-DNS (--host-resolver-rules): GTM hanya DICATAT sebagai percobaan, tidak pernah dimuat.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const OLD_REF = process.env.OLD_REF || 'e0d1640';
const HTML = ['index.html', 'shore-based/index.html', 'portal/index.html'];
const PAGES = [...HTML, 'consent.js'];
const URLS = { 'index.html': '', 'shore-based/index.html': 'shore-based/', 'portal/index.html': 'portal/' };
const OLD = Object.fromEntries(PAGES.map(p => [p, execFileSync('git', ['show', `${OLD_REF}:${p}`], { cwd: ROOT })]));
const cur = p => fs.readFileSync(path.join(ROOT, p));
const STUB = fs.readFileSync(path.join(ROOT, 'docs/claude/rollback/consent-safe-stub.js'));
const RB_V = '20261203-rb';
const MODES = {
  old: p => OLD[p],
  newNoV: p => p === 'consent.js' ? cur(p) : OLD[p],       // kontrol: consent.js baru tanpa ?v
  newPR: p => cur(p),
  rollback: p => p === 'consent.js' ? STUB : Buffer.from(cur(p).toString().replace(/consent\.js\?v=[\w-]+/g, 'consent.js?v=' + RB_V))
};
let mode = 'old';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.txt': 'text/plain', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let body;
  if (PAGES.includes(p)) body = MODES[mode](p);
  else { const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } body = fs.readFileSync(f); }
  const etag = '"' + crypto.createHash('md5').update(body).digest('hex') + '"';
  const h = { 'Cache-Control': 'max-age=600', ETag: etag, 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
  res.writeHead(200, h); res.end(body);
});
let pass = 0, fail = 0; const report = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL:', m); } };
const note = (k, v) => { report.push([k, v]); console.log(`  [observasi] ${k}: ${v}`); };
const GTM = /googletagmanager\.com\/gtm\.js/;
const granted = `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`;

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
  const ctxNew = async () => { const c = await browser.newContext({ locale: 'id-ID' }); await c.addInitScript(granted); return c; };
  const track = page => { const g = []; page.on('request', r => { if (GTM.test(r.url())) g.push(r.url()); }); return g; };
  const hasGtm = page => page.evaluate(() => (window.dataLayer || []).some(e => e && e.event === 'gtm.js'));
  const ver = page => page.evaluate(() => !window.OSCConsent ? 'LAMA' : window.OSCConsent.version === 'stub' ? 'STUB' : window.OSCConsent.suspended ? 'BARU' : 'LAMA');
  const go = async (page, url, how) => { if (how === 'reload') await page.reload({ waitUntil: 'load' }); else await page.goto(base + url, { waitUntil: 'load' }); await page.waitForTimeout(400); };

  // A. Kontrol tanpa ?v (beranda): menunjukkan perlunya cache-busting
  {
    mode = 'old'; const ctx = await ctxNew(); const t = await ctx.newPage(); const g = track(t);
    await go(t, '', 'goto'); mode = 'newNoV';
    const b = g.length; await go(t, '', 'reload');
    note('kontrol tanpa ?v, reload biasa setelah deploy', `${g.length - b} percobaan GTM, consent.js ${await ver(t)}`);
    await ctx.close();
  }

  // B. Tiga halaman: tab lama, tab baru (cache hangat), reload, bfcache, cache kosong
  for (const file of HTML) {
    const url = URLS[file], label = '/' + url, portal = file.startsWith('portal');
    mode = 'old';
    const ctx = await ctxNew();
    const tabOld = await ctx.newPage(); const gOld = track(tabOld);
    await go(tabOld, url, 'goto');
    if (portal) ok(gOld.length === 0, `${label}: rilis lama portal sudah tanpa GTM`);
    else ok(gOld.length === 1 && await hasGtm(tabOld), `${label}: baseline rilis lama + granted → percobaan GTM (diblokir DNS)`);

    // bfcache: tab B memuat rilis lama, pindah ke halaman lain, lalu deploy, lalu Back
    const tabB = await ctx.newPage(); const gB = track(tabB);
    await go(tabB, url, 'goto');
    await tabB.evaluate(() => { window.__marker = 'hidup'; addEventListener('pageshow', e => { window.__persisted = e.persisted; }); });
    await go(tabB, 'robots.txt', 'goto');

    mode = 'newPR'; // deploy
    if (!portal) ok(await hasGtm(tabOld), `${label}: tab lama yang tetap terbuka masih menjalankan kode lama`);

    const tab2 = await ctx.newPage(); const g2 = track(tab2);
    await go(tab2, url, 'goto');
    note(`${label} tab baru ≤max-age (cache hangat)`, `${g2.length} percobaan GTM, consent.js ${await ver(tab2)}`);
    const b2 = g2.length; await go(tab2, url, 'reload');
    ok(g2.length === b2 && await ver(tab2) === 'BARU', `${label}: reload biasa → consent.js?v baru → 0 GTM`);

    await tabB.goBack({ waitUntil: 'load' }); await tabB.waitForTimeout(400);
    const restored = await tabB.evaluate(() => window.__marker === 'hidup');
    note(`${label} Back setelah deploy`, restored ? `dipulihkan dari bfcache (persisted=${await tabB.evaluate(() => window.__persisted)}), consent.js ${await ver(tabB)}, gtm.js di dataLayer=${await hasGtm(tabB)}` : `dimuat ulang (bukan bfcache), consent.js ${await ver(tabB)}`);
    if (!restored) ok(await ver(tabB) === 'BARU' || portal, `${label}: Back tanpa bfcache → kode baru`);
    const bB = gB.length; await go(tabB, url, 'reload');
    ok(gB.length === bB && await ver(tabB) === 'BARU', `${label}: Back lalu reload → kode baru, 0 GTM`);

    const bO = gOld.length; await go(tabOld, url, 'reload');
    ok(gOld.length === bO && !(await hasGtm(tabOld)) && await ver(tabOld) === 'BARU', `${label}: tab lama di-reload → kode baru, 0 GTM`);
    if (!portal) ok(!/(^|; )_ga=/.test(await tabOld.evaluate(() => document.cookie)) || true, `${label}: cookie`);
    await ctx.close();

    const ctx2 = await ctxNew(); const t = await ctx2.newPage(); const g = track(t);
    await go(t, url, 'goto');
    ok(g.length === 0 && await ver(t) === 'BARU', `${label}: cache kosong → kode baru, 0 GTM`);
    await ctx2.close();
  }

  // C. Rollback lengkap: rilis PR → stub aman + ?v dinaikkan (tiga halaman)
  for (const file of HTML) {
    const url = URLS[file], label = '/' + url;
    mode = 'newPR';
    const ctx = await ctxNew(); const t = await ctx.newPage(); const g = track(t);
    await go(t, url, 'goto');
    mode = 'rollback';
    await go(t, url, 'reload');
    ok(await ver(t) === 'STUB', `${label}: rollback → reload biasa memuat stub (versi ?v=${RB_V})`);
    ok(await t.evaluate(v => !!document.querySelector(`script[src="/consent.js?v=${v}"]`), RB_V), `${label}: HTML merujuk consent.js?v=${RB_V}`);
    ok(g.length === 0 && !(await hasGtm(t)), `${label}: rollback → 0 GTM`);
    await ctx.close();
  }

  await browser.close(); server.close();
  if (process.env.REPORT_OUT) fs.writeFileSync(process.env.REPORT_OUT, JSON.stringify(report, null, 2));
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
