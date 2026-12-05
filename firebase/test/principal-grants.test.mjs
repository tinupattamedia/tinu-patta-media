// Uji emulator DRAF aturan grant principal per case (Issue #7, S01–S44).
// Identitas & data SINTETIS saja (SYN-*). Tidak ada data kandidat asli.
// Aturan yang diuji: firebase/firestore.principal-grants.rules (bukan aturan produksi).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, collectionGroup, query, where,
  writeBatch, serverTimestamp, Timestamp,
} from 'firebase/firestore';

const RULES = new URL('../firestore.principal-grants.rules', import.meta.url);
let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-osc-grants',
    firestore: { rules: readFileSync(RULES, 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

// ---------- Fixture sintetis (OSC-DT-ADD-007-02) ----------
const P1 = 'SYN-P01', P2 = 'SYN-P02', C1 = 'SYN-C01', C2 = 'SYN-C02';
const CASE_A = '11111111-1111-4111-8111-111111111111';
const CASE_B = '22222222-2222-4222-8222-222222222222';
const CASE_X = '33333333-3333-4333-8333-333333333333';
const H = 3600e3, D = 86400e3;
const MAX = { CREW_SCREENING: 14, CERT_VERIFICATION: 7, CLIENT_INTERVIEW: 14, CREW_PLACEMENT: 30, CONTRACT_EXECUTION: 90, REGULATORY_COMPLIANCE: 30 };
const ts = (ms) => Timestamp.fromMillis(ms);
const ADMIN_TOKEN = { email: 'tinupatta@gmail.com', email_verified: true };
const P1_TOKEN = { email: 'p01@syn.invalid', email_verified: true };
const P2_TOKEN = { email: 'p02@syn.invalid', email_verified: true };
const C1_TOKEN = { email: 'c01@syn.invalid', email_verified: true };

const gp = (c, p, k) => `crews/${c}/principalGrants/${p}/cases/${k}`;
const PDF = 'data:application/pdf;base64,U1lOVEhFVElD';

// Fixture baru setiap pemanggilan; waktu relatif terhadap sekarang agar uji tidak kedaluwarsa.
// (Fixture addendum memakai issuedAt 2026-12-04T05:00Z; durasi 14/7 hari dipertahankan persis.)
function fx() {
  const now = Date.now();
  const issued = now - H;
  const mk = (purpose, ref, days, profileAllowed, fileIds, fileVersions) => ({
    schemaVersion: 1, status: 'active', purpose, purposeVersion: 1, decisionRef: ref,
    legalBasisCode: 'LB_SYNTHETIC', noticeVersion: 'v1.0',
    issuedAt: ts(issued), expiresAt: ts(issued + days * D),
    profileAllowed, fileIds, fileVersions,
  });
  const grantA = mk('CREW_SCREENING', 'DEC-2026-0001', 14, true, [], {});
  const grantB = mk('CERT_VERIFICATION', 'DEC-2026-0002', 7, false, ['SYN-CERT-01'], { 'SYN-CERT-01': 1 });
  const dec = (g, p, c, k) => ({
    status: 'active', principalUid: p, crewUid: c, caseId: k,
    purpose: g.purpose, purposeVersion: g.purposeVersion, legalBasisCode: g.legalBasisCode,
    noticeVersion: g.noticeVersion, profileAllowed: g.profileAllowed, fileIds: [...g.fileIds],
    fileVersions: { ...g.fileVersions }, approverUid: 'SYN-ADMIN', approvedAt: ts(issued), expiresAt: g.expiresAt,
  });
  return {
    now,
    issued,
    users: {
      [P1]: { role: 'principal', approved: true, email: P1_TOKEN.email },
      [P2]: { role: 'principal', approved: true, email: P2_TOKEN.email },
      [C1]: { role: 'crew', email: C1_TOKEN.email },
    },
    config: { approved: true, version: 1 },
    crews: { [C1]: { name: 'SYN Crew', email: C1_TOKEN.email, phone: '0000', status: 'interview', sharedWith: [P1], adminNote: 'SYN-INTERNAL' } },
    legacyFiles: { [`crews/${C1}/files/SYN-LEGACY`]: { name: 'syn.pdf', type: 'application/pdf', size: 1, data: PDF } },
    cases: {
      [CASE_A]: { status: 'open', principalUid: P1, crewUid: C1, purpose: 'CREW_SCREENING', purposeVersion: 1, needEndsAt: ts(now + 120 * D) },
      [CASE_B]: { status: 'open', principalUid: P1, crewUid: C1, purpose: 'CERT_VERIFICATION', purposeVersion: 1, needEndsAt: ts(now + 120 * D) },
    },
    grants: { [gp(C1, P1, CASE_A)]: grantA, [gp(C1, P1, CASE_B)]: grantB },
    decisions: { 'DEC-2026-0001': dec(grantA, P1, C1, CASE_A), 'DEC-2026-0002': dec(grantB, P1, C1, CASE_B) },
    extra: {
      [`${gp(C1, P1, CASE_A)}/profile/current`]: {
        schemaVersion: 1, positionCode: 'AB', departmentCode: 'DECK', experienceBand: 'Y3_5',
        lastVesselType: 'BULK_CARRIER', availableFrom: '2027-01',
        certifications: [{ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID' }],
        updatedAt: ts(issued),
      },
      [`${gp(C1, P1, CASE_A)}/manifest/current`]: { schemaVersion: 1, profileAllowed: true, fileIds: [], updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_B)}/profile/current`]: {
        schemaVersion: 1, positionCode: 'AB', departmentCode: 'DECK', experienceBand: 'Y3_5', certifications: [], updatedAt: ts(issued),
      },
      [`${gp(C1, P1, CASE_B)}/manifest/current`]: { schemaVersion: 1, profileAllowed: false, fileIds: ['SYN-CERT-01'], updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`]: { fileId: 'SYN-CERT-01', version: 1, type: 'application/pdf', size: 9, data: PDF, updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_B)}/files/SYN-CERT-02`]: { fileId: 'SYN-CERT-02', version: 1, type: 'application/pdf', size: 9, data: PDF, updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`]: { fileId: 'SYN-CERT-01', version: 1, type: 'application/pdf', size: 9, data: PDF, updatedAt: ts(issued) },
    },
  };
}

