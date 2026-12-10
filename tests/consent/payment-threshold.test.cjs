// Uji skema pembayaran (Direktur, 10 Des 2026): tagihan >= Rp100.000.000 wajib transfer langsung ke rekening
// PT Osher Samudra Crewing; link Midtrans hanya untuk tagihan < Rp100.000.000.
//   node tests/consent/payment-threshold.test.cjs
// Firebase diganti modul tiruan (data sintetis, tanpa jaringan). Aturan Firestore diuji terpisah di firebase/test.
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

const ML = 'https://app.midtrans.com/payment-links/sintetis';
const FB = {
  'firebase-app.js': `export function initializeApp(c){return {}}`,
  'firebase-auth.js': `
    const Q=new URLSearchParams(location.search); const admin=Q.has('admin');
    const U={uid:admin?'uid-admin':'p1',email:admin?'tinupatta@gmail.com':'p1@example.test',emailVerified:true,providerData:[{providerId:'password'}],
      async reload(){}, async getIdTokenResult(){return {claims:{email_verified:true}}}, async getIdToken(){return 't'}};
    export function getAuth(){return {}} export function onAuthStateChanged(a,cb){setTimeout(()=>cb(U),0);return()=>{}}
    export class GoogleAuthProvider{} export async function signInWithPopup(){} export async function signInWithEmailAndPassword(){}
    export async function createUserWithEmailAndPassword(){} export async function sendEmailVerification(){} export async function sendPasswordResetEmail(){}
    export async function signOut(){} export async function deleteUser(){}`,
  'firebase-firestore.js': `
    const S=window.__db={users:{'uid-admin':{role:'admin',name:'Admin'},p1:{role:'principal',name:'Principal Sintetis',company:'PT Sintetis (UJI)'}},
      invoices:{
        small:{principalUid:'p1',principalName:'PT Sintetis (UJI)',amount:25000000,desc:'Tagihan kecil',payLink:'${ML}',status:'unpaid'},
        big:{principalUid:'p1',principalName:'PT Sintetis (UJI)',amount:1500000000,desc:'Tagihan besar',vaBank:'BANK SINTETIS',vaNumber:'000-SINTETIS',payLink:'',payMethod:'direct',status:'unpaid'},
        legacy:{principalUid:'p1',principalName:'PT Sintetis (UJI)',amount:300000000,desc:'Tagihan besar lama',payLink:'${ML}',status:'unpaid'}},
      requests:{},crews:{},interviews:{}};
    window.__writes=[]; let n=0;
    export function getFirestore(){return {}}
    export function doc(db,...a){const p=a.join('/').split('/');return {col:p[0],id:p[1]}}
    export function collection(db,c){return {col:c}} export function query(c){return c} export function where(){return {}}
    const snap=c=>{const docs=Object.entries(S[c.col]||{}).map(([id,v])=>({id,data:()=>v}));return {docs,forEach:f=>docs.forEach(f),empty:!docs.length,size:docs.length}};
    export async function getDocs(c){return snap(c)}
    export async function getDoc(r){const v=(S[r.col]||{})[r.id];return {exists:()=>!!v,data:()=>v,id:r.id}}
    export async function addDoc(c,v){const id='new'+(++n);(S[c.col]=S[c.col]||{})[id]=v;window.__writes.push({op:'add',col:c.col,v});return {id}}
    export async function updateDoc(r,v){Object.assign(S[r.col][r.id],v);window.__writes.push({op:'update',col:r.col,id:r.id,v})}
    export async function setDoc(r,v){(S[r.col]=S[r.col]||{})[r.id]=v} export async function deleteDoc(){}
    export function serverTimestamp(){return null} export function arrayUnion(){return []} export function arrayRemove(){return []}`
};

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok:', m); } else { fail++; console.log('  GAGAL:', m); } };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  const open = async (qs, lang = 'id') => {
    const ctx = await browser.newContext({ locale: 'id-ID' }); const errors = [];
    await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue();
      const m = u.match(/gstatic\.com\/firebasejs\/[\d.]+\/(firebase-(app|auth|firestore)\.js)/);
      if (m) return r.fulfill({ status: 200, contentType: 'application/javascript', body: FB[m[1]] }); return r.abort(); });
    await ctx.addInitScript(l => { try { localStorage.setItem('osc-lang', l); } catch (e) {} }, lang);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e)));
    page.on('dialog', d => { page.__dialogs = (page.__dialogs || []).concat(d.message()); d.dismiss(); });
    await page.goto(base + '/portal/' + qs, { waitUntil: 'load' });
    return { ctx, page, errors };
  };
  const row = (p, desc) => p.locator('tr', { hasText: desc });

  console.log('A. Tampilan principal');
  {
    const t = await open('');
    await t.page.locator('#invs table').waitFor({ timeout: 5000 });
    ok(await row(t.page, 'Tagihan kecil').locator('a[data-pay]').count() === 1, 'tagihan Rp25 juta → tombol bayar Midtrans tampil');
    const big = row(t.page, 'Tagihan besar').first();
    ok(await big.locator('a[data-pay]').count() === 0, 'tagihan Rp1,5 miliar → TANPA tombol Midtrans');
    ok(/Transfer langsung ke rekening resmi PT Osher Samudra Crewing/.test(await big.textContent()), 'tagihan besar → instruksi transfer langsung');
    ok(/BANK SINTETIS 000-SINTETIS/.test(await big.textContent()) && /a\.n\. PT Osher Samudra Crewing/.test(await big.textContent()), 'tagihan besar → rekening tujuan a.n. PT');
    const legacy = row(t.page, 'Tagihan besar lama');
    ok(await legacy.locator('a[data-pay]').count() === 0, 'tagihan lama Rp300 juta yang masih punya link Midtrans → link disembunyikan');
    ok(/Transfer langsung/.test(await legacy.textContent()), 'tagihan lama besar → instruksi transfer langsung');
    ok(t.errors.length === 0, `tanpa error JS ${t.errors}`); await t.ctx.close();
  }
  {
    const t = await open('', 'en');
    await t.page.locator('#invs table').waitFor({ timeout: 5000 });
    ok(/Direct transfer to the official PT Osher Samudra Crewing bank account/.test(await row(t.page, 'Tagihan besar').first().textContent()), 'EN: instruksi transfer langsung');
    ok(t.errors.length === 0, `EN tanpa error JS ${t.errors}`); await t.ctx.close();
  }

  console.log('B. Admin membuat tagihan');
  {
    const t = await open('?admin=1');
    await t.page.locator('[data-tab=inv]').waitFor({ timeout: 5000 }); await t.page.locator('[data-tab=inv]').click();
    await t.page.locator('#inf').waitFor({ timeout: 5000 });
    ok(await t.page.locator('tr', { hasText: 'Tagihan besar' }).first().locator('[data-link]').count() === 0, 'admin: tombol link Midtrans tidak ada pada tagihan besar');
    ok(await t.page.locator('tr', { hasText: 'Tagihan kecil' }).locator('[data-link]').count() === 1, 'admin: tombol link Midtrans ada pada tagihan kecil');
    await t.page.selectOption('#i_p', 'p1');
    await t.page.fill('#i_a', '99999999');
    ok(await t.page.locator('#i_plw').isVisible() && !(await t.page.locator('#i_dn').isVisible()), 'Rp99.999.999 → kolom link Midtrans tampil');
    await t.page.fill('#i_a', '100000000');
    ok(!(await t.page.locator('#i_plw').isVisible()) && await t.page.locator('#i_dn').isVisible(), 'Rp100.000.000 → kolom Midtrans disembunyikan, catatan transfer langsung tampil');
    ok((await t.page.locator('#l_vn').textContent()).includes('rekening tujuan'), 'label berubah ke rekening tujuan');
    await t.page.fill('#i_desc', 'Uji besar');
    await t.page.evaluate(ml => { document.getElementById('i_pl').value = ml; }, ML);
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(300);
    ok(/rekening tujuan/.test(await t.page.locator('#im').textContent()) && (await t.page.evaluate(() => window.__writes.length)) === 0, 'tanpa rekening tujuan → ditolak, tidak ada tulis');
    await t.page.fill('#i_vb', 'BANK SINTETIS'); await t.page.fill('#i_vn', '000-SINTETIS');
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(400);
    const w = await t.page.evaluate(() => window.__writes);
    ok(w.length === 1 && w[0].v.payLink === '' && w[0].v.payMethod === 'direct' && w[0].v.amount === 100000000, 'tagihan Rp100 juta tersimpan tanpa link Midtrans, payMethod=direct');
    await t.page.locator('#inf').waitFor({ timeout: 5000 });
    await t.page.selectOption('#i_p', 'p1'); await t.page.fill('#i_a', '15000000'); await t.page.fill('#i_desc', 'Uji kecil');
    await t.page.fill('#i_pl', ML);
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(400);
    const w2 = await t.page.evaluate(() => window.__writes);
    ok(w2.length === 2 && w2[1].v.payLink === ML && w2[1].v.payMethod === 'gateway', 'tagihan Rp15 juta tersimpan dengan link Midtrans');
    ok(t.errors.length === 0, `admin tanpa error JS ${t.errors}`); await t.ctx.close();
  }

  console.log('C. Beranda');
  {
    const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(/Tagihan di bawah Rp100 juta dapat dibayar online melalui Midtrans/.test(src) && /Rp100 juta ke atas dibayar melalui transfer bank langsung/.test(src), 'teks cara bayar ID');
    ok(/Invoices below Rp100 million can be paid online through Midtrans/.test(src) && /direct bank transfer to the official PT Osher Samudra Crewing account/.test(src), 'teks cara bayar EN');
    const rules = fs.readFileSync(path.join(ROOT, 'firebase/firestore.rules'), 'utf8');
    ok(/amount < 100000000/.test(rules), 'aturan Firestore menegakkan batas Rp100 juta');
  }

  await browser.close(); server.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
