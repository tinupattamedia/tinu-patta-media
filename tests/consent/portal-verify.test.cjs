// Uji UX verifikasi email principal (issue #33). Jalankan dari root repo:
//   node tests/consent/portal-verify.test.cjs
// Firebase diganti modul tiruan (identitas & data sintetis, tanpa jaringan). Semua permintaan eksternal diblokir.
// Skenario: principal email/kata sandi belum terverifikasi → banner verifikasi, kirim permintaan ditolak di klien
// dengan pesan jelas (tanpa memanggil Firestore); setelah "verifikasi" (reload membalik emailVerified) dan klaim token
// masih basi → portal memaksa getIdToken(true) lalu permintaan terkirim. Juga: teks persetujuan khusus principal.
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

const FB = {
  'firebase-app.js': `export function initializeApp(c){return {options:c}}`,
  'firebase-auth.js': `
    const L=[];const S=window.__sim={reloads:0,forced:0,resent:0,verifiedOnServer:false,claimVerified:false};
    const U={uid:'uid-principal-sintetis',email:'principal.sintetis@example.test',emailVerified:false,providerData:[{providerId:'password'}],
      async reload(){S.reloads++; this.emailVerified=S.verifiedOnServer;},
      async getIdTokenResult(){return {claims:{email_verified:S.claimVerified}}},
      async getIdToken(force){if(force){S.forced++; S.claimVerified=this.emailVerified;} return 'tok'}};
    const Q=new URLSearchParams(location.search); if(Q.has('stale')){S.verifiedOnServer=true;U.emailVerified=true;}
    let cur=Q.has('anon')?null:U;
    export function getAuth(){return {}}
    export function onAuthStateChanged(a,cb){L.push(cb);setTimeout(()=>cb(cur),0);return()=>{}}
    export class GoogleAuthProvider{}
    export async function signInWithPopup(){throw Object.assign(new Error('popup'),{code:'auth/popup-closed-by-user'})}
    export async function signInWithEmailAndPassword(){throw Object.assign(new Error('bad'),{code:'auth/invalid-credential'})}
    export async function createUserWithEmailAndPassword(){throw Object.assign(new Error('x'),{code:'auth/operation-not-allowed'})}
    export async function sendEmailVerification(){S.resent++} export async function sendPasswordResetEmail(){}
    export async function signOut(){cur=null;L.forEach(cb=>cb(null))} export async function deleteUser(){}`,
  'firebase-firestore.js': `
    const S=()=>window.__sim; window.__adds=0;
    export function getFirestore(){return {}} export function doc(...a){return {path:a.slice(1).join('/')}}
    export async function getDoc(r){ if(r.path==='users/uid-principal-sintetis') return {exists:()=>true,data:()=>({role:'principal',name:'Principal Sintetis',company:'PT Sintetis (UJI)',phone:'+620000'})};
      return {exists:()=>false,data:()=>undefined} }
    export async function setDoc(){} export async function updateDoc(){} export async function deleteDoc(){}
    export async function addDoc(){ if(!S().claimVerified) throw Object.assign(new Error('pd'),{code:'permission-denied'}); window.__adds++; return {id:'x'} }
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
  const open = async () => {
    const ctx = await browser.newContext({ locale: 'id-ID' }); const errors = [], ext = [];
    await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue();
      const m = u.match(/gstatic\.com\/firebasejs\/[\d.]+\/(firebase-(app|auth|firestore)\.js)/);
      if (m) return r.fulfill({ status: 200, contentType: 'application/javascript', body: FB[m[1]] });
      ext.push(u); return r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    return { ctx, page, errors, ext };
  };
  const fill = async p => { await p.fill('#r_v', 'Kapal Sintetis'); await p.fill('#r_r', 'AB'); await p.fill('#r_q', '2'); };

  // 1. Principal belum terverifikasi
  {
    const t = await open();
    await t.page.goto(base + '/portal/', { waitUntil: 'load' });
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await t.page.locator('#vb').count() === 1, 'banner verifikasi tampil di dasbor principal');
    ok(/Verifikasi email Anda dulu/.test(await t.page.locator('#vb').textContent()), 'banner berisi petunjuk verifikasi');
    await fill(t.page); await t.page.locator('#rf button[type=submit]').click(); await t.page.waitForTimeout(300);
    const rm = await t.page.locator('#rm').textContent();
    ok(/Verifikasi email Anda dulu/.test(rm) && !/^Akses ditolak\.$/.test(rm.trim()), 'kirim sebelum verifikasi → pesan jelas, bukan "Akses ditolak."');
    ok(await t.page.evaluate(() => window.__adds) === 0, 'tidak ada tulis Firestore sebelum verifikasi');
    await t.page.locator('#vbSend').click(); await t.page.waitForTimeout(200);
    ok(await t.page.evaluate(() => window.__sim.resent) === 1, 'tombol kirim ulang memanggil sendEmailVerification');
    await t.page.locator('#vbDone').click(); await t.page.waitForTimeout(200);
    ok(/belum terverifikasi/.test(await t.page.locator('#vbm').textContent()), '"Saya sudah verifikasi" sebelum klik tautan → belum terverifikasi');

    // 2. Pengguna mengklik tautan (server: verified), klaim token masih basi
    await t.page.evaluate(() => { window.__sim.verifiedOnServer = true; });
    await t.page.locator('#vbDone').click(); await t.page.waitForTimeout(300);
    ok(/Email terverifikasi/.test(await t.page.locator('#vb').textContent()), 'setelah verifikasi → konfirmasi terverifikasi');
    ok(await t.page.evaluate(() => window.__sim.forced) === 1, 'token dipaksa diperbarui (getIdToken(true)) satu kali');
    await fill(t.page); await t.page.locator('#rf button[type=submit]').click(); await t.page.waitForTimeout(400);
    ok(await t.page.evaluate(() => window.__adds) === 1, 'permintaan terkirim tanpa keluar-masuk');
    ok(/Permintaan terkirim/.test(await t.page.locator('#rm').textContent()), 'pesan sukses tampil');
    ok(t.errors.length === 0, `tanpa error JS ${t.errors}`);
    ok(!t.ext.some(u => /identitytoolkit|securetoken|firestore\.googleapis/.test(u)), 'tanpa panggilan ke Firebase asli');
    await t.ctx.close();
  }

  // 3. Sudah verifikasi (mis. di tab lain) tetapi klaim token basi saat halaman dimuat → diperbarui otomatis
  {
    const t = await open();
    await t.page.goto(base + '/portal/?stale=1', { waitUntil: 'load' });
    await t.page.locator('#rf').waitFor({ timeout: 5000 });
    ok(await t.page.evaluate(() => window.__sim.forced) === 1, 'klaim basi saat dimuat → getIdToken(true)');
    ok(await t.page.locator('#vb').count() === 0, 'tanpa banner bila sudah terverifikasi');
    await fill(t.page); await t.page.locator('#rf button[type=submit]').click(); await t.page.waitForTimeout(400);
    ok(await t.page.evaluate(() => window.__adds) === 1, 'permintaan langsung terkirim');
    ok(t.errors.length === 0, `tanpa error JS ${t.errors}`);
    await t.ctx.close();
  }

  // 4. Formulir daftar: teks persetujuan khusus principal
  {
    const t = await open();
    await t.page.goto(base + '/portal/?anon=1', { waitUntil: 'load' });
    await t.page.locator('#af').waitFor({ timeout: 5000 });
    await t.page.locator('.tabs button[data-m=register]').click();
    const crewTxt = await t.page.locator('#rconsentT').textContent();
    await t.page.locator('input[name=rrole][value=principal]').check();
    const prTxt = await t.page.locator('#rconsentT').textContent();
    ok(/rekrutmen dan penempatan/.test(crewTxt), 'teks persetujuan calon crew tetap');
    ok(/penyediaan crew, komunikasi, dan penagihan/.test(prTxt), 'teks persetujuan principal berbeda');
    await t.page.locator('input[name=rrole][value=crew]').check();
    ok((await t.page.locator('#rconsentT').textContent()) === crewTxt, 'kembali ke crew → teks crew');
    ok(t.errors.length === 0, `tanpa error JS ${t.errors}`);
    await t.ctx.close();
  }

  await browser.close(); server.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
