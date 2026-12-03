// Uji regresi Temporary Full GTM Block (issue #6, PR #22). Jalankan dari root repo:
//   node tests/consent/full-gtm-block.test.cjs
// Opsi (env):
//   CONSENT_SRC=docs/claude/rollback/consent-safe-stub.js STUB=1  → uji stub rollback aman sebagai /consent.js
//   INVENTORY_OUT=path.json  → tulis inventaris permintaan eksternal (host + path, tanpa query string)
// Situs disajikan lokal. SEMUA permintaan eksternal dicatat lalu DIBLOKIR: tidak ada data, pesan, atau email yang keluar.
// Firebase SDK portal diganti modul tiruan (identitas sintetis); tidak ada akses ke proyek Firebase asli.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const CONSENT_SRC = process.env.CONSENT_SRC ? path.resolve(ROOT, process.env.CONSENT_SRC) : null;
const STUB = process.env.STUB === '1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  let f = path.join(ROOT, p);
  if (p === '/consent.js' && CONSENT_SRC) f = CONSENT_SRC;
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

const ANALYTICS = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com/;
const TXT = {
  id: { h: 'Pengaturan privasi', b: 'Analitik dinonaktifkan sementara. Pilihan sebelumnya tidak mengaktifkan analitik. Penyimpanan yang diperlukan untuk fungsi situs dan keamanan akun tetap dapat digunakan.', c: 'Tutup' },
  en: { h: 'Privacy settings', b: 'Analytics is temporarily disabled. Previous choices do not enable analytics. Storage necessary for website functionality and account security may still be used.', c: 'Close' }
};
const COOKIES = ['_ga', '_ga_SINTETIS1', '_gid', '_gat', '_gat_UA_0000', '_gcl_au'];
const consentInit = (decision, notice) => `try{localStorage.setItem('osc-consent',JSON.stringify({v:1,decision:'${decision}',ts:Date.now(),notice:'${notice}'}))}catch(e){}`;
const blockStorageInit = `(()=>{const t=()=>{throw new DOMException('blocked','SecurityError')};try{Object.defineProperty(window,'localStorage',{get:t,configurable:true})}catch(e){}})();`;