async function seed(f) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    const w = [];
    if (f.config) w.push(setDoc(doc(s, 'config/principalGrants'), f.config));
    for (const [k, v] of Object.entries(f.users)) w.push(setDoc(doc(s, `users/${k}`), v));
    for (const [k, v] of Object.entries(f.crews)) w.push(setDoc(doc(s, `crews/${k}`), v));
    for (const [k, v] of Object.entries(f.cases)) w.push(setDoc(doc(s, `cases/${k}`), v));
    for (const [k, v] of Object.entries(f.decisions)) w.push(setDoc(doc(s, `authorizationDecisions/${k}`), v));
    for (const [p, v] of Object.entries({ ...f.legacyFiles, ...f.grants, ...f.extra })) w.push(setDoc(doc(s, p), v));
    await Promise.all(w);
  });
}
const as = (uid, token) => env.authenticatedContext(uid, token).firestore();
const p1 = () => as(P1, P1_TOKEN);
const p2 = () => as(P2, P2_TOKEN);
const c1 = () => as(C1, C1_TOKEN);
const admin = () => as('SYN-ADMIN', ADMIN_TOKEN);
const anon = () => env.unauthenticatedContext().firestore();
const profA = (d, p = P1) => getDoc(doc(d, `${gp(C1, p, CASE_A)}/profile/current`));
const profB = (d) => getDoc(doc(d, `${gp(C1, P1, CASE_B)}/profile/current`));
const certB = (d, id = 'SYN-CERT-01') => getDoc(doc(d, `${gp(C1, P1, CASE_B)}/files/${id}`));

// Variasi fixture: ubah grant A + keputusan + case secara konsisten
function setA(f, patch) {
  Object.assign(f.grants[gp(C1, P1, CASE_A)], patch);
  const d = f.decisions['DEC-2026-0001'];
  for (const k of ['purpose', 'expiresAt', 'profileAllowed', 'fileIds', 'fileVersions', 'purposeVersion']) if (k in patch) d[k] = patch[k];
  if ('purpose' in patch) f.cases[CASE_A].purpose = patch.purpose;
}

