// Kontrol negatif sintetis untuk tests/consent/prod-check.cjs mode rilis (review ChatGPT F09–F11).
//   node tests/consent/prod-check.negative.test.cjs
// Server lokal meniru produksi dengan injeksi kesalahan; prod-check dijalankan sebagai proses anak dengan
// EXPECT=release terhadap server ini. Setiap jalur gagal HARUS menghasilkan exit ≠ 0 (fail-closed);
// kontrol positif (rilis PR, stub rollback dengan manifestnya sendiri) HARUS exit 0. Tanpa GTM asli, tanpa data pribadi.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync, spawn } = require('child_process');
const { build } = require('./make-manifest.cjs');
const ROOT = path.resolve(__dirname, '..', '..');
const V = '20261203', RB = '20261203-rb';
const OLD_REF = process.env.OLD_REF || 'e0d1640';
// PR #24 (review ChatGPT 7433222074 butir 3): rilis lanjutan memakai RELEASE_ID ≠ ?v. BASE_REF = rilis PR #22 di gh-pages.
const RID = '20261210-paythreshold', BASE_REF = process.env.BASE_REF || 'ba398bc';
const FILES = ['index.html', 'shore-based/index.html', 'portal/index.html', 'consent.js'];
const cur = f => fs.readFileSync(path.join(ROOT, f));
const OLD = Object.fromEntries(FILES.map(f => [f, execFileSync('git', ['show', `${OLD_REF}:${f}`], { cwd: ROOT })]));
const BASE = Object.fromEntries(FILES.map(f => [f, execFileSync('git', ['show', `${BASE_REF}:${f}`], { cwd: ROOT })]));
const STUB = fs.readFileSync(path.join(ROOT, 'docs/claude/rollback/consent-safe-stub.js'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osc-prodcheck-'));
const sub = (buf, a, b) => Buffer.from(buf.toString().split(a).join(b));

// Rilis-rilis sintetis
const REL = {
  pr: f => cur(f),
  old: f => OLD[f],
  stub: f => f === 'consent.js' ? STUB : sub(cur(f), `consent.js?v=${V}`, `consent.js?v=${RB}`),
  oldjs: f => f === 'consent.js' ? OLD[f] : cur(f),
  base: f => BASE[f]
};
// Konten persis seperti yang disajikan server (rilis + injeksi), untuk manifest 'served'
const served = (rel, j, f) => { let b = REL[rel](f); if (f === 'consent.js' && j.js) b = j.js(b); if (f.endsWith('.html') && j.html) b = j.html(b); return b; };
// Skenario: [nama, rilis, versi diharapkan, manifest dari rilis, injeksi, harapan lulus?, env tambahan]
const inj = {
  none: {},
  flagFalse: { js: b => sub(b, 'ANALYTICS_SUSPENDED = true', 'ANALYTICS_SUSPENDED = false') },
  flagMissing: { js: b => sub(b, ', suspended: ANALYTICS_SUSPENDED }', ' }') },
  jsError: { js: b => Buffer.concat([Buffer.from('throw new Error("sintetis");\n'), b]) },
  tampered: { js: b => Buffer.concat([b, Buffer.from('\n/* diubah */\n')]) },
  redirectHome: { status: { '/': [301, '/index.html'] } },
  crossOrigin: { status: { '/shore-based/': [302, 'http://contoh-lain.invalid/'] } },
  js404: { status: { [`/consent.js?v=${V}`]: [404] } },
  html500: { status: { '/portal/': [500] } },
  wrongType: { type: { '/consent.js': 'text/plain' } },
  wrongV: { html: b => sub(b, `consent.js?v=${V}`, 'consent.js?v=20260101') },
  gtmInHtml: { html: b => sub(b, '</head>', '<link rel="dns-prefetch" href="https://www.googletagmanager.com"></head>') },
  browserHang: { hangBrowser: '/portal/' }
};
const S = [
  ['KONTROL POSITIF: rilis PR #22 + manifest', 'pr', V, 'pr', 'none', true],
  ['KONTROL POSITIF: stub rollback + ?v baru + manifestnya', 'stub', RB, 'stub', 'none', true],
  ['rilis lama (e0d1640) dengan granted lama', 'old', V, 'pr', 'none', false],
  ['ANALYTICS_SUSPENDED = false', 'pr', V, 'pr', 'flagFalse', false],
  ['flag suspended hilang dari OSCConsent', 'pr', V, 'pr', 'flagMissing', false],
  ['error eksekusi consent.js', 'pr', V, 'pr', 'jsError', false],
  ['konten consent.js diubah (SHA beda)', 'pr', V, 'pr', 'tampered', false],
  ['redirect 301 pada /', 'pr', V, 'pr', 'redirectHome', false],
  ['redirect lintas origin pada /shore-based/', 'pr', V, 'pr', 'crossOrigin', false],
  ['consent.js?v → 404', 'pr', V, 'pr', 'js404', false],
  ['/portal/ → 500', 'pr', V, 'pr', 'html500', false],
  ['Content-Type consent.js salah', 'pr', V, 'pr', 'wrongType', false],
  ['HTML merujuk versi ?v lain', 'pr', V, 'pr', 'wrongV', false],
  ['HTML menyebut googletagmanager.com', 'pr', V, 'pr', 'gtmInHtml', false],
  ['browser macet di /portal/ (bukti tidak lengkap)', 'pr', V, 'pr', 'browserHang', false],
  ['Playwright tidak tersedia', 'pr', V, 'pr', 'none', false, { PROD_CHECK_NO_PLAYWRIGHT: '1' }],
  ['browser gagal diluncurkan', 'pr', V, 'pr', 'none', false, { PW_EXECUTABLE: '/tidak/ada/chromium' }],
  ['manifest tidak ada', 'pr', V, null, 'none', false],
  ['manifest versi lain', 'pr', V, 'pr', 'none', false, {}, 'wrongVersion'],
  // RELEASE_ID (PR #24): ?v tetap V, manifest diidentifikasi RELEASE_ID
  ['KONTROL POSITIF: RELEASE_ID + manifest repo (docs/claude/release/manifest-20261210-paythreshold.json)', 'pr', V, null, 'none', true, { RELEASE_ID: RID }, 'repo'],
  ['KONTROL POSITIF: RELEASE_ID + manifest sintetis versi sama', 'pr', V, 'pr', 'none', true, { RELEASE_ID: RID }, 'rid'],
  ['RELEASE_ID salah (manifest repo tidak ada)', 'pr', V, null, 'none', false, { RELEASE_ID: '20261204-salah' }, 'repo', /manifest tidak terbaca/],
  ['RELEASE_ID ≠ versi manifest', 'pr', V, 'pr', 'none', false, { RELEASE_ID: '20261204-salah' }, 'rid', /versi manifest/],
  ['checksum tidak cocok: manifest RELEASE_ID dari rilis PR #22 (ba398bc), situs = PR #24', 'pr', V, 'base', 'none', false, { RELEASE_ID: RID }, 'rid', /shore-based.*SHA-256/],
  ['checksum tidak cocok: manifest repo RELEASE_ID, situs masih rilis PR #22', 'base', V, null, 'none', false, { RELEASE_ID: RID }, 'repo', /shore-based.*SHA-256/],
  ['EXPECT_V salah dengan RELEASE_ID benar', 'pr', '20261205', 'pr', 'none', false, { RELEASE_ID: RID }, 'rid', /consent\.js\?v=20261205|20261205/],
  ['fail-closed: RELEASE_ID benar tetapi Playwright tidak tersedia', 'pr', V, null, 'none', false, { RELEASE_ID: RID, PROD_CHECK_NO_PLAYWRIGHT: '1' }, 'repo'],
  // Terisolasi (F10): manifest dibuat dari konten yang SUDAH diinjeksi → SHA cocok, kegagalan HARUS dari pemeriksaan browser
  ['[terisolasi] ANALYTICS_SUSPENDED = false', 'pr', V, 'served', 'flagFalse', false, {}, null, /OSCConsent\.suspended = false/],
  ['[terisolasi] flag suspended hilang', 'pr', V, 'served', 'flagMissing', false, {}, null, /OSCConsent\.suspended = undefined|suspended = null/],
  ['[terisolasi] error eksekusi consent.js', 'pr', V, 'served', 'jsError', false, {}, null, /error JS/],
  ['[terisolasi] consent.js lama + HTML rilis (granted lama)', 'oldjs', V, 'served', 'none', false, {}, null, /percobaan GTM\/GA4/]
];

let state = null;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  const { rel, inj: j } = state;
  const st = (j.status || {})[req.url];
  if (st) { res.writeHead(st[0], st[1] ? { Location: st[1] } : {}); return res.end(); }
  let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '');
  if (p === '' || p.endsWith('/')) p += 'index.html';
  if (j.hangBrowser && req.url === j.hangBrowser && /HeadlessChrome/.test(req.headers['user-agent'] || '')) return; // tidak pernah dijawab
  let b;
  if (FILES.includes(p)) b = served(rel, j, p); else { const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } b = fs.readFileSync(f); }
  const ty = (j.type || {})[req.url] || TYPES[path.extname(p)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': ty, 'Cache-Control': 'max-age=600' }); res.end(b);
});

