// Uji regresi Temporary Full GTM Block (issue #6). Jalankan dari root repo:
//   node tests/consent/full-gtm-block.test.cjs
// Menyajikan situs secara lokal; semua permintaan eksternal dicatat lalu diblokir (tidak ada data keluar).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const ANALYTICS = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net/;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  GAGAL:', m); } };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  for (const vp of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'ponsel', width: 390, height: 844 }]) {
    console.log('Viewport', vp.name);
    const newPage = async (init) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const hits = [], errors = [];
      await ctx.route('**/*', r => {
        const u = r.request().url();
        if (u.startsWith(base)) return r.continue();
        if (ANALYTICS.test(u)) hits.push(u);
        return r.abort();
      });
      if (init) await ctx.addInitScript(init);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(String(e)));
      return { ctx, page, hits, errors };
    };
    const grantedInit = `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`;

    for (const url of ['/', '/shore-based/', '/portal/']) {
      // 1. Kunjungan pertama
      let t = await newPage();
      await t.page.goto(base + url, { waitUntil: 'load' }); await t.page.waitForTimeout(800);
      ok(t.hits.length === 0, `${url} pertama: 0 permintaan analitik (${t.hits.join(',')})`);
      ok(await t.page.locator('.osc-cc').count() === 0, `${url}: banner tidak tampil otomatis`);
      ok(!(await t.page.evaluate(() => (window.dataLayer || []).some(e => e && e.event === 'gtm.js'))), `${url}: tanpa gtm.js di dataLayer`);
      ok(await t.page.evaluate(() => !document.querySelector('script[src*="googletagmanager"]')), `${url}: tanpa tag script GTM`);
      ok(t.errors.length === 0, `${url}: tanpa error JS ${t.errors}`);
      ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${url}: tanpa scroll horizontal`);
      await t.ctx.close();
      // 2. Pengunjung yang dulu menekan "Terima analitik" + cookie _ga lama
      t = await newPage(grantedInit);
      await t.ctx.addCookies([{ name: '_ga', value: 'GA1.1.sintetis', url: base }]);
      await t.page.goto(base + url, { waitUntil: 'load' }); await t.page.waitForTimeout(800);
      ok(t.hits.length === 0, `${url} granted lama: tetap 0 permintaan analitik`);
      const pushed = await t.page.evaluate(() => { const n = (window.dataLayer || []).length; try { gtag('event', 'uji_sintetis'); } catch (e) {} return (window.dataLayer || []).length - n; });
      ok(pushed === 0, `${url}: gtag() tidak mengantrekan event`);
      if (url !== '/portal/') {
        const ck = await t.page.evaluate(() => document.cookie);
        ok(!/_ga=/.test(ck), `${url}: cookie _ga lama dihapus (${ck})`);
      }
      await t.ctx.close();
    }

    // 3. Pengaturan privasi: informatif, ID/EN, tanpa tombol "Terima"
    const t = await newPage();
    await t.page.goto(base + '/', { waitUntil: 'load' });
    const link = t.page.locator('footer .osc-cc-link');
    ok(await link.count() === 1, 'tautan Pengaturan privasi ada di footer');
    await t.page.evaluate(() => { document.documentElement.lang = 'id'; });
    await link.click();
    ok(await t.page.locator('.osc-cc h2').textContent() === 'Analitik dinonaktifkan sementara', 'judul ID');
    ok(await t.page.locator('.osc-cc button').count() === 1, 'hanya satu tombol (Tutup)');
    ok(await t.page.locator('.osc-cc [data-c=granted]').count() === 0, 'tidak ada tombol Terima analitik');
    ok(!/Dengan izin Anda, kami menggunakan Google Analytics/.test(await t.page.locator('.osc-cc').textContent()), 'tidak ada kalimat analitik aktif');
    await t.page.evaluate(() => { document.documentElement.lang = 'en'; }); await t.page.waitForTimeout(100);
    ok(await t.page.locator('.osc-cc h2').textContent() === 'Analytics temporarily disabled', 'judul EN');
    ok(await t.page.locator('.osc-cc button').textContent() === 'Close', 'tombol EN Close');
    await t.page.keyboard.press('Escape');
    ok(await t.page.locator('.osc-cc').count() === 0, 'Escape menutup panel');
    await link.click(); await t.page.locator('.osc-cc button').click();
    ok(await t.page.locator('.osc-cc').count() === 0, 'Tutup menutup panel');
    ok(await t.page.evaluate(() => window.OSCConsent.suspended === true), 'OSCConsent.suspended = true');
    ok(t.hits.length === 0 && t.errors.length === 0, 'tanpa analitik/error setelah interaksi');
    await t.ctx.close();
  }
  await browser.close(); server.close();
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
