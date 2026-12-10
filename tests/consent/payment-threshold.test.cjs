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
        big:{principalUid:'p1',principalName:'PT Sintetis (UJI)',amount:1500000000,desc:'Tagihan besar',destId:'acc1',destBank:'BANK SINTETIS',destNumber:'000-111-222',payLink:'',payMethod:'direct',status:'unpaid'},
        legacy:{principalUid:'p1',principalName:'PT Sintetis (UJI)',amount:300000000,desc:'Tagihan besar lama',payLink:'${ML}',status:'unpaid'}},
      payAccounts:{acc1:{bank:'BANK SINTETIS',number:'000-111-222',holder:'PT Osher Samudra Crewing',active:true},acc2:{bank:'BANK LAMA',number:'999-888-777',holder:'PT Osher Samudra Crewing',active:false}},
      payAccountsLog:{},requests:{},crews:{},interviews:{}};
    window.__writes=[]; let n=0;
    export function getFirestore(){return {}}
    export function doc(db,...a){ if(db&&db.col&&!a.length) return {col:db.col,id:'auto'+(++n)}; const p=a.join('/').split('/');return {col:p[0],id:p[1]}}
    export function writeBatch(){const ops=[];return {set(r,v){ops.push(['set',r,v])},update(r,v){ops.push(['update',r,v])},async commit(){for(const [k,r,v] of ops){(S[r.col]=S[r.col]||{}); S[r.col][r.id]=k==='update'?Object.assign(S[r.col][r.id]||{},v):v; window.__writes.push({op:'batch-'+k,col:r.col,id:r.id,v})}}}}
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
    ok(/instruksi biaya OUR/.test(await big.textContent()) && /selisih kurs dan biaya konversi ditanggung pengirim/.test(await big.textContent()), 'tagihan besar → biaya bank OUR & selisih kurs ditanggung pengirim');
    ok(/BANK SINTETIS 000-111-222/.test(await big.textContent()) && /a\.n\. PT Osher Samudra Crewing/.test(await big.textContent()), 'tagihan besar → rekening tujuan a.n. PT');
    const legacy = row(t.page, 'Tagihan besar lama');
    ok(await legacy.locator('a[data-pay]').count() === 0, 'tagihan lama Rp300 juta yang masih punya link Midtrans → link disembunyikan');
    ok(/Transfer langsung/.test(await legacy.textContent()), 'tagihan lama besar → instruksi transfer langsung');
    ok(t.errors.length === 0, `tanpa error JS ${t.errors}`); await t.ctx.close();
  }
  {
    const t = await open('', 'en');
    await t.page.locator('#invs table').waitFor({ timeout: 5000 });
    ok(/Direct transfer to the official PT Osher Samudra Crewing bank account/.test(await row(t.page, 'Tagihan besar').first().textContent()), 'EN: instruksi transfer langsung');
    ok(/charge code OUR/.test(await row(t.page, 'Tagihan besar').first().textContent()), 'EN: charge code OUR');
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
    ok(!(await t.page.locator('#i_vbw').isVisible()) && !(await t.page.locator('#i_vnw').isVisible()), 'tagihan besar → kolom VA bebas-ketik disembunyikan');
    const opts = await t.page.locator('#i_dest option').allTextContents();
    ok(opts.some(o => /BANK SINTETIS 000-111-222/.test(o)) && !opts.some(o => /BANK LAMA/.test(o)), 'pilihan rekening hanya dari registri aktif');
    await t.page.fill('#i_desc', 'Uji besar');
    await t.page.evaluate(ml => { document.getElementById('i_pl').value = ml; }, ML);
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(300);
    ok(/rekening resmi OSC/.test(await t.page.locator('#im').textContent()) && (await t.page.evaluate(() => window.__writes.length)) === 0, 'tanpa memilih rekening → ditolak, tidak ada tulis');
    await t.page.selectOption('#i_dest', 'acc1');
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(400);
    const w = await t.page.evaluate(() => window.__writes);
    ok(w.length === 1 && w[0].v.payLink === '' && w[0].v.payMethod === 'direct' && w[0].v.amount === 100000000, 'tagihan Rp100 juta tersimpan tanpa link Midtrans, payMethod=direct');
    ok(w[0].v.destId === 'acc1' && w[0].v.destBank === 'BANK SINTETIS' && w[0].v.destNumber === '000-111-222' && !('vaNumber' in w[0].v), 'rekening tujuan dari registri (snapshot), tanpa field VA');
    await t.page.locator('#inf').waitFor({ timeout: 5000 });
    await t.page.selectOption('#i_p', 'p1'); await t.page.fill('#i_a', '15000000'); await t.page.fill('#i_desc', 'Uji kecil');
    await t.page.fill('#i_pl', ML);
    await t.page.locator('#inf button[type=submit]').click(); await t.page.waitForTimeout(400);
    const w2 = await t.page.evaluate(() => window.__writes);
    ok(w2.length === 2 && w2[1].v.payLink === ML && w2[1].v.payMethod === 'gateway', 'tagihan Rp15 juta tersimpan dengan link Midtrans');
    ok(t.errors.length === 0, `admin tanpa error JS ${t.errors}`); await t.ctx.close();
  }

  console.log('D. Registri rekening, verifikasi lunas, jurnal');
  {
    const t = await open('?admin=1');
    await t.page.locator('[data-tab=inv]').waitFor({ timeout: 5000 }); await t.page.locator('[data-tab=inv]').click();
    await t.page.locator('#acf').waitFor({ timeout: 5000 });
    { const th = await t.page.locator('#acctc th').allTextContents(); ok(!th.includes('Status lamaran') && th.includes('Status'), 'tabel rekening: kolom "Status", bukan "Status lamaran"'); }
    let answers = [], k2 = 0, confirmOk = true;
    t.page.removeAllListeners('dialog');
    t.page.on('dialog', d => d.type() === 'prompt' ? d.accept(answers[k2++]) : (d.type() === 'confirm' ? (confirmOk ? d.accept() : d.dismiss()) : d.accept()));
    const W = () => t.page.evaluate(() => window.__writes);
    await t.page.fill('#a_b', 'BANK BARU'); await t.page.fill('#a_n', 'abc123');
    await t.page.locator('#acf button[type=submit]').click(); await t.page.waitForTimeout(300);
    ok(/hanya angka/.test(await t.page.locator('#acm').textContent()) && (await W()).length === 0, 'nomor rekening tidak valid → ditolak');
    await t.page.fill('#a_n', '123-456-7890');
    confirmOk = false; await t.page.locator('#acf button[type=submit]').click(); await t.page.waitForTimeout(300);
    ok((await W()).length === 0, 'kepemilikan belum diverifikasi → rekening tidak disimpan');
    confirmOk = true; answers = ['pendek']; k2 = 0;
    await t.page.locator('#acf button[type=submit]').click(); await t.page.waitForTimeout(300);
    ok((await W()).length === 0, 'catatan verifikasi terlalu pendek → tidak disimpan');
    answers = ['Rekening koran sintetis dicek 10/12/2026']; k2 = 0;
    await t.page.locator('#acf button[type=submit]').click(); await t.page.waitForTimeout(500);
    let w = await W(); const log = w.find(x => x.col === 'payAccountsLog'), acc = w.find(x => x.col === 'payAccounts');
    ok(w.length === 2 && log && acc && acc.v.logId === log.id && log.v.accountId === acc.id, 'registri: rekening + log audit dalam satu batch, saling terikat');
    ok(acc.v.holder === 'PT Osher Samudra Crewing' && acc.v.ownershipVerified === true && /Rekening koran/.test(acc.v.ownershipNote) && log.v.ownershipVerified === true, 'registri: atas nama PT + verifikasi kepemilikan tercatat');
    await t.page.locator('[data-tab=inv]').waitFor({ timeout: 5000 });
    // Lunas: jumlah tidak cocok → tidak ditulis
    let before = (await W()).length; answers = ['TRX sintetis 01', '2026-12-10', '1.400.000.000']; k2 = 0;
    await t.page.locator('tr', { hasText: 'Tagihan besar' }).first().locator('[data-paid]').click(); await t.page.waitForTimeout(500);
    ok((await W()).length === before, 'lunas: jumlah masuk ≠ tagihan → tidak ditandai lunas');
    answers = ['TRX sintetis 01', '2026-12-10', '1.500.000.000']; k2 = 0;
    await t.page.locator('tr', { hasText: 'Tagihan besar' }).first().locator('[data-paid]').click(); await t.page.waitForTimeout(600);
    w = (await W()).slice(before);
    const j = w.find(x => x.col === 'invoiceJournal'), bc = w.find(x => x.col === 'bankCredits'), u = w.find(x => x.col === 'invoices');
    ok(w.length === 3 && j && bc && u && w.every(x => x.op.startsWith('batch')), 'lunas: jurnal + klaim referensi bank + tagihan dalam satu batch');
    ok(j.v.action === 'paid' && j.v.invoiceId === 'big' && j.v.bankRef === 'TRX-SINTETIS-01' && bc.id === 'acc1__TRX-SINTETIS-01' && bc.v.journalId === j.id, 'lunas: jurnal paid, referensi kanonik, klaim sekali pakai per rekening (acc1__TRX-SINTETIS-01)');
    ok(u.v.status === 'paid' && u.v.bankRef === 'TRX-SINTETIS-01' && u.v.bankRefKey === u.v.bankRef && u.v.receivedAmount === 1500000000 && u.v.verifiedBy === 'tinupatta@gmail.com' && u.v.journalId === j.id, 'lunas: bukti kredit + verifiedBy + journalId tersimpan');
    // Pembatalan lunas: wajib alasan, tercatat di jurnal, bukti lama tidak dihapus
    await t.page.locator('[data-tab=inv]').click(); await t.page.locator('#ilist').waitFor({ timeout: 5000 });
    before = (await W()).length; answers = ['x']; k2 = 0;
    await t.page.locator('tr', { hasText: 'Tagihan besar' }).first().locator('[data-unpaid]').click(); await t.page.waitForTimeout(400);
    ok((await W()).length === before, 'batal lunas: alasan terlalu pendek → tidak ditulis');
    answers = ['Referensi salah input']; k2 = 0;
    await t.page.locator('tr', { hasText: 'Tagihan besar' }).first().locator('[data-unpaid]').click(); await t.page.waitForTimeout(600);
    w = (await W()).slice(before); const jr = w.find(x => x.col === 'invoiceJournal'), ur = w.find(x => x.col === 'invoices');
    ok(w.length === 2 && jr && jr.v.action === 'reverse' && jr.v.reason === 'Referensi salah input' && ur.v.status === 'unpaid' && ur.v.journalId === jr.id && !('bankRef' in ur.v), 'batal lunas: jurnal reverse + alasan; bukti lama tidak diubah');
    ok(t.errors.length === 0, `registri tanpa error JS ${t.errors}`); await t.ctx.close();
  }

  console.log('C. Beranda');
  {
    const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(/Tagihan di bawah Rp100 juta dapat dibayar online melalui Midtrans/.test(src) && /Rp100 juta ke atas dibayar melalui transfer bank langsung/.test(src), 'teks cara bayar ID');
    ok(/Invoices below Rp100 million can be paid online through Midtrans/.test(src) && /direct bank transfer to the official PT Osher Samudra Crewing account/.test(src), 'teks cara bayar EN');
    const rules = fs.readFileSync(path.join(ROOT, 'firebase/firestore.rules'), 'utf8');
    ok(/d\.amount < 100000000/.test(rules) && /okDestIssue/.test(rules) && /invoiceJournal/.test(rules) && /bankCredits/.test(rules) && /ownershipVerified/.test(rules), 'aturan Firestore menegakkan batas, registri, jurnal, anti-replay, kepemilikan');
  }

  await browser.close(); server.close();
  console.log(`\n${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
