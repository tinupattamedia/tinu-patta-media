// Skenario upgrade & cache PR #22 (review ChatGPT 7374001755, butir 2). Jalankan dari root repo:
//   node tests/consent/upgrade-cache.test.cjs
// Membandingkan rilis LAMA (OLD_REF, default e0d1640 = gh-pages produksi saat PR dibuat) dengan rilis BARU (working tree).
// Server meniru GitHub Pages: Cache-Control: max-age=600 + ETag (asumsi; header produksi tidak bisa dibaca dari lingkungan ini).
// HTTP cache browser AKTIF (tanpa page.route). Semua host eksternal dibuat gagal-DNS lewat --host-resolver-rules,
// jadi permintaan GTM hanya DICATAT sebagai percobaan dan tidak pernah mencapai Google. Tidak memuat GTM asli.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const OLD_REF = process.env.OLD_REF || 'e0d1640';
const PAGES = ['index.html', 'shore-based/index.html', 'portal/index.html', 'consent.js'];
const oldFile = p => execFileSync('git', ['show', `${OLD_REF}:${p}`], { cwd: ROOT });
const OLD = Object.fromEntries(PAGES.map(p => [p, oldFile(p)]));
// Varian "BARU tanpa ?v": consent.js baru, HTML lama (URL skrip sama) — untuk menunjukkan peran cache-busting.
const MODES = {
  old: p => OLD[p],
  newNoV: p => p === 'consent.js' ? fs.readFileSync(path.join(ROOT, p)) : OLD[p],
  newPR: p => fs.readFileSync(path.join(ROOT, p))
};
let mode = 'old';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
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
  const ctxNew = async () => {
    const ctx = await browser.newContext({ locale: 'id-ID' });
    await ctx.addInitScript(granted); // pengunjung yang dulu menekan "Terima analitik"
    return ctx;
  };
  const track = page => { const g = []; page.on('request', r => { if (GTM.test(r.url())) g.push(r.url()); }); return g; };
  const hasGtm = page => page.evaluate(() => (window.dataLayer || []).some(e => e && e.event === 'gtm.js'));
  const go = async (page, how) => { if (how === 'reload') await page.reload({ waitUntil: 'load' }); else await page.goto(base, { waitUntil: 'load' }); await page.waitForTimeout(500); };

  for (const variant of ['newNoV', 'newPR']) {
    console.log(`Varian rilis baru: ${variant === 'newPR' ? 'PR #22 (consent.js?v=20261203)' : 'tanpa ?v (kontrol)'}`);
    mode = 'old';
    const ctx = await ctxNew();
    const tabOld = await ctx.newPage(); const gOld = track(tabOld);
    await go(tabOld, 'goto');
    ok(gOld.length === 1 && await hasGtm(tabOld), `${variant}: baseline rilis lama + granted → percobaan GTM (diblokir DNS)`);

    mode = variant; // deploy
    ok(await hasGtm(tabOld), `${variant}: tab lama yang tetap terbuka masih menjalankan kode lama (tidak bisa ditarik oleh deploy)`);

    const tab2 = await ctx.newPage(); const g2 = track(tab2);
    await go(tab2, 'goto');
    note(`${variant} tab baru dalam masa max-age (cache hangat)`, `${g2.length} percobaan GTM, consent.js ${await tab2.evaluate(() => window.OSCConsent && window.OSCConsent.suspended ? 'BARU' : 'LAMA')}`);
    const before = g2.length;
    await go(tab2, 'reload');
    const after = g2.length - before;
    const ver = await tab2.evaluate(() => window.OSCConsent && window.OSCConsent.suspended ? 'BARU' : 'LAMA');
    note(`${variant} reload biasa setelah deploy`, `${after} percobaan GTM, consent.js ${ver}`);
    if (variant === 'newPR') {
      ok(after === 0 && ver === 'BARU', 'newPR: reload biasa → HTML direvalidasi → consent.js?v baru → 0 GTM');
      const ck = await tab2.evaluate(() => document.cookie);
      ok(!/(^|; )_ga=/.test(ck), 'newPR: setelah reload, cookie _ga (dari rilis lama) terhapus');
      const before2 = gOld.length;
      await go(tabOld, 'reload');
      ok(gOld.length === before2 && !(await hasGtm(tabOld)), 'newPR: tab lama di-reload → 0 GTM');
    }
    await ctx.close();

    // Kunjungan pertama setelah deploy / cache kedaluwarsa (konteks baru tanpa cache)
    const ctx2 = await ctxNew();
    const t = await ctx2.newPage(); const g = track(t);
    await go(t, 'goto');
    ok(g.length === 0 && !(await hasGtm(t)), `${variant}: kunjungan dengan cache kosong → 0 GTM`);
    await ctx2.close();
  }
  await browser.close(); server.close();
  if (process.env.REPORT_OUT) fs.writeFileSync(process.env.REPORT_OUT, JSON.stringify(report, null, 2));
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
