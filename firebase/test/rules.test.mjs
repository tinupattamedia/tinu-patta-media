// Uji aturan Firestore Portal OSC dengan data sintetis (tanpa data pribadi asli).
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';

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
test('tagihan: >= Rp100 juta wajib transfer langsung (tanpa link Midtrans)', async () => {
  const ml = 'https://app.midtrans.com/payment-links/abc';
  const inv = { principalUid: 'p1', principalName: 'PT Uji', status: 'unpaid' };
  await assertSucceeds(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: 99999999, payLink: ml }));
  await assertFails(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: 100000000, payLink: ml }));
  await assertFails(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: 2500000000, payLink: ml }));
  await assertFails(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: '5000', payLink: ml }));
  await assertSucceeds(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: 2500000000, payLink: '', payMethod: 'direct' }));
  await assertSucceeds(addDoc(collection(db('a', ADMIN), 'invoices'), { ...inv, amount: 2500000000 }));
  // link tidak bisa ditempel belakangan ke tagihan besar
  await seed(f => setDoc(doc(f, 'invoices/big'), { ...inv, amount: 150000000, payLink: '' }));
  await assertFails(updateDoc(doc(db('a', ADMIN), 'invoices/big'), { payLink: ml }));
  await assertSucceeds(updateDoc(doc(db('a', ADMIN), 'invoices/big'), { status: 'paid' }));
});
test('principal hanya melihat tagihannya sendiri', async () => {
  await seed(async f => { await setDoc(doc(f, 'invoices/i1'), { principalUid: 'p1', amount: 1, status: 'unpaid' }); });
  await assertSucceeds(getDoc(doc(db('p1', { email: 'p1@x.id' }), 'invoices/i1')));
  await assertFails(getDoc(doc(db('p2', { email: 'p2@x.id' }), 'invoices/i1')));
});
test('koleksi tak dikenal tertutup', async () => {
  await assertFails(setDoc(doc(db('u1', { email: 'a@x.id' }), 'misc/x'), { a: 1 }));
});
