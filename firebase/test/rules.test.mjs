// Uji aturan Firestore Portal OSC dengan data sintetis (tanpa data pribadi asli).
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp, writeBatch, getDocs } from 'firebase/firestore';

let env;
const ADMIN = { email: 'tinupatta@gmail.com', email_verified: true };
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-osc', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const db = (uid, token) => env.authenticatedContext(uid, token).firestore();
const seed = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
const userDoc = (role, email) => ({ role, name: 'Uji', email, phone: '0800', company: 'PT Uji', country: 'ID', consent: true, consentAt: serverTimestamp(), createdAt: serverTimestamp(), lang: 'id' });

test('pendaftaran: peran admin tidak bisa dibuat sendiri', async () => {
  await assertFails(setDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), userDoc('admin', 'a@x.id')));
  await assertSucceeds(setDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), userDoc('crew', 'a@x.id')));
});
test('pendaftaran: email harus sama dengan email akun dan tanpa field asing', async () => {
  await assertFails(setDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), userDoc('crew', 'lain@x.id')));
  await assertFails(setDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), { ...userDoc('crew', 'a@x.id'), approved: true }));
});
test('pengguna tidak bisa mengganti peran sendiri', async () => {
  await seed(f => setDoc(doc(f, 'users/u1'), userDoc('crew', 'a@x.id')));
  await assertFails(updateDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), { role: 'principal' }));
  await assertSucceeds(updateDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1'), { phone: '0811' }));
});
test('pengguna boleh menghapus akunnya sendiri (UU PDP), bukan akun orang lain', async () => {
  await seed(async f => { await setDoc(doc(f, 'users/u1'), userDoc('crew', 'a@x.id')); await setDoc(doc(f, 'users/u2'), userDoc('crew', 'b@x.id')); });
  await assertFails(deleteDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u2')));
  await assertSucceeds(deleteDoc(doc(db('u1', { email: 'a@x.id' }), 'users/u1')));
});
test('crew tidak bisa mengubah status/sharedWith miliknya', async () => {
  await seed(async f => { await setDoc(doc(f, 'users/c1'), userDoc('crew', 'c@x.id')); await setDoc(doc(f, 'crews/c1'), { name: 'C', email: 'c@x.id', status: 'baru', sharedWith: [] }); });
  const d = db('c1', { email: 'c@x.id' });
  await assertFails(updateDoc(doc(d, 'crews/c1'), { status: 'diterima' }));
  await assertFails(updateDoc(doc(d, 'crews/c1'), { sharedWith: ['p1'] }));
  await assertSucceeds(updateDoc(doc(d, 'crews/c1'), { position: 'AB', notes: 'ok' }));
});
test('principal hanya bisa membaca crew yang dibagikan kepadanya', async () => {
  await seed(async f => {
    await setDoc(doc(f, 'users/p1'), userDoc('principal', 'p1@x.id')); await setDoc(doc(f, 'users/p2'), userDoc('principal', 'p2@x.id'));
    await setDoc(doc(f, 'crews/c1'), { name: 'C', status: 'interview', sharedWith: ['p1'] });
    await setDoc(doc(f, 'crews/c1/files/f1'), { name: 'cv.pdf', type: 'application/pdf', size: 10, data: 'data:application/pdf;base64,AAAA' });
  });
  await assertSucceeds(getDoc(doc(db('p1', { email: 'p1@x.id' }), 'crews/c1')));
  await assertSucceeds(getDoc(doc(db('p1', { email: 'p1@x.id' }), 'crews/c1/files/f1')));
  await assertFails(getDoc(doc(db('p2', { email: 'p2@x.id' }), 'crews/c1')));
  await assertFails(getDoc(doc(db('p2', { email: 'p2@x.id' }), 'crews/c1/files/f1')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'crews/c1')));
});
test('unggah dokumen: hanya PDF/gambar, ukuran dibatasi', async () => {
  await seed(f => setDoc(doc(f, 'users/c1'), userDoc('crew', 'c@x.id')));
  const d = db('c1', { email: 'c@x.id' });
  const ok = { name: 'cv.pdf', type: 'application/pdf', size: 3, data: 'data:application/pdf;base64,AAAA', createdAt: serverTimestamp() };
  await assertSucceeds(addDoc(collection(d, 'crews/c1/files'), ok));
  await assertFails(addDoc(collection(d, 'crews/c1/files'), { ...ok, type: 'text/html', data: 'data:text/html;base64,PHNjcmlwdD4=' }));
  await assertFails(addDoc(collection(d, 'crews/c1/files'), { ...ok, data: 'data:application/pdf;base64,' + 'A'.repeat(900001) }));
  await assertFails(addDoc(collection(db('c2', { email: 'z@x.id' }), 'crews/c1/files'), ok));
});
test('permintaan crew: principal wajib email terverifikasi', async () => {
  await seed(f => setDoc(doc(f, 'users/p1'), userDoc('principal', 'p1@x.id')));
  const r = { principalUid: 'p1', principalName: 'PT Uji', email: 'p1@x.id', phone: '', vessel: 'MV Uji', rank: 'AB', qty: 2, joinDate: '', salary: '', notes: '', status: 'baru', createdAt: serverTimestamp() };
  await assertFails(addDoc(collection(db('p1', { email: 'p1@x.id', email_verified: false }), 'requests'), r));
  await assertSucceeds(addDoc(collection(db('p1', { email: 'p1@x.id', email_verified: true }), 'requests'), r));
  await assertFails(addDoc(collection(db('p1', { email: 'p1@x.id', email_verified: true }), 'requests'), { ...r, status: 'disetujui' }));
});
test('tagihan: hanya admin yang menulis; link bayar wajib domain Midtrans', async () => {
  await seed(f => setDoc(doc(f, 'users/p1'), userDoc('principal', 'p1@x.id')));
  const inv = { principalUid: 'p1', principalName: 'PT Uji', amount: 10000, status: 'unpaid' };
  await assertFails(addDoc(collection(db('p1', { email: 'p1@x.id', email_verified: true }), 'invoices'), inv));
  await assertFails(addDoc(collection(db('x', { email: 'tinupatta@gmail.com', email_verified: false }), 'invoices'), inv));
  await assertSucceeds(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, payLink: 'https://app.midtrans.com/payment-links/abc' }));
  await assertFails(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, payLink: 'https://evil.example/pay' }));
});
// ---------- Skema pembayaran (Direktur 10 Des 2026; PR #36) — data sintetis, nomor rekening fiktif ----------
const ML = 'https://app.midtrans.com/payment-links/abc';
const ACC1 = { bank: 'BANK UJI', number: '000-111-222', holder: 'PT Osher Samudra Crewing', active: true };
const seedAccts = () => seed(async f => {
  await setDoc(doc(f, 'payAccounts/acc1'), ACC1);
  await setDoc(doc(f, 'payAccounts/acc2'), { ...ACC1, number: '999-888-777', active: false });
});
const base = { principalUid: 'p1', principalName: 'PT Uji', status: 'unpaid' };
const direct = (o = {}) => ({ ...base, amount: 150000000, payMethod: 'direct', payLink: '', destId: 'acc1', destBank: 'BANK UJI', destNumber: '000-111-222', ...o });
const A = () => db('a', ADMIN);

