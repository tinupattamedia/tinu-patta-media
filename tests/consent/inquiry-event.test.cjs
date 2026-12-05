// Uji event shore_based_inquiry_click (spesifikasi final issue #15, komentar 7339535909). Jalankan dari root repo:
//   node tests/consent/inquiry-event.test.cjs
// Bagian A memakai consent.js asli (Temporary Full GTM Block, #6): klik CTA tidak boleh menghasilkan event/permintaan
// analitik apa pun, termasuk dengan persetujuan "granted" lama. Bagian B mengganti window.gtag dengan perekam lokal
// (meniru reaktivasi resmi di masa depan) HANYA untuk memeriksa parameter. Semua jaringan eksternal diblokir; mailto
// tidak pernah dibuka (navigasi dicegah di uji). Tanpa GTM asli, tanpa data pribadi.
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
const ANALYTICS = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com/;
const EV = 'shore_based_inquiry_click';
const KEYS = ['sector', 'page_language', 'cta_position', 'inquiry_channel'];
const ALLOWED = {
  sector: ['unknown', 'maritime_logistics', 'oil_gas_offshore', 'mining_energy', 'healthcare', 'banking_finance', 'industrial_services'],
  page_language: ['id', 'en', 'unknown'], cta_position: ['contact_section', 'unknown'], inquiry_channel: ['email', 'unknown']
};
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const granted = `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`;
// Perekam: dipasang SETELAH consent.js (load), menggantikan window.gtag. Handler memanggil window.gtag saat klik.
const installRecorder = (mode = 'ok') => `window.__ev=[];window.gtag=function(){var a=[].slice.call(arguments);if(${mode === 'throw' ? 'true' : 'false'})throw new Error('gtag sintetis gagal');window.__ev.push(JSON.parse(JSON.stringify(a)));};`;
const events = p => p.evaluate(n => (window.__ev || []).filter(a => a[0] === 'event' && a[1] === n), EV);
const noNav = `document.getElementById('mail').addEventListener('click',function(e){window.__href=this.href;window.__prevented=e.defaultPrevented;e.preventDefault();});`;

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: opts.width || 1280, height: 800 }, locale: opts.locale || 'id-ID' });
    const hits = [], errors = [];
    await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue(); if (ANALYTICS.test(u)) hits.push(u); return r.abort(); });
    if (opts.init) await ctx.addInitScript(opts.init);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(base + '/shore-based/', { waitUntil: 'load' });
    await page.evaluate(noNav); // didaftarkan setelah handler halaman → handler halaman tetap berjalan lebih dulu
    return { ctx, page, hits, errors };
  };

  console.log('A. Full GTM Block aktif (consent.js asli)');
  for (const [label, init] of [['baru', null], ['granted lama', granted]]) {
    const t = await open({ init });
    ok(await t.page.evaluate(() => window.OSCConsent && window.OSCConsent.suspended === true), `[${label}] OSCConsent.suspended === true`);
    const n0 = await t.page.evaluate(() => (window.dataLayer || []).length);
    await t.page.locator('#mail').click();
    await t.page.locator('#mail').focus(); await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(500);
    const dl = await t.page.evaluate(() => JSON.stringify(window.dataLayer || []));
    ok(await t.page.evaluate(() => (window.dataLayer || []).length) === n0 && !dl.includes(EV), `[${label}] klik + Enter: dataLayer tidak bertambah, tanpa ${EV}`);
    ok(t.hits.length === 0, `[${label}] 0 permintaan analitik (${t.hits.join(',')})`);
    ok(t.errors.length === 0, `[${label}] tanpa error JS ${t.errors}`);
    ok((await t.page.evaluate(() => window.__href || '')).startsWith('mailto:recruitment@osc-crew.com') && await t.page.evaluate(() => window.__prevented) === false, `[${label}] mailto tetap berfungsi (href benar, default tidak dicegah halaman)`);
    await t.ctx.close();
  }

  console.log('B. Parameter (gtag diganti perekam lokal; meniru reaktivasi resmi)');
  for (const width of [1280, 390]) {
    const tag = width === 390 ? 'ponsel' : 'desktop';
    // B1. ID, satu klik = satu event, nilai sesuai spesifikasi; tanpa replay sebelum klik
    {
      const t = await open({ width });
      await t.page.evaluate(installRecorder());
      ok((await events(t.page)).length === 0, `[${tag}] 0 event sebelum klik (tanpa replay)`);
      await t.page.locator('#mail').click();
      const e = await events(t.page);
      ok(e.length === 1, `[${tag}] 1 klik → tepat 1 event (${e.length})`);
      ok(JSON.stringify(e[0] && e[0][2]) === JSON.stringify({ sector: 'unknown', page_language: 'id', cta_position: 'contact_section', inquiry_channel: 'email' }), `[${tag}] parameter ID: ${JSON.stringify(e[0] && e[0][2])}`);
      // B2. Keyboard (Enter) = 1 event
      await t.page.locator('#mail').focus(); await t.page.keyboard.press('Enter');
      ok((await events(t.page)).length === 2, `[${tag}] Enter pada CTA → tepat 1 event tambahan`);
      // B3. Ganti bahasa ke EN → page_language en saat klik; ganti lagi ke ID
      await t.page.locator('.lang button[data-l=en]').click();
      await t.page.locator('#mail').click();
      let ev = await events(t.page);
      ok(ev.length === 3 && ev[2][2].page_language === 'en', `[${tag}] setelah EN → page_language=en`);
      await t.page.locator('.lang button[data-l=id]').click();
      await t.page.locator('#mail').click();
      ev = await events(t.page);
      ok(ev.length === 4 && ev[3][2].page_language === 'id', `[${tag}] kembali ke ID → page_language=id`);
      // B4. Scroll penuh & fokus/hover pada konten sektor → sector tetap unknown
      await t.page.evaluate(async () => { for (let y = 0; y <= document.body.scrollHeight; y += 300) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
      await t.page.locator('#mail').hover(); await t.page.locator('#mail').click();
      ev = await events(t.page);
      ok(ev.length === 5 && ev[4][2].sector === 'unknown', `[${tag}] setelah scroll seluruh kartu → sector tetap unknown`);
      // B5. Tanpa PII & semua nilai dalam daftar yang diizinkan
      const all = ev.map(a => a[2]);
      ok(all.every(p => JSON.stringify(Object.keys(p)) === JSON.stringify(KEYS)), `[${tag}] hanya 4 parameter yang disetujui`);
      ok(all.every(p => KEYS.every(k => ALLOWED[k].includes(p[k]))), `[${tag}] semua nilai dalam daftar yang diizinkan`);
      ok(!JSON.stringify(all).includes('@') && !JSON.stringify(all).includes('mailto'), `[${tag}] tanpa email/alamat di payload`);
      ok(t.hits.length === 0 && t.errors.length === 0, `[${tag}] 0 analitik keluar, tanpa error JS`);
      await t.ctx.close();
    }
  }
  // B6. Nilai tidak valid/hilang → unknown
  {
    const t = await open();
    await t.page.evaluate(installRecorder());
    const cases = [
      ['data-sector tidak dikenal', () => { document.getElementById('mail').dataset.sector = 'Shipping & Co'; }, { sector: 'unknown' }],
      ['data-sector sah (cadangan)', () => { document.getElementById('mail').dataset.sector = 'mining_energy'; }, { sector: 'mining_energy' }],
      ['cta_position hilang', () => { const m = document.getElementById('mail'); delete m.dataset.sector; delete m.dataset.ctaPosition; }, { sector: 'unknown', cta_position: 'unknown' }],
      ['inquiry_channel tak dikenal', () => { document.getElementById('mail').dataset.inquiryChannel = 'whatsapp'; }, { inquiry_channel: 'unknown' }],
      ['lang fr', () => { document.documentElement.lang = 'fr'; }, { page_language: 'unknown' }],
      ['lang kosong', () => { document.documentElement.removeAttribute('lang'); }, { page_language: 'unknown' }]
    ];
    for (const [label, mut, want] of cases) {
      await t.page.evaluate(mut);
      await t.page.locator('#mail').click();
      const ev = await events(t.page); const p = ev[ev.length - 1][2];
      ok(Object.entries(want).every(([k, v]) => p[k] === v), `${label} → ${JSON.stringify(want)} (dapat ${JSON.stringify(p)})`);
    }
    ok(t.errors.length === 0, 'nilai tidak valid: tanpa error JS');
    await t.ctx.close();
  }
  // B7. gtag melempar error → mailto tetap berjalan, tanpa error halaman
  {
    const t = await open();
    await t.page.evaluate(installRecorder('throw'));
    await t.page.locator('#mail').click();
    ok(t.errors.length === 0, 'gtag gagal: tanpa error JS tak tertangani');
    ok((await t.page.evaluate(() => window.__href || '')).startsWith('mailto:recruitment@osc-crew.com') && await t.page.evaluate(() => window.__prevented) === false, 'gtag gagal: mailto tetap berfungsi');
    await t.ctx.close();
  }
  // B8. Satu handler saja pada CTA (tanpa event ganda dari jalur lain)
  {
    const src = fs.readFileSync(path.join(ROOT, 'shore-based/index.html'), 'utf8');
    ok((src.match(new RegExp(EV, 'g')) || []).length === 2, `sumber: ${EV} hanya di satu handler (+1 komentar)`);
    ok(!/generate_lead/.test(src), 'sumber: tanpa generate_lead untuk klik mailto');
  }
  await browser.close(); server.close();
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