// Modul Firebase tiruan untuk portal (identitas sintetis, tanpa jaringan).
const FB = {
  'firebase-app.js': `export function initializeApp(c){return {options:c}}`,
  'firebase-auth.js': `
    const L=[];let U=null;
    export function getAuth(){return {}}
    export function onAuthStateChanged(a,cb){L.push(cb);setTimeout(()=>cb(U),0);return()=>{}}
    const set=u=>{U=u;L.forEach(cb=>cb(U))};
    export class GoogleAuthProvider{}
    export async function signInWithPopup(){throw Object.assign(new Error('popup'),{code:'auth/popup-closed-by-user'})}
    export async function signInWithEmailAndPassword(a,em,pw){window.__fbCalls=(window.__fbCalls||0)+1;
      if(em==='kandidat.sintetis@example.test'&&pw==='Sintetis#2026'){const u={uid:'uid-sintetis-001',email:em,emailVerified:true};set(u);return {user:u}}
      throw Object.assign(new Error('bad'),{code:'auth/invalid-credential'})}
    export async function createUserWithEmailAndPassword(){throw Object.assign(new Error('x'),{code:'auth/operation-not-allowed'})}
    export async function sendEmailVerification(){} export async function sendPasswordResetEmail(){}
    export async function signOut(){set(null)} export async function deleteUser(){}`,
  'firebase-firestore.js': `
    export function getFirestore(){return {}} export function doc(...a){return {path:a.slice(1).join('/')}}
    export async function getDoc(){return {exists:()=>false,data:()=>undefined}}
    export async function setDoc(){} export async function updateDoc(){} export async function addDoc(){return {id:'x'}} export async function deleteDoc(){}
    export function collection(){return {}} export function query(){return {}} export function where(){return {}}
    export async function getDocs(){return {docs:[],forEach(){},empty:true,size:0}}
    export function serverTimestamp(){return null} export function arrayUnion(){return []} export function arrayRemove(){return []}`
};

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL:', m); } };
const inventory = {};

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  console.log(`consent.js = ${CONSENT_SRC ? path.relative(ROOT, CONSENT_SRC) : 'consent.js'}${STUB ? ' (mode stub)' : ''}`);

  for (const vp of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'ponsel', width: 390, height: 844 }]) {
    console.log('Viewport', vp.name);
    const open = async (opts = {}) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: opts.locale || 'id-ID' });
      const hits = [], ext = [], errors = [];
      await ctx.route('**/*', r => {
        const u = r.request().url();
        if (u.startsWith(base)) return r.continue();
        const m = u.match(/gstatic\.com\/firebasejs\/[\d.]+\/(firebase-(app|auth|firestore)\.js)/);
        if (m && opts.mockFirebase) return r.fulfill({ status: 200, contentType: 'application/javascript', body: FB[m[1]] });
        ext.push(u);
        if (ANALYTICS.test(u)) hits.push(u);
        return r.abort();
      });
      if (opts.init) for (const s of [].concat(opts.init)) await ctx.addInitScript(s);
      if (opts.cookies) await ctx.addCookies(COOKIES.map(n => ({ name: n, value: 'GA1.1.sintetis', url: base })));
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(String(e)));
      return { ctx, page, hits, ext, errors };
    };
    const settle = p => p.waitForTimeout(700);
    const dlGtm = p => p.evaluate(() => (window.dataLayer || []).some(e => e && e.event === 'gtm.js'));
    const gtmTag = p => p.evaluate(() => !!document.querySelector('script[src*="googletagmanager"]'));

    // 1. Status persetujuan: baru, granted lama, denied, granted kedaluwarsa/versi lama; + varian cookie; + reload
    const states = [['baru', null], ['granted', consentInit('granted', '2026-12-01')], ['denied', consentInit('denied', '2026-12-01')], ['granted-versi-lama', consentInit('granted', '2025-01-01')]];
    for (const url of ['/', '/shore-based/', '/portal/']) {
      for (const [label, init] of states) {
        const t = await open({ init: init || undefined, cookies: true });
        await t.page.goto(base + url, { waitUntil: 'load' }); await settle(t.page);
        await t.page.reload({ waitUntil: 'load' }); await settle(t.page);
        const tag = `${url} [${label}]`;
        ok(t.hits.length === 0, `${tag}: 0 permintaan analitik (${t.hits.join(',')})`);
        ok(!(await dlGtm(t.page)) && !(await gtmTag(t.page)), `${tag}: tanpa gtm.js/tag GTM`);
        ok(await t.page.locator('.osc-cc').count() === 0, `${tag}: tanpa banner otomatis`);
        const pushed = await t.page.evaluate(() => { const n = (window.dataLayer || []).length; try { gtag('event', 'uji_sintetis', { a: 1 }); } catch (e) {} return (window.dataLayer || []).length - n; });
        ok(pushed === 0, `${tag}: gtag() tidak mengantrekan event`);
        if (url !== '/portal/') {
          const ck = await t.page.evaluate(() => document.cookie);
          ok(COOKIES.every(n => !new RegExp('(^|; )' + n + '=').test(ck)), `${tag}: semua varian cookie analitik terhapus (${ck})`);
        }
        ok(t.errors.length === 0, `${tag}: tanpa error JS ${t.errors}`);
        ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${tag}: tanpa scroll horizontal`);
        await t.ctx.close();
      }
    }

    // 2. Penyimpanan diblokir (localStorage melempar SecurityError)
    for (const url of ['/', '/shore-based/', '/portal/']) {
      const t = await open({ init: blockStorageInit });
      await t.page.goto(base + url, { waitUntil: 'load' }); await settle(t.page);
      ok(t.hits.length === 0 && t.errors.length === 0, `${url} storage diblokir: 0 analitik, tanpa error (${t.errors})`);
      if (!STUB && url !== '/portal/') {
        await t.page.locator('footer .osc-cc-link').click();
        ok(await t.page.locator('.osc-cc p').first().textContent() === TXT.id.b, `${url} storage diblokir: panel tetap tampil`);
      }
      await t.ctx.close();
    }

    // 3. Lintas tab: tab lain menulis "granted" → tab ini tetap tanpa GTM
    {
      const t = await open();
      await t.page.goto(base + '/', { waitUntil: 'load' });
      const p2 = await t.ctx.newPage();
      await p2.goto(base + '/shore-based/', { waitUntil: 'load' });
      await p2.evaluate(() => localStorage.setItem('osc-consent', JSON.stringify({ v: 1, decision: 'granted', ts: Date.now(), notice: '2026-12-01' })));
      await settle(t.page);
      await p2.reload({ waitUntil: 'load' }); await settle(p2);
      ok(t.hits.length === 0 && !(await dlGtm(t.page)) && !(await dlGtm(p2)), 'lintas tab: tetap 0 analitik di kedua tab');
      ok(t.errors.length === 0, 'lintas tab: tanpa error');
      await t.ctx.close();
    }

    // 4. Kontrol bahasa nyata + teks penuh ID/EN + aksesibilitas keyboard
    if (!STUB) {
      for (const url of ['/', '/shore-based/']) {
        const t = await open({ locale: 'en-US' });
        await t.page.goto(base + url, { waitUntil: 'load' });
        const link = t.page.locator('footer .osc-cc-link');
        ok(await link.count() === 1, `${url}: tautan Pengaturan privasi di footer`);
        for (const l of ['id', 'en', 'id']) {
          await t.page.locator(`.lang button[data-l=${l}]`).click();
          ok(await t.page.evaluate(() => document.documentElement.lang) === l, `${url}: tombol bahasa ${l} mengubah lang`);
          ok(await link.textContent() === TXT[l].h, `${url}: teks tautan ${l}`);
          // Keyboard: fokus tautan → Enter membuka, fokus ke Tutup, Escape menutup, fokus kembali
          await link.focus(); await t.page.keyboard.press('Enter');
          const panel = t.page.locator('.osc-cc');
          ok(await panel.count() === 1, `${url} ${l}: Enter membuka panel`);
          ok(await panel.locator('h2').textContent() === TXT[l].h, `${url} ${l}: judul panel`);
          ok(await panel.locator('p').first().textContent() === TXT[l].b, `${url} ${l}: teks panel persis sesuai persetujuan`);
          ok(await panel.locator('button').count() === 1 && await panel.locator('button').textContent() === TXT[l].c, `${url} ${l}: hanya tombol ${TXT[l].c}`);
          ok(await panel.locator('[data-c=granted],[data-c=denied]').count() === 0, `${url} ${l}: tanpa tombol Terima/Tolak`);
          ok(await panel.getAttribute('lang') === l && await panel.getAttribute('role') === 'region' && !!(await panel.getAttribute('aria-label')), `${url} ${l}: atribut lang/role/aria-label`);
          ok(await t.page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-c') === 'close'), `${url} ${l}: fokus ke tombol Tutup`);
          ok(await panel.locator('.osc-cc-st').isHidden(), `${url} ${l}: tanpa baris status tambahan`);
          await t.page.keyboard.press('Escape');
          ok(await panel.count() === 0, `${url} ${l}: Escape menutup panel`);
          ok(await t.page.evaluate(() => document.activeElement && document.activeElement.classList.contains('osc-cc-link')), `${url} ${l}: fokus kembali ke tautan`);
          await link.focus(); await t.page.keyboard.press('Enter'); await t.page.keyboard.press('Space');
          ok(await panel.count() === 0, `${url} ${l}: Space pada Tutup menutup panel`);
        }
        const body = await t.page.evaluate(() => document.body.innerText);
        ok(!/Dengan izin Anda, kami menggunakan Google Analytics|With your permission, we use Google Analytics/.test(body), `${url}: tanpa kalimat analitik aktif`);
        ok(t.hits.length === 0 && t.errors.length === 0, `${url}: 0 analitik & tanpa error setelah interaksi bahasa/keyboard`);
        await t.ctx.close();
      }
    }

    // 5. WhatsApp & mailto: tautan benar, klik tidak error, tidak ada pesan terkirim (navigasi dicegah, jaringan eksternal diblokir)
    for (const url of ['/', '/shore-based/']) {
      const t = await open();
      await t.page.goto(base + url, { waitUntil: 'load' });
      const links = await t.page.evaluate(() => [...document.querySelectorAll('a[href^="mailto:"], a[href*="wa.me/"]')].map(a => a.href));
      ok(links.some(h => h.startsWith('mailto:recruitment@osc-crew.com')), `${url}: tautan mailto recruitment@ ada`);
      if (url === '/') {
        ok(links.filter(h => h.includes('wa.me/')).every(h => h.startsWith('https://wa.me/6285753046384?text=')), '/: tautan WhatsApp benar');
        await t.page.locator('.lang button[data-l=en]').click();
        ok((await t.page.locator('#wa').getAttribute('href')).includes(encodeURIComponent('Hello OSC')), '/: teks WhatsApp EN mengikuti bahasa');
      }
      const clicked = await t.page.evaluate(() => {
        let n = 0;
        document.querySelectorAll('a[href^="mailto:"], a[href*="wa.me/"]').forEach(a => {
          a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); n++;
        });
        return n;
      });
      await settle(t.page);
      ok(clicked > 0 && t.errors.length === 0 && t.hits.length === 0, `${url}: ${clicked} klik WA/mailto tanpa error & tanpa analitik`);
      await t.ctx.close();
    }

    // 6. Portal: autentikasi dengan Firebase tiruan + identitas sintetis
    {
      const t = await open({ mockFirebase: true });
      await t.page.goto(base + '/portal/', { waitUntil: 'load' });
      await t.page.locator('#af').waitFor({ timeout: 5000 });
      ok(await t.page.locator('footer .osc-cc-link, .osc-cc').count() === 0, 'portal: tanpa banner/tautan analitik');
      await t.page.fill('#em', 'kandidat.sintetis@example.test'); await t.page.fill('#pw', 'salah-sintetis');
      await t.page.locator('#af button[type=submit]').click();
      await t.page.waitForTimeout(300);
      ok((await t.page.locator('#am').textContent()).trim().length > 0, 'portal: kata sandi salah → pesan error');
      await t.page.fill('#pw', 'Sintetis#2026');
      await t.page.locator('#af button[type=submit]').click();
      await t.page.locator('#cf').waitFor({ timeout: 5000 }).catch(() => {});
      ok(await t.page.locator('#cf').count() === 1, 'portal: login sintetis berhasil → form lengkapi akun');
      ok(await t.page.evaluate(() => window.__fbCalls) === 2, 'portal: 2 panggilan auth tiruan');
      ok(t.hits.length === 0 && !(await dlGtm(t.page)), 'portal: 0 analitik setelah login (track() no-op)');
      ok(!t.ext.some(u => /identitytoolkit|securetoken|firestore\.googleapis/.test(u)), 'portal: tanpa panggilan ke Firebase asli');
      ok(t.errors.length === 0, `portal: tanpa error JS ${t.errors}`);
      await t.ctx.close();
    }

    // 7. Inventaris permintaan eksternal (halaman di-scroll penuh agar konten lazy ikut dimuat)
    if (vp.name === 'desktop') {
      for (const url of ['/', '/shore-based/', '/portal/']) {
        const t = await open();
        await t.page.goto(base + url, { waitUntil: 'load' });
        await t.page.evaluate(async () => { for (let y = 0; y <= document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } });
        await settle(t.page);
        const set = {};
        for (const u of t.ext) { const x = new URL(u); const k = x.host + x.pathname.replace(/[^/]{24,}/g, '…'); set[k] = (set[k] || 0) + 1; }
        inventory[url] = set;
        ok(t.hits.length === 0, `${url} inventaris: tidak ada host analitik`);
        await t.ctx.close();
      }
    }
  }
  await browser.close(); server.close();
  for (const [u, s] of Object.entries(inventory)) {
    const hosts = [...new Set(Object.keys(s).map(k => k.split('/')[0]))];
    console.log(`Inventaris ${u}: ${hosts.join(', ') || '(tidak ada)'}`);
  }
  if (process.env.INVENTORY_OUT) fs.writeFileSync(process.env.INVENTORY_OUT, JSON.stringify(inventory, null, 2));
  console.log(`Hasil: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