test('tagihan: jumlah wajib bilangan bulat positif', async () => {
  for (const amount of [0, -5, '5000', 1.5, null]) await assertFails(addDoc(collection(A(), 'invoices'), { ...base, amount }));
  await assertFails(addDoc(collection(A(), 'invoices'), { ...base }));
  await assertSucceeds(addDoc(collection(A(), 'invoices'), { ...base, amount: 10000 }));
});
test('tagihan: batas Rp100 juta untuk link Midtrans dan metode', async () => {
  await seedAccts();
  await assertSucceeds(addDoc(collection(A(), 'invoices'), { ...base, amount: 99999999, payMethod: 'gateway', payLink: ML }));
  await assertSucceeds(addDoc(collection(A(), 'invoices'), { ...base, amount: 99999999, payLink: ML }));
  await assertFails(addDoc(collection(A(), 'invoices'), { ...base, amount: 100000000, payMethod: 'gateway', payLink: ML }));
  await assertFails(addDoc(collection(A(), 'invoices'), { ...base, amount: 100000000, payMethod: 'gateway', payLink: '' }));
  await assertFails(addDoc(collection(A(), 'invoices'), { ...base, amount: 2500000000 }));
  await assertFails(addDoc(collection(A(), 'invoices'), { ...base, amount: 5000, payMethod: 'lainnya' }));
  await assertSucceeds(addDoc(collection(A(), 'invoices'), direct({ amount: 100000000 })));
  await assertSucceeds(addDoc(collection(A(), 'invoices'), direct({ amount: 2500000000 })));
  await assertSucceeds(addDoc(collection(A(), 'invoices'), direct({ amount: 5000000 })));
});
test('tagihan transfer langsung: rekening wajib dari registri aktif dan cocok', async () => {
  await seedAccts();
  await assertFails(addDoc(collection(A(), 'invoices'), direct({ payLink: ML })));
  await assertFails(addDoc(collection(A(), 'invoices'), direct({ destId: 'acc2', destNumber: '999-888-777' })));
  await assertFails(addDoc(collection(A(), 'invoices'), direct({ destNumber: '000-111-999' })));
  await assertFails(addDoc(collection(A(), 'invoices'), direct({ destBank: 'BANK LAIN' })));
  await assertFails(addDoc(collection(A(), 'invoices'), direct({ destId: 'tidak-ada' })));
  const { destId, ...noDest } = direct(); await assertFails(addDoc(collection(A(), 'invoices'), noDest));
  await assertFails(addDoc(collection(db('p1', { email: 'p1@x.id', email_verified: true }), 'invoices'), direct()));
});
test('tagihan: tidak bisa dilewati lewat perubahan jumlah/metode/rekening', async () => {
  await seedAccts();
  await seed(async f => {
    await setDoc(doc(f, 'invoices/big'), direct());
    await setDoc(doc(f, 'invoices/small'), { ...base, amount: 25000000, payMethod: 'gateway', payLink: ML });
    await setDoc(doc(f, 'invoices/legacy'), { ...base, amount: 10000, payLink: '' });
  });
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { payLink: ML }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { payMethod: 'gateway' }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { amount: 160000000 }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { destId: 'acc2', destNumber: '999-888-777' }));
  await assertFails(updateDoc(doc(A(), 'invoices/small'), { amount: 100000000 }));
  await assertFails(updateDoc(doc(A(), 'invoices/small'), { amount: 100000000, payLink: '' }));
  await assertSucceeds(updateDoc(doc(A(), 'invoices/small'), { payLink: '' }));
  await assertSucceeds(updateDoc(doc(A(), 'invoices/legacy'), { status: 'paid', paidNote: 'uji' }));
  // rekening dinonaktifkan belakangan: tagihan lama tidak bisa diubah lagi (harus dibatalkan & dibuat ulang)
  await seed(f => setDoc(doc(f, 'payAccounts/acc1'), { ...ACC1, active: false }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { due: '2027-01-01' }));
});
test('tagihan transfer langsung: lunas wajib bukti kredit rekening terverifikasi', async () => {
  await seedAccts();
  await seed(f => setDoc(doc(f, 'invoices/big'), direct()));
  const ok = { status: 'paid', bankRef: 'TRX-UJI-01', creditDate: '2026-12-10', receivedAmount: 150000000, verifiedBy: 'tinupatta@gmail.com' };
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { status: 'paid' }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { ...ok, receivedAmount: 149000000 }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { ...ok, verifiedBy: 'orang@lain.id' }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { ...ok, creditDate: '10/12/2026' }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { ...ok, bankRef: 'x' }));
  await assertFails(updateDoc(doc(A(), 'invoices/big'), { ...ok, status: 'lunas' }));
  await assertSucceeds(updateDoc(doc(A(), 'invoices/big'), ok));
  await assertSucceeds(updateDoc(doc(A(), 'invoices/big'), { status: 'unpaid', paidAt: null, paidNote: null }));
});
test('registri rekening: hanya admin, wajib log audit dalam batch, tanpa hapus', async () => {
  const P = db('p1', { email: 'p1@x.id', email_verified: true });
  await seed(f => setDoc(doc(f, 'users/p1'), userDoc('principal', 'p1@x.id')));
  const write = async (d, acc = {}, log = {}) => { const b = writeBatch(d); const lr = doc(collection(d, 'payAccountsLog')); const ar = doc(d, 'payAccounts/accN');
    b.set(lr, { accountId: 'accN', action: 'create', bank: 'BANK UJI', number: '123-456-789', active: true, at: serverTimestamp(), by: 'tinupatta@gmail.com', ...log });
    b.set(ar, { bank: 'BANK UJI', number: '123-456-789', holder: 'PT Osher Samudra Crewing', active: true, note: '', updatedAt: serverTimestamp(), updatedBy: 'tinupatta@gmail.com', logId: lr.id, ...acc });
    return b.commit(); };
  await assertFails(setDoc(doc(A(), 'payAccounts/x'), { bank: 'B', number: '123456', holder: 'PT Osher Samudra Crewing', active: true, updatedAt: serverTimestamp(), updatedBy: 'tinupatta@gmail.com', logId: 'tidak-ada' }));
  await assertFails(write(A(), { holder: 'Pribadi' }));
  await assertFails(write(A(), { number: 'abc' }));
  await assertFails(write(A(), {}, { number: '000-000-000' }));
  await assertFails(write(P));
  await assertSucceeds(write(A()));
  await assertFails(getDoc(doc(P, 'payAccounts/accN')));
  await assertSucceeds(getDoc(doc(A(), 'payAccounts/accN')));
  await assertFails(deleteDoc(doc(A(), 'payAccounts/accN')));
  const logs = await getDocs(collection(A(), 'payAccountsLog'));
  await assertFails(updateDoc(doc(A(), 'payAccountsLog/' + logs.docs[0].id), { number: '1' }));
  await assertFails(deleteDoc(doc(A(), 'payAccountsLog/' + logs.docs[0].id)));
});
test('principal hanya melihat tagihannya sendiri', async () => {
  await seed(async f => { await setDoc(doc(f, 'invoices/i1'), { principalUid: 'p1', amount: 1, status: 'unpaid' }); });
  await assertSucceeds(getDoc(doc(db('p1', { email: 'p1@x.id' }), 'invoices/i1')));
  await assertFails(getDoc(doc(db('p2', { email: 'p2@x.id' }), 'invoices/i1')));
});
test('koleksi tak dikenal tertutup', async () => {
  await assertFails(setDoc(doc(db('u1', { email: 'a@x.id' }), 'misc/x'), { a: 1 }));
});