const run = (env) => new Promise(resolve => {
  const c = spawn(process.execPath, [path.join(__dirname, 'prod-check.cjs')], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'ignore'] });
  const t = setTimeout(() => { c.kill('SIGKILL'); resolve(-9); }, 120000);
  c.on('exit', code => { clearTimeout(t); resolve(code); });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const host = 'http://127.0.0.1:' + server.address().port;
  let pass = 0, fail = 0; const rows = [];
  for (const [name, rel, v, mrel, ij, expectPass, extra = {}, mvar, mustSay] of S) {
    state = { rel, inj: inj[ij] };
    const mpath = path.join(tmp, `m-${rows.length}.json`);
    const mver = mvar === 'wrongVersion' ? '19990101' : mvar === 'rid' ? RID : v;
    if (mrel) { const m = build(mver, f => mrel === 'served' ? served(rel, inj[ij], f) : REL[mrel](f)); fs.writeFileSync(mpath, JSON.stringify(m)); }
    const outp = path.join(tmp, `o-${rows.length}.json`);
    // 'repo': tanpa MANIFEST → prod-check memakai docs/claude/release/manifest-<RELEASE_ID>.json dari repo
    const menv = mvar === 'repo' ? {} : { MANIFEST: mpath };
    const code = await run({ PROD_HOST: host, EXPECT: 'release', EXPECT_V: v, PROD_OUT: outp, ...menv, ...extra });
    let o = {}; try { o = JSON.parse(fs.readFileSync(outp, 'utf8')); } catch (e) {}
    const all = (o.failures || []).join(' | ');
    const shaOnly = mrel === 'served' && /SHA-256/.test(all);
    const good = (expectPass ? code === 0 : code !== 0) && (!mustSay || mustSay.test(all)) && !shaOnly;
    good ? pass++ : fail++;
    const why = (mustSay ? (o.failures || []).filter(x => mustSay.test(x)) : (o.failures || [])).slice(0, 2).join(' | ') || (code === 0 ? 'lulus' : `exit ${code}`);
    rows.push({ skenario: name, harapan: expectPass ? 'LULUS' : 'GAGAL', exit: code, sesuai: good, alasan: why });
    console.log(`${good ? 'OK   ' : 'SALAH'} [${expectPass ? 'harus lulus' : 'harus gagal'}] ${name} → exit ${code}${expectPass ? '' : ' — ' + why.slice(0, 160)}`);
    // Bukti bahwa versi lama benar-benar membaca "granted" lama dan mencoba GTM (kontrol negatif F10)
    if (rel === 'old') {
      const n = ['/', '/shore-based/'].map(p => ((o.network || {})[p] || {}).analyticsAttemptsBlocked || []).flat().length;
      const okOld = n >= 2;
      okOld ? pass++ : fail++;
      console.log(`${okOld ? 'OK   ' : 'SALAH'} rilis lama membaca granted lama → ${n} percobaan GTM tercatat & diblokir di / dan /shore-based/`);
    }
  }
  server.close();
  if (process.env.REPORT_OUT) fs.writeFileSync(process.env.REPORT_OUT, JSON.stringify(rows, null, 2));
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