// ========== Baseline ==========
test('BASE: fixture A sah → principal P01 membaca profil & manifest case A', async () => {
  const f = fx(); await seed(f);
  const snap = await assertSucceeds(profA(p1()));
  assert.equal(snap.exists(), true);
  await assertSucceeds(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/manifest/current`)));
});

// ========== S01–S16 ==========
test('S01: anonim / principal tak terkait ditolak', async () => {
  await seed(fx());
  await assertFails(profA(anon()));
  await assertFails(profA(p2()));
  await assertFails(certB(anon()));
});
test('S02: kandidat terdaftar tanpa grant khusus → principal ditolak', async () => {
  await seed(fx());
  await assertFails(profA(p2(), P2)); // path milik P02 tanpa grant
  await assertFails(getDoc(doc(p2(), `crews/${C1}`)));
});
test('S03: permintaan pending / keputusan ditolak → deny', async () => {
  let f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'requested'; await seed(f);
  await assertFails(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.decisions['DEC-2026-0001'].status = 'refused'; await seed(f);
  await assertFails(profA(p1()));
});
test('S04: grant file X saja → X boleh, file lain ditolak', async () => {
  await seed(fx());
  await assertSucceeds(certB(p1(), 'SYN-CERT-01'));
  await assertFails(certB(p1(), 'SYN-CERT-02'));
});
test('S05/S22: principal B tidak bisa memakai grant/case milik A', async () => {
  const f = fx();
  // P02 menyalin grant A ke path miliknya; keputusan & case tetap milik P01
  f.grants[gp(C1, P2, CASE_A)] = { ...f.grants[gp(C1, P1, CASE_A)] };
  f.extra[`${gp(C1, P2, CASE_A)}/profile/current`] = f.extra[`${gp(C1, P1, CASE_A)}/profile/current`];
  await seed(f);
  await assertFails(profA(p2(), P1));   // path P01
  await assertFails(profA(p2(), P2));   // path P02, keputusan/case tidak cocok
  await assertFails(getDoc(doc(p2(), `cases/${CASE_A}`)));
});
test('S06: grant kedaluwarsa / dicabut / principal dinonaktifkan → deny', async () => {
  let f = fx(); setA(f, { issuedAt: ts(f.now - 15 * D), expiresAt: ts(f.now - D) }); await seed(f);
  await assertFails(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; await seed(f);
  await assertFails(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.users[P1].approved = false; await seed(f);
  await assertFails(profA(p1()));
});
test('S07/S29: akses langsung SDK get/list/query diperlakukan sama di server', async () => {
  await seed(fx());
  await assertSucceeds(profA(p1()));
  await assertFails(getDocs(collection(p1(), `${gp(C1, P1, CASE_A)}/profile`)));
  await assertFails(getDocs(collection(p1(), `${gp(C1, P1, CASE_B)}/files`)));
  await assertFails(getDocs(collection(p1(), `crews/${C1}/principalGrants/${P1}/cases`)));
  await assertFails(getDocs(collection(p1(), 'cases')));                                   // tanpa filter pemilik
  await assertSucceeds(getDocs(query(collection(p1(), 'cases'), where('principalUid', '==', P1))));
});
test('S08/S33: crew & principal tidak bisa menulis grant/riwayat/register/config/case/proyeksi', async () => {
  const f = fx(); await seed(f);
  for (const d of [p1(), c1()]) {
    await assertFails(setDoc(doc(d, gp(C1, P1, CASE_X)), f.grants[gp(C1, P1, CASE_A)]));
    await assertFails(updateDoc(doc(d, gp(C1, P1, CASE_A)), { expiresAt: ts(f.now + 13 * D) }));
    await assertFails(deleteDoc(doc(d, gp(C1, P1, CASE_A))));
    await assertFails(setDoc(doc(d, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0009`), { x: 1 }));
    await assertFails(setDoc(doc(d, 'authorizationDecisions/DEC-2026-0009'), f.decisions['DEC-2026-0001']));
    await assertFails(updateDoc(doc(d, 'authorizationDecisions/DEC-2026-0001'), { status: 'active' }));
    await assertFails(setDoc(doc(d, 'config/principalGrants'), { approved: true, version: 1 }));
    await assertFails(setDoc(doc(d, `cases/${CASE_X}`), f.cases[CASE_A]));
    await assertFails(updateDoc(doc(d, `${gp(C1, P1, CASE_A)}/profile/current`), { experienceBand: 'GE10' }));
  }
});
test('S09: file yang ditambahkan setelah grant ditolak sampai diotorisasi', async () => {
  await seed(fx());
  await assertFails(certB(p1(), 'SYN-CERT-02'));
  await assertFails(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`)));
});
test('S13: adminNote tidak terekspos; proyeksi menolak adminNote/notes', async () => {
  const f = fx(); await seed(f);
  await assertFails(getDoc(doc(p1(), `crews/${C1}`)));
  const base = { ...f.extra[`${gp(C1, P1, CASE_A)}/profile/current`], updatedAt: serverTimestamp() };
  await assertFails(setDoc(doc(admin(), `${gp(C1, P1, CASE_A)}/profile/current`), { ...base, adminNote: 'x' }));
  await assertFails(setDoc(doc(admin(), `${gp(C1, P1, CASE_A)}/profile/current`), { ...base, notes: 'x' }));
});
test('S15/S41: data lama sharedWith tidak memberi akses (tanpa fallback, tanpa pelebaran)', async () => {
  await seed(fx());
  await assertFails(getDoc(doc(p1(), `crews/${C1}`)));
  await assertFails(getDoc(doc(p1(), `crews/${C1}/files/SYN-LEGACY`)));
  // crew tetap membaca miliknya sendiri; admin tetap membaca
  await assertSucceeds(getDoc(doc(c1(), `crews/${C1}`)));
  await assertSucceeds(getDoc(doc(admin(), `crews/${C1}`)));
});

// ========== S17–S30 ==========
const validProfile = () => ({
  schemaVersion: 1, positionCode: 'OS', departmentCode: 'DECK', experienceBand: 'Y1_3', availableFrom: '2027-02',
  certifications: [{ certificateCode: 'BST', verificationStatus: 'UNVERIFIED', validityStatus: 'UNKNOWN' }], updatedAt: serverTimestamp(),
});
const PROF_X = `${gp(C1, P1, CASE_A)}/profile/current`;
test('S17: proyeksi profil menolak field tak dikenal', async () => {
  await seed(fx());
  await assertSucceeds(setDoc(doc(admin(), PROF_X), validProfile()));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), vesselName: 'MV X' }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), certifications: [{ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID', number: '123' }] }));
});
test('S18: field wajib hilang / tipe salah ditolak', async () => {
  await seed(fx());
  const { experienceBand, ...noBand } = validProfile();
  await assertFails(setDoc(doc(admin(), PROF_X), noBand));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), schemaVersion: '1' }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), availableFrom: '2027-13' }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), experienceBand: 'TEN' }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), certifications: 'BST' }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), updatedAt: ts(Date.now() - D) }));
  await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), certifications: Array(11).fill({ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID' }) }));
});
test('S19: data identitas terlarang tidak bisa masuk proyeksi principal', async () => {
  await seed(fx());
  for (const k of ['name', 'fullName', 'email', 'phone', 'address', 'passportNo', 'seamanBookNo', 'certificateNo', 'medical', 'bankAccount', 'notes', 'adminNote']) {
    await assertFails(setDoc(doc(admin(), PROF_X), { ...validProfile(), [k]: 'SYN' }), k);
  }
});
test('S20: purpose tak dikenal / wildcard ditolak (baca & aktivasi)', async () => {
  for (const bad of ['ANY', '*', '', 'crew_screening']) {
    await env.clearFirestore();
    const f = fx(); setA(f, { purpose: bad }); await seed(f);
    await assertFails(profA(p1()));
  }
});
test('S21: caseId tidak sah / case yatim ditolak', async () => {
  const f = fx();
  f.grants[gp(C1, P1, 'abc')] = f.grants[gp(C1, P1, CASE_A)];
  f.extra[`${gp(C1, P1, 'abc')}/profile/current`] = f.extra[`${gp(C1, P1, CASE_A)}/profile/current`];
  delete f.cases[CASE_A];
  await seed(f);
  await assertFails(getDoc(doc(p1(), `${gp(C1, P1, 'abc')}/profile/current`)));
  await assertFails(profA(p1()));   // case A tidak ada di register
});
test('S23: perubahan status verifikasi sertifikat oleh non-admin ditolak', async () => {
  await seed(fx());
  const upd = { certifications: [{ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID' }], updatedAt: serverTimestamp() };
  await assertFails(updateDoc(doc(c1(), PROF_X), upd));
  await assertFails(updateDoc(doc(p1(), PROF_X), upd));
  await assertSucceeds(updateDoc(doc(admin(), PROF_X), upd));
});
test('S25/S40: case paralel terisolasi; versi file berubah → deny', async () => {
  let f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; await seed(f);
  await assertFails(profA(p1()));
  await assertSucceeds(certB(p1()));                                                 // B tidak terpengaruh A
  await assertFails(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`)));   // file B tidak diwarisi A
  await env.clearFirestore();
  f = fx(); f.extra[`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`].version = 2; await seed(f);
  await assertFails(certB(p1()));                                                    // S27/S40
});
test('S26: izin profil terpisah dari izin file', async () => {
  await seed(fx());
  await assertSucceeds(profA(p1()));      // A: profil ya
  await assertFails(profB(p1()));         // B: profil tidak
  await assertSucceeds(certB(p1()));      // B: file ya
});
test('S27: versi file/profil berubah material butuh penilaian ulang (versi grant ≠ versi file → deny)', async () => {
  const f = fx(); f.extra[`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`].version = 3; await seed(f);
  await assertFails(certB(p1()));
});
test('S28: aktivasi/akses tanpa bukti dasar hukum ditolak', async () => {
  let f = fx(); delete f.decisions['DEC-2026-0001'].legalBasisCode; await seed(f);
  await assertFails(profA(p1()));
  await env.clearFirestore();
  f = fx(); delete f.grants[gp(C1, P1, CASE_A)].noticeVersion; await seed(f);
  await assertFails(profA(p1()));
});

