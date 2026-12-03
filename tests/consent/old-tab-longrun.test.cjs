// F03 (review ChatGPT 7378905031): tab rilis lama yang tetap terbuka > 600 detik setelah deploy.
//   node tests/consent/old-tab-longrun.test.cjs        (± 13 menit; WAIT_S untuk mengubah jeda, default 640 agar ≥1 beacon periodik 30 dtk jatuh setelah dtk ke-600)
// - Tab lama: rilis OLD_REF (default e0d1640) + persetujuan "granted" lama. GTM digantikan GTM TIRUAN lokal
//   (page.route hanya pada tab ini) yang mengirim "beacon" sintetis ke google-analytics.com; setiap beacon
//   DICATAT lalu DIBLOKIR. Tidak ada GTM/GA4 asli dan tidak ada data pribadi.
// - Tab lain: tanpa route (HTTP cache aktif, max-age=600 + ETag), host eksternal gagal-DNS.
// Tujuan: membuktikan bahwa kedaluwarsa cache TIDAK menghentikan JavaScript yang sudah dimuat, dan bahwa
// kunjungan setelah cache benar-benar kedaluwarsa (bukan cache kosong) memakai kode baru.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const OLD_REF = process.env.OLD_REF || 'e0d1640';
const WAIT_S = Number(process.env.WAIT_S || 640);
const PAGES = ['index.html', 'consent.js'];
const OLD = Object.fromEntries(PAGES.map(p => [p, execFileSync('git', ['show', `${OLD_REF}:${p}`], { cwd: ROOT })]));
let mode = 'old';
const body = p => mode === 'old' ? OLD[p] : fs.readFileSync(path.join(ROOT, p));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let b;
  if (PAGES.includes(p)) b = body(p);
  else { const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } b = fs.readFileSync(f); }
  const etag = '"' + crypto.createHash('md5').update(b).digest('hex') + '"';
  const h = { 'Cache-Control': 'max-age=600', ETag: etag, 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
  res.writeHead(200, h); res.end(b);
});
// GTM tiruan: beacon saat dimuat, tiap 30 detik, dan pada setiap push ke dataLayer.
const MOCK_GTM = `(function(){var n=0;function b(k){n++;try{fetch('https://www.google-analytics.com/g/collect?v=2&synthetic=1&en='+encodeURIComponent(k)+'&_s='+n,{mode:'no-cors'}).catch(function(){})}catch(e){}}
window.dataLayer=window.dataLayer||[];var p=window.dataLayer.push;window.dataLayer.push=function(){var r=p.apply(this,arguments);try{var e=arguments[0];b(e&&e[0]==='event'?e[1]:(e&&e.event)||'push')}catch(x){}return r};
b('page_view');setInterval(function(){b('user_engagement')},30000);})();`;
const granted = `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'granted',ts:Date.now(),notice:'2026-12-01'}))}catch(e){}`;
let pass = 0, fail = 0; const report = [];
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL:', m); } };
const note = (k, v) => { report.push([k, v]); console.log(`  [observasi] ${k}: ${v}`); };
const GTM = /googletagmanager\.com\/gtm\.js/;

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
  const ctx = await browser.newContext({ locale: 'id-ID' });
  await ctx.addInitScript(granted);
  const ver = page => page.evaluate(() => window.OSCConsent && window.OSCConsent.suspended ? 'BARU' : 'LAMA');

  // Tab lama dengan GTM tiruan
  const oldTab = await ctx.newPage();
  const beacons = []; const gtmOld = [];
  await oldTab.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (GTM.test(u)) { gtmOld.push(Date.now()); return r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK_GTM }); }
    if (/google-analytics\.com/.test(u)) { beacons.push({ t: Date.now(), en: new URL(u).searchParams.get('en') }); return r.abort(); }
    return r.abort();
  });
  await oldTab.goto(base, { waitUntil: 'load' }); await oldTab.waitForTimeout(800);
  ok(gtmOld.length === 1 && beacons.length >= 1, 'tab lama (rilis lama, granted) memuat GTM tiruan & mengirim beacon sintetis');

  // Tab "hangat": mengisi cache HTTP dengan rilis lama (tanpa route → cache aktif)
  const warm = await ctx.newPage(); await warm.goto(base, { waitUntil: 'load' }); await warm.close();

  mode = 'new'; const tDeploy = Date.now();
  console.log(`  deploy disimulasikan; menunggu ${WAIT_S} detik (cache max-age=600 kedaluwarsa nyata)…`);
  await oldTab.waitForTimeout(WAIT_S * 1000);

  const late = beacons.filter(b => b.t > tDeploy + 600 * 1000);
  note(`beacon tab lama > 600 dtk setelah deploy`, `${late.length} beacon (total ${beacons.length})`);
  ok(late.length > 0, 'BATASAN TERBUKTI: tab lama tetap menjalankan kode lama > 600 dtk (kedaluwarsa cache tidak menghentikan JS yang sudah dimuat)');
  // Interaksi pengguna di tab lama setelah > 600 dtk → event baru tetap terkirim oleh kode lama
  const bI = beacons.length;
  await oldTab.locator('.lang button[data-l=en]').click(); await oldTab.waitForTimeout(500);
  note('klik bahasa di tab lama > 600 dtk', `${beacons.length - bI} beacon baru (en=${beacons.slice(bI).map(b => b.en).join(',')})`);
  ok(beacons.length > bI, 'tab lama: interaksi > 600 dtk tetap memicu beacon (kode lama)');

  // Tab baru setelah cache BENAR-BENAR kedaluwarsa (bukan cache kosong): revalidasi ETag → HTML & consent.js?v baru
  const fresh = await ctx.newPage(); const gF = [];
  fresh.on('request', r => { if (GTM.test(r.url())) gF.push(r.url()); });
  await fresh.goto(base, { waitUntil: 'load' }); await fresh.waitForTimeout(800);
  ok(gF.length === 0 && await ver(fresh) === 'BARU', 'tab baru setelah cache kedaluwarsa → kode baru, 0 GTM');

  // Tab lama di-reload → kode baru; beacon berhenti
  const gB = gtmOld.length;
  await oldTab.reload({ waitUntil: 'load' }); await oldTab.waitForTimeout(800);
  const bR = beacons.length;
  ok(gtmOld.length === gB && await ver(oldTab) === 'BARU', 'tab lama di-reload → kode baru, tanpa permintaan GTM');
  await oldTab.waitForTimeout(65000);
  ok(beacons.length === bR, `tab lama setelah reload: 0 beacon dalam 65 dtk (${beacons.length - bR})`);

  await browser.close(); server.close();
  if (process.env.REPORT_OUT) fs.writeFileSync(process.env.REPORT_OUT, JSON.stringify(report, null, 2));
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
