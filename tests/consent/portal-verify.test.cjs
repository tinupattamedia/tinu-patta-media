// Uji UX verifikasi email principal (issue #33, PR #34). Jalankan dari root repo:
//   node tests/consent/portal-verify.test.cjs
// Firebase diganti modul tiruan (identitas & data sintetis, tanpa jaringan). Semua permintaan eksternal diblokir.
// Ini BUKAN bukti perilaku Firebase produksi; ini memeriksa logika klien secara fail-closed:
// tulis `requests` hanya terjadi bila reload berhasil, emailVerified true, dan klaim token email_verified terbukti true.
// Firestore tiruan menolak addDoc bila klaim token false (meniru aturan `verified()`).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

// Parameter URL tiruan: anon, stale (sudah verifikasi, klaim basi), google (provider Google, verified),
// googleUnverified, failReload, failForce, deny (server tidak pernah memberi klaim true), resendLimit.
const FB = {
  'firebase-app.js': `export function initializeApp(c){return {options:c}}`,
  'firebase-auth.js': `
    const Q=new URLSearchParams(location.search);
    const S=window.__sim={reloads:0,forced:0,resent:0,langAtResend:null,verifiedOnServer:false,claimVerified:false,
      failReload:Q.has('failReload'),failForce:Q.has('failForce'),deny:Q.has('deny'),resendLimit:Q.has('resendLimit')};
    const google=Q.has('google')||Q.has('googleUnverified');
    const U={uid:'uid-principal-sintetis',email:'principal.sintetis@example.test',emailVerified:false,providerData:[{providerId:google?'google.com':'password'}],
      async reload(){S.reloads++; if(S.failReload) throw Object.assign(new Error('net'),{code:'auth/network-request-failed'}); this.emailVerified=S.verifiedOnServer;},
      async getIdTokenResult(){return {claims:{email_verified:S.claimVerified}}},
      async getIdToken(force){if(force){S.forced++; if(S.failForce) throw Object.assign(new Error('net'),{code:'auth/network-request-failed'}); if(!S.deny) S.claimVerified=this.emailVerified;} return 'tok'}};
    if(Q.has('stale')){S.verifiedOnServer=true;U.emailVerified=true;}
    if(Q.has('google')){S.verifiedOnServer=true;U.emailVerified=true;S.claimVerified=true;}
    let cur=Q.has('anon')?null:U;
    const A={};
    export function getAuth(){return A}
    export function onAuthStateChanged(a,cb){setTimeout(()=>cb(cur),0);return()=>{}}
    export class GoogleAuthProvider{}
    export async function signInWithPopup(){throw Object.assign(new Error('popup'),{code:'auth/popup-closed-by-user'})}
    export async function signInWithEmailAndPassword(){throw Object.assign(new Error('bad'),{code:'auth/invalid-credential'})}
    export async function createUserWithEmailAndPassword(){throw Object.assign(new Error('x'),{code:'auth/operation-not-allowed'})}
    export async function sendEmailVerification(){ S.langAtResend=A.languageCode; await new Promise(r=>setTimeout(r,150));
      if(S.resendLimit) throw Object.assign(new Error('tm'),{code:'auth/too-many-requests'}); S.resent++ }
    export async function sendPasswordResetEmail(){}
    export async function signOut(){} export async function deleteUser(){}`,
  'firebase-firestore.js': `
    window.__adds=0; window.__denied=0;
    export function getFirestore(){return {}} export function doc(...a){return {path:a.slice(1).join('/')}}
    export async function getDoc(r){ if(r.path==='users/uid-principal-sintetis') return {exists:()=>true,data:()=>({role:'principal',name:'Principal Sintetis',company:'PT Sintetis (UJI)',phone:'+620000'})};
      return {exists:()=>false,data:()=>undefined} }
    export async function setDoc(){} export async function updateDoc(){} export async function deleteDoc(){}
    export async function addDoc(){ await new Promise(r=>setTimeout(r,150));
      if(!window.__sim.claimVerified){ window.__denied++; throw Object.assign(new Error('pd'),{code:'permission-denied'}); } window.__adds++; return {id:'x'} }
    export function collection(){return {}} export function query(){return {}} export function where(){return {}}
    export async function getDocs(){return {docs:[],forEach(){},empty:true,size:0}}
    export function serverTimestamp(){return null} export function arrayUnion(){return []} export function arrayRemove(){return []}`
};

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok:', m); } else { fail++; console.log('  GAGAL:', m); } };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const open = async (qs = '', lang = null) => {
    const ctx = await browser.newContext({ locale: 'id-ID' }); const errors = [], ext = [];
    await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue();
      const m = u.match(/gstatic\.com\/firebasejs\/[\d.]+\/(firebase-(app|auth|firestore)\.js)/);
      if (m) return r.fulfill({ status: 200, contentType: 'application/javascript', body: FB[m[1]] });
      ext.push(u); return r.abort(); });
    if (lang) await ctx.addInitScript(l => { try { localStorage.setItem('osc-lang', l); } catch (e) {} }, lang);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    await page.goto(base + '/portal/' + qs, { waitUntil: 'load' });
    return { ctx, page, errors, ext };
  };
  const fill = async p => { await p.fill('#r_v', 'Kapal Sintetis'); await p.fill('#r_r', 'AB'); await p.fill('#r_q', '2'); };
  const submit = async p => { await p.locator('#rf button[type=submit]').click(); await p.waitForTimeout(500); };
  const sim = (p, k) => p.evaluate(k => window.__sim[k], k);
  const adds = p => p.evaluate(() => window.__adds);
  const denied = p => p.evaluate(() => window.__denied);
  const clean = async (t, label) => { ok(t.errors.length === 0, `${label}: tanpa error JS ${t.errors}`);
    ok(!t.ext.some(u => /identitytoolkit|securetoken|firestore\.googleapis/.test(u)), `${label}: tanpa panggilan ke Firebase asli`); await t.ctx.close(); };

  console.log('A. Belum terverifikasi → verifikasi → kirim');
  {
    const t = await open();
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await t.page.locator('#vb').count() === 1, 'banner verifikasi tampil');
    await fill(t.page); await submit(t.page);
    const rm = (await t.page.locator('#rm').textContent()).trim();
    ok(/Verifikasi email Anda dulu/.test(rm) && rm !== 'Akses ditolak.', 'kirim sebelum verifikasi → pesan jelas');
    ok(await adds(t.page) === 0 && await denied(t.page) === 0, 'tidak ada tulis Firestore sebelum verifikasi');
    await t.page.evaluate(() => { const b = document.getElementById('vbSend'); b.click(); b.click(); });
    await t.page.waitForTimeout(400);
    ok(await sim(t.page, 'resent') === 1, 'kirim ulang: dua klik cepat → satu panggilan');
    ok(/sudah diproses/.test(await t.page.locator('#vbm').textContent()), 'kirim ulang: teks faktual "diproses"');
    ok(await sim(t.page, 'langAtResend') === 'id', 'email verifikasi diminta dalam bahasa ID');
    await t.page.locator('#vbDone').click(); await t.page.waitForTimeout(200);
    ok(/belum terverifikasi/.test(await t.page.locator('#vbm').textContent()), '"Saya sudah verifikasi" sebelum klik tautan → belum terverifikasi');
    await t.page.evaluate(() => { window.__sim.verifiedOnServer = true; });
    await t.page.locator('#vbDone').click(); await t.page.waitForTimeout(300);
    ok(/Email terverifikasi/.test(await t.page.locator('#vb').textContent()), 'setelah verifikasi → konfirmasi');
    ok(await sim(t.page, 'forced') === 1, 'klaim basi → getIdToken(true) satu kali');
    await fill(t.page);
    await t.page.evaluate(() => { const b = document.querySelector('#rf button[type=submit]'); b.click(); b.click(); });
    await t.page.waitForTimeout(700);
    ok(await adds(t.page) === 1, 'dua klik cepat kirim → tepat satu permintaan');
    ok(/Permintaan terkirim/.test(await t.page.locator('#rm').textContent()), 'pesan sukses');
    await clean(t, 'A');
  }

  console.log('B. Sudah verifikasi di tab lain, klaim basi saat dimuat');
  {
    const t = await open('?stale=1');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await sim(t.page, 'forced') >= 1, 'saat dimuat → token dipaksa segar');
    ok(await t.page.locator('#vb').count() === 0, 'tanpa banner');
    await fill(t.page); await submit(t.page);
    ok(await adds(t.page) === 1, 'permintaan langsung terkirim tanpa keluar-masuk');
    await clean(t, 'B');
  }

  console.log('C. Fail-closed: reload gagal (offline)');
  {
    const t = await open('?stale=1&failReload=1');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    await fill(t.page); await submit(t.page);
    ok(await adds(t.page) === 0 && await denied(t.page) === 0, 'reload gagal → tidak ada addDoc');
    ok(/belum dapat diperbarui/.test(await t.page.locator('#rm').textContent()), 'pesan jaringan/sesi, permintaan belum dikirim');
    ok(await t.page.locator('#rf button[type=submit]').isEnabled(), 'tombol kirim aktif kembali untuk coba lagi');
    await t.page.evaluate(() => { window.__sim.failReload = false; });
    await submit(t.page);
    ok(await adds(t.page) === 1, 'coba lagi setelah koneksi pulih → terkirim');
    await clean(t, 'C');
  }

  console.log('D. Fail-closed: getIdToken(true) gagal');
  {
    const t = await open('?stale=1&failForce=1');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    await fill(t.page); await submit(t.page);
    ok(await adds(t.page) === 0 && await denied(t.page) === 0, 'refresh token gagal → tidak ada addDoc');
    ok(/belum dapat diperbarui/.test(await t.page.locator('#rm').textContent()), 'pesan jaringan/sesi');
    await clean(t, 'D');
  }

  console.log('E. Fail-closed: server tidak memberi klaim email_verified');
  {
    const t = await open('?stale=1&deny=1');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    await fill(t.page); await submit(t.page);
    ok(await adds(t.page) === 0 && await denied(t.page) === 0, 'klaim tetap false setelah refresh → tidak ada addDoc');
    ok(/belum dapat diperbarui/.test(await t.page.locator('#rm').textContent()), 'pesan jaringan/sesi');
    await clean(t, 'E');
  }

  console.log('F. Provider Google');
  {
    const t = await open('?google=1');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await t.page.locator('#vb').count() === 0, 'Google terverifikasi → tanpa banner');
    await fill(t.page); await submit(t.page);
    ok(await adds(t.page) === 1, 'Google terverifikasi → terkirim');
    await clean(t, 'F1');
    const u = await open('?googleUnverified=1');
    await u.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await u.page.locator('#vb').count() === 1, 'Google belum terverifikasi → banner (tanpa bypass provider)');
    await fill(u.page); await submit(u.page);
    ok(await adds(u.page) === 0 && await denied(u.page) === 0, 'Google belum terverifikasi → tidak ada addDoc');
    await clean(u, 'F2');
  }

  console.log('G. Batas kirim ulang (auth/too-many-requests)');
  {
    const t = await open('?resendLimit=1');
    await t.page.locator('#vbSend').waitFor({ timeout: 5000 });
    await t.page.locator('#vbSend').click(); await t.page.waitForTimeout(400);
    ok(/Terlalu sering/.test(await t.page.locator('#vbm').textContent()), 'pesan tunggu');
    await clean(t, 'G');
  }

  console.log('H. Bahasa EN & pergantian bahasa');
  {
    const t = await open('', 'en');
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(/Please verify your email/.test(await t.page.locator('#vb').textContent()), 'EN: banner bahasa Inggris');
    ok(/Resend verification email/.test(await t.page.locator('#vbSend').textContent()) && /I have verified/.test(await t.page.locator('#vbDone').textContent()), 'EN: label tombol');
    await t.page.locator('#vbSend').click(); await t.page.waitForTimeout(400);
    ok(await sim(t.page, 'langAtResend') === 'en', 'EN: email verifikasi diminta dalam bahasa EN');
    await t.page.locator('.lang button[data-l=id]').click(); await t.page.locator('#vbSend').waitFor({ timeout: 5000 });
    ok(/Kirim ulang email verifikasi/.test(await t.page.locator('#vbSend').textContent()), 'ganti ke ID: label ID');
    await t.page.locator('#vbSend').click(); await t.page.waitForTimeout(400);
    ok(await sim(t.page, 'langAtResend') === 'id', 'ganti ke ID: email verifikasi diminta dalam bahasa ID');
    await clean(t, 'H1');
    const w = await open('', 'xx');
    await w.page.locator('#rf').waitFor({ timeout: 5000 });
    await w.page.locator('#vbSend').click(); await w.page.waitForTimeout(400);
    ok(await sim(w.page, 'langAtResend') === 'id' && /Kirim ulang/.test(await w.page.locator('#vbSend').textContent()), 'locale tersimpan tidak valid → ID untuk UI dan email');
    await clean(w, 'H2');
  }

  console.log('I. Teks persetujuan & label status');
  {
    for (const lang of ['id', 'en']) {
      const t = await open('?anon=1', lang);
      await t.page.locator('#af').waitFor({ timeout: 5000 });
      await t.page.locator('.tabs button[data-m=register]').click();
      const crewTxt = await t.page.locator('#rconsentT').textContent();
      await t.page.locator('input[name=rrole][value=principal]').check();
      const prTxt = await t.page.locator('#rconsentT').textContent();
      ok(lang === 'id' ? /rekrutmen dan penempatan/.test(crewTxt) : /recruitment and placement/.test(crewTxt), `${lang}: teks crew tetap`);
      ok(lang === 'id' ? /menindaklanjuti permintaan tenaga kerja/.test(prTxt) : /follow up on the manpower requests/.test(prTxt), `${lang}: teks principal`);
      ok(!/penagihan|invoic|penyediaan crew|crew supply/i.test(prTxt), `${lang}: teks principal tanpa klaim penagihan/penyediaan crew`);
      await t.page.locator('input[name=rrole][value=crew]').check();
      ok((await t.page.locator('#rconsentT').textContent()) === crewTxt, `${lang}: kembali ke crew → teks crew`);
      await clean(t, `I-${lang}`);
    }
    const src = fs.readFileSync(path.join(ROOT, 'portal/index.html'), 'utf8');
    ok(/reqStatus:'Status permintaan'/.test(src) && /reqStatus:'Request status'/.test(src), 'label status permintaan ID/EN tersedia');
  }

  await browser.close(); server.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