// ========== S31–S44 (OSC-DT-ADD-007-02) ==========
test('S31: decisionRef valid + register cocok → allow; kosong/bebas/0000/salah tipe → deny', async () => {
  await seed(fx());
  await assertSucceeds(profA(p1()));
  for (const bad of ['', 'keputusan direktur', 'DEC-2026-0000', 'DEC-26-0001', 20260001, null]) {
    await env.clearFirestore();
    const f = fx();
    f.grants[gp(C1, P1, CASE_A)].decisionRef = bad;
    if (bad === 'DEC-2026-0000') f.decisions['DEC-2026-0000'] = f.decisions['DEC-2026-0001'];
    await seed(f);
    await assertFails(profA(p1()), String(bad));
  }
});
test('S32: register hilang / dicabut / tidak cocok → deny', async () => {
  const cases = [
    (f) => { delete f.decisions['DEC-2026-0001']; },
    (f) => { f.decisions['DEC-2026-0001'].status = 'revoked'; },
    (f) => { f.decisions['DEC-2026-0001'].principalUid = P2; },
    (f) => { f.decisions['DEC-2026-0001'].crewUid = C2; },
    (f) => { f.decisions['DEC-2026-0001'].caseId = CASE_B; },
    (f) => { f.decisions['DEC-2026-0001'].purpose = 'CREW_PLACEMENT'; },
    (f) => { f.decisions['DEC-2026-0001'].fileIds = ['SYN-CERT-01']; },
    (f) => { f.decisions['DEC-2026-0001'].profileAllowed = false; },
    (f) => { f.decisions['DEC-2026-0001'].purposeVersion = 2; },
    (f) => { f.decisions['DEC-2026-0001'].noticeVersion = 'v0.9'; },
  ];
  for (const mut of cases) {
    await env.clearFirestore();
    const f = fx(); mut(f); await seed(f);
    await assertFails(profA(p1()));
  }
});
test('S34: expiresAt hilang/null/string/<= issuedAt ditolak (baca)', async () => {
  const muts = [
    (g) => { delete g.expiresAt; },
    (g) => { g.expiresAt = null; },
    (g) => { g.expiresAt = '2026-12-18T05:00:00Z'; },
    (g) => { g.expiresAt = g.issuedAt; },
    (g) => { delete g.issuedAt; },
  ];
  for (const m of muts) {
    await env.clearFirestore();
    const f = fx(); m(f.grants[gp(C1, P1, CASE_A)]); await seed(f);
    await assertFails(profA(p1()));
  }
});
test('S35: enam purpose — tepat batas maksimum allow, +1 detik deny (validasi baca)', async () => {
  for (const [purpose, days] of Object.entries(MAX)) {
    for (const [extra, ok] of [[0, true], [1000, false]]) {
      await env.clearFirestore();
      const f = fx();
      setA(f, { purpose, expiresAt: ts(f.issued + days * D + extra) });
      await seed(f);
      if (ok) await assertSucceeds(profA(p1()), `${purpose} tepat`);
      else await assertFails(profA(p1()), `${purpose} +1s`);
    }
  }
});
test('S36: sebelum expiry allow, sesudah expiry deny (waktu server)', async () => {
  let f = fx(); await seed(f);
  await assertSucceeds(profA(p1()));
  await env.clearFirestore();
  f = fx(); setA(f, { issuedAt: ts(f.now - 14 * D - 1000), expiresAt: ts(f.now - 1000) }); await seed(f);
  await assertFails(profA(p1()));
});
test('S37: config hilang/tidak disetujui/versi salah, keputusan expired, case tutup → deny', async () => {
  const muts = [
    (f) => { f.config = null; },
    (f) => { f.config.approved = false; },
    (f) => { f.config.version = 2; },
    (f) => { f.decisions['DEC-2026-0001'].expiresAt = ts(f.now - 1000); },
    (f) => { f.cases[CASE_A].status = 'closed'; },
    (f) => { f.cases[CASE_A].needEndsAt = ts(f.now + 2 * D); },  // grant melewati akhir kebutuhan case
  ];
  for (const m of muts) {
    await env.clearFirestore();
    const f = fx(); m(f); await seed(f);
    await assertFails(profA(p1()));
  }
});
test('S38: cabut grant / keputusan / approval akun → akses baru ditolak', async () => {
  const muts = [
    (f) => { f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; },
    (f) => { f.decisions['DEC-2026-0001'].status = 'revoked'; },
    (f) => { f.users[P1].approved = false; },
    (f) => { f.users[P1].role = 'crew'; },
  ];
  for (const m of muts) {
    await env.clearFirestore();
    const f = fx(); m(f); await seed(f);
    await assertFails(profA(p1()));
  }
});

// ---- Aktivasi & revisi oleh admin (batch atomik grant + riwayat) ----
function activationFixture(daysOffsetMs) {
  const f = fx();
  delete f.grants[gp(C1, P1, CASE_A)];
  const g = {
    schemaVersion: 1, status: 'active', purpose: 'CREW_SCREENING', purposeVersion: 1, decisionRef: 'DEC-2026-0001',
    legalBasisCode: 'LB_SYNTHETIC', noticeVersion: 'v1.0', issuedAt: serverTimestamp(),
    expiresAt: ts(f.now + daysOffsetMs), profileAllowed: true, fileIds: [], fileVersions: {},
  };
  f.decisions['DEC-2026-0001'].expiresAt = ts(f.now + 20 * D);
  return { f, g };
}
async function activate(d, g, ref = g.decisionRef, k = CASE_A) {
  const b = writeBatch(d);
  b.set(doc(d, gp(C1, P1, k)), g);
  b.set(doc(d, `${gp(C1, P1, k)}/history/${ref}`), g);
  return b.commit();
}
test('S35/S34 aktivasi: issuedAt waktu server, batas maksimum dihormati', async () => {
  let { f, g } = activationFixture(14 * D - 5000); await seed(f);
  await assertSucceeds(activate(admin(), g));
  await env.clearFirestore();
  ({ f, g } = activationFixture(14 * D + 60000)); await seed(f);
  await assertFails(activate(admin(), g));                                       // melebihi 14 hari
  await env.clearFirestore();
  ({ f, g } = activationFixture(10 * D)); await seed(f);
  await assertFails(activate(admin(), { ...g, issuedAt: ts(f.now - 5 * D) }));   // issuedAt palsu
  await assertFails(activate(admin(), { ...g, expiresAt: '2026-12-18' }));       // tipe salah
  await assertFails(activate(admin(), { ...g, purpose: 'ANY' }));                // S20
  const { legalBasisCode, ...noBasis } = g;
  await assertFails(activate(admin(), noBasis));                                  // S28 tanpa dasar hukum
});
test('S28/S33 aktivasi: tanpa riwayat atomik, tanpa keputusan, oleh non-admin → deny', async () => {
  const { f, g } = activationFixture(10 * D); await seed(f);
  await assertFails(setDoc(doc(admin(), gp(C1, P1, CASE_A)), g));                // tanpa history di batch
  await assertFails(activate(admin(), { ...g, decisionRef: 'DEC-2026-0005' }, 'DEC-2026-0005')); // register tidak ada
  await assertFails(activate(p1(), g));
  await assertFails(activate(admin(), { ...g }, 'DEC-2026-0001', 'abc'));       // S21 caseId tidak sah
});
test('S39: perpanjangan/ubah purpose/scope tanpa keputusan baru deny; revisi sah atomik allow', async () => {
  const f = fx();
  // keputusan baru DEC-2026-0003 untuk case A, cakupan sama, expiry baru
  const newExp = ts(f.now + 13 * D);
  f.decisions['DEC-2026-0003'] = { ...f.decisions['DEC-2026-0001'], expiresAt: newExp };
  await seed(f);
  const a = admin();
  const gref = doc(a, gp(C1, P1, CASE_A));
  await assertFails(updateDoc(gref, { expiresAt: ts(f.now + 13 * D) }));                       // perpanjangan tanpa keputusan baru
  await assertFails(updateDoc(gref, { purpose: 'CREW_PLACEMENT' }));                            // ubah purpose
  await assertFails(updateDoc(gref, { fileIds: ['SYN-CERT-01'], fileVersions: { 'SYN-CERT-01': 1 } })); // perluasan scope
  await assertFails(deleteDoc(gref));
  const g2 = { ...f.grants[gp(C1, P1, CASE_A)], decisionRef: 'DEC-2026-0003', issuedAt: serverTimestamp(), expiresAt: newExp };
  const b = writeBatch(a);
  b.set(gref, g2);
  b.set(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`), g2);
  await assertSucceeds(b.commit());                                                             // revisi sah atomik
  await assertSucceeds(profA(p1()));
  // riwayat immutable
  await assertFails(updateDoc(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`), { status: 'x' }));
  await assertFails(deleteDoc(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`)));
  // pencabutan: hanya status + revokedAt
  await assertFails(updateDoc(gref, { status: 'revoked', revokedAt: serverTimestamp(), fileIds: ['X'] }));
  await assertSucceeds(updateDoc(gref, { status: 'revoked', revokedAt: serverTimestamp() }));
  await assertFails(profA(p1()));
});
test('S41: collectionGroup / list lintas case ditolak untuk principal', async () => {
  await seed(fx());
  for (const g of ['cases', 'files', 'profile', 'manifest', 'history', 'principalGrants']) {
    await assertFails(getDocs(collectionGroup(p1(), g)), g);
  }
});
test('S42: register/bukti/grant/config privat; proyeksi tanpa metadata keputusan', async () => {
  await seed(fx());
  await assertFails(getDoc(doc(p1(), 'authorizationDecisions/DEC-2026-0001')));
  await assertFails(getDoc(doc(p1(), gp(C1, P1, CASE_A))));
  await assertFails(getDoc(doc(p1(), 'config/principalGrants')));
  const snap = await assertSucceeds(profA(p1()));
  const forbidden = ['decisionRef', 'legalBasisCode', 'noticeVersion', 'approverUid', 'principalUid', 'crewUid', 'caseId', 'name', 'email', 'phone'];
  assert.deepEqual(Object.keys(snap.data()).filter((k) => forbidden.includes(k)), []);
  const cs = await assertSucceeds(getDoc(doc(p1(), `cases/${CASE_A}`)));
  assert.deepEqual(Object.keys(cs.data()).filter((k) => ['decisionRef', 'legalBasisCode', 'approverUid'].includes(k)), []);
});
test('S43: baca sah selesai di bawah batas get/exists (≤10); desain = 5 dokumen', async () => {
  await seed(fx());
  // Aturan menolak dengan error bila >10 panggilan; keberhasilan baca file B membuktikan ≤10.
  await assertSucceeds(certB(p1()));
  await assertSucceeds(profA(p1()));
});
