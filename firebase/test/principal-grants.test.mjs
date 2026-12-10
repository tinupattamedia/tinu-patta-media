// Uji emulator DRAF aturan grant principal per case (Issue #7, S01–S44).
// Identitas & data SINTETIS saja (SYN-*). Tidak ada data kandidat asli.
// Aturan yang diuji: firebase/firestore.principal-grants.rules (bukan aturan produksi).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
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
after(async () => { writeMatrix(); await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

// ---------- Fixture sintetis (OSC-DT-ADD-007-02) ----------
const P1 = 'SYN-P01', P2 = 'SYN-P02', C1 = 'SYN-C01', C2 = 'SYN-C02';
const CASE_A = '11111111-1111-4111-8111-111111111111';
const CASE_B = '22222222-2222-4222-8222-222222222222';
const CASE_X = '33333333-3333-4333-8333-333333333333';
const H = 3600e3, D = 86400e3;
const MAX = { CREW_SCREENING: 14, CERT_VERIFICATION: 7, CLIENT_INTERVIEW: 14, CREW_PLACEMENT: 30, CONTRACT_EXECUTION: 90, REGULATORY_COMPLIANCE: 30 };
const ts = (ms) => Timestamp.fromMillis(ms);
// R2: admin = klaim terkelola oscAdmin + dokumen hidup admins/{uid}; login web (google.com), bukan email hardcoded.
const ADMIN_TOKEN = { email: 'admin@syn.invalid', email_verified: true, oscAdmin: true, firebase: { sign_in_provider: 'google.com' } };
// R2: penerbit grant = identitas layanan backend (custom token), selaras PR #27.
const ISSUER_UID = 'svc-osc-grant-issuer';
const ISSUER_TOKEN = { oscGrantIssuer: true, firebase: { sign_in_provider: 'custom' } };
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
    admins: { 'SYN-ADMIN': { active: true } },
    issuers: { [ISSUER_UID]: { active: true } },   // R3: kill switch penerbit hidup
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
      [`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`]: { fileId: 'SYN-CERT-01', version: 1, type: 'application/pdf', size: 9, updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_B)}/files/SYN-CERT-02`]: { fileId: 'SYN-CERT-02', version: 1, type: 'application/pdf', size: 9, updatedAt: ts(issued) },
      [`${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`]: { fileId: 'SYN-CERT-01', version: 1, type: 'application/pdf', size: 9, updatedAt: ts(issued) },
    },
  };
}

async function seed(f) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const s = ctx.firestore();
    const w = [];
    if (f.config) w.push(setDoc(doc(s, 'config/principalGrants'), f.config));
    for (const [k, v] of Object.entries(f.admins || {})) w.push(setDoc(doc(s, `admins/${k}`), v));
    for (const [k, v] of Object.entries(f.issuers || {})) w.push(setDoc(doc(s, `issuers/${k}`), v));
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
const issuer = () => as(ISSUER_UID, ISSUER_TOKEN);
// Ubah data seperti backend tepercaya (Admin SDK melewati rules)
const backend = (fn) => env.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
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

// ---------- Perekam matriks expected/actual per skenario (R2, review 7455316521) ----------
// Setiap asersi akses dicatat: skenario, label, expected, actual, kode & alasan error emulator.
const ROWS = [];
let CUR = '?';
function sc(name, fn) {
  test(name, async (t) => { CUR = name.split(':')[0].trim(); await fn(t); });
}
const reasonOf = (e) => (e && (e.code || '') + ' ' + String(e.message || '').replace(/\s+/g, ' ').slice(0, 160)).trim();
async function ok(p, label = '') {
  try { const r = await assertSucceeds(p); ROWS.push({ s: CUR, label: String(label), expected: 'ALLOW', actual: 'ALLOW', reason: '' }); return r; }
  catch (e) { ROWS.push({ s: CUR, label: String(label), expected: 'ALLOW', actual: 'DENY', reason: reasonOf(e) }); throw e; }
}
async function no(p, label = '') {
  try { const e = await assertFails(p); ROWS.push({ s: CUR, label: String(label), expected: 'DENY', actual: 'DENY', reason: reasonOf(e) }); return e; }
  catch (e) { ROWS.push({ s: CUR, label: String(label), expected: 'DENY', actual: 'ALLOW', reason: '' }); throw e; }
}
const NOT_TESTED = {
  'S10': 'log akses tepercaya — butuh backend termediasi (#27); rules tidak mencatat baca',
  'S11': 'proxy teraudit #27: audit sebelum kirim, gagal audit = tolak — butuh uji backend sintetis; rules: isi berkas tidak bisa dibaca langsung (R3-PROXY)',
  'S12': 'salinan terunduh tidak bisa ditarik — kontrol kontrak/operasional',
  'S14': 'retensi/legal hold — menunggu keputusan Direktur (UU PDP)',
  'S16': 'cache/logout/salinan offline portal — bukan cakupan rules; consent-block hanya membuktikan 0 GTM/GA4',
  'S30': 'idem S16 (tanpa analitik/pihak ketiga di portal) — workflow consent bukan bukti grant',
  'S44': 'idem S16; uji backend sintetis sebelum billing (#27)',
};
function writeMatrix() {
  const by = new Map();
  for (const r of ROWS) { if (!by.has(r.s)) by.set(r.s, []); by.get(r.s).push(r); }
  const lines = ['| Skenario | Asersi | Expected ALLOW/DENY | Actual ALLOW/DENY | Cocok | Contoh alasan deny (emulator) |', '|---|---|---|---|---|---|'];
  for (const [s, rs] of by) {
    const ea = rs.filter((r) => r.expected === 'ALLOW').length, ed = rs.length - ea;
    const aa = rs.filter((r) => r.actual === 'ALLOW').length, ad = rs.length - aa;
    const match = rs.every((r) => r.expected === r.actual);
    const why = (rs.find((r) => r.actual === 'DENY')?.reason || '').replace(/\|/g, '/').slice(0, 90);
    lines.push(`| ${s} | ${rs.length} | ${ea}/${ed} | ${aa}/${ad} | ${match ? 'ya' : 'TIDAK'} | ${why} |`);
  }
  for (const [s, why] of Object.entries(NOT_TESTED)) lines.push(`| ${s} | 0 | – | – | NOT TESTED | ${why} |`);
  const md = `### Matriks grant principal (emulator, sintetis)\n\nTotal asersi: ${ROWS.length}; tidak cocok: ${ROWS.filter((r) => r.expected !== r.actual).length}\n\n${lines.join('\n')}\n`;
  try { mkdirSync(new URL('../test-results/', import.meta.url), { recursive: true }); } catch {}
  try { writeFileSync(new URL('../test-results/grants-matrix.json', import.meta.url), JSON.stringify(ROWS, null, 1)); } catch {}
  console.log('\n' + md);
  if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, md); } catch {} }
}


// ========== Baseline ==========
sc('BASE: fixture A sah → principal P01 membaca profil & manifest case A', async () => {
  const f = fx(); await seed(f);
  const snap = await ok(profA(p1()));
  assert.equal(snap.exists(), true);
  await ok(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/manifest/current`)));
});

// ========== S01–S16 ==========
sc('S01: anonim / principal tak terkait ditolak', async () => {
  await seed(fx());
  await no(profA(anon()));
  await no(profA(p2()));
  await no(certB(anon()));
});
sc('S02: kandidat terdaftar tanpa grant khusus → principal ditolak', async () => {
  await seed(fx());
  await no(profA(p2(), P2)); // path milik P02 tanpa grant
  await no(getDoc(doc(p2(), `crews/${C1}`)));
});
sc('S03: permintaan pending / keputusan ditolak → deny', async () => {
  let f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'requested'; await seed(f);
  await no(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.decisions['DEC-2026-0001'].status = 'refused'; await seed(f);
  await no(profA(p1()));
});
sc('S04: grant file X saja → X boleh, file lain ditolak', async () => {
  await seed(fx());
  await ok(certB(p1(), 'SYN-CERT-01'));
  await no(certB(p1(), 'SYN-CERT-02'));
});
sc('S05/S22: principal B tidak bisa memakai grant/case milik A', async () => {
  const f = fx();
  // P02 menyalin grant A ke path miliknya; keputusan & case tetap milik P01
  f.grants[gp(C1, P2, CASE_A)] = { ...f.grants[gp(C1, P1, CASE_A)] };
  f.extra[`${gp(C1, P2, CASE_A)}/profile/current`] = f.extra[`${gp(C1, P1, CASE_A)}/profile/current`];
  await seed(f);
  await no(profA(p2(), P1));   // path P01
  await no(profA(p2(), P2));   // path P02, keputusan/case tidak cocok
  await no(getDoc(doc(p2(), `cases/${CASE_A}`)));
});
sc('S06: grant kedaluwarsa / dicabut / principal dinonaktifkan → deny', async () => {
  let f = fx(); setA(f, { issuedAt: ts(f.now - 15 * D), expiresAt: ts(f.now - D) }); await seed(f);
  await no(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; await seed(f);
  await no(profA(p1()));
  await env.clearFirestore();
  f = fx(); f.users[P1].approved = false; await seed(f);
  await no(profA(p1()));
});
sc('S07/S29: akses langsung SDK get/list/query diperlakukan sama di server', async () => {
  await seed(fx());
  await ok(profA(p1()));
  await no(getDocs(collection(p1(), `${gp(C1, P1, CASE_A)}/profile`)));
  await no(getDocs(collection(p1(), `${gp(C1, P1, CASE_B)}/files`)));
  await no(getDocs(collection(p1(), `crews/${C1}/principalGrants/${P1}/cases`)));
  await no(getDocs(collection(p1(), 'cases')));                                   // tanpa filter pemilik
  await ok(getDocs(query(collection(p1(), 'cases'), where('principalUid', '==', P1))));
});
sc('S08/S33: crew & principal tidak bisa menulis grant/riwayat/register/config/case/proyeksi', async () => {
  const f = fx(); await seed(f);
  for (const d of [p1(), c1()]) {
    await no(setDoc(doc(d, gp(C1, P1, CASE_X)), f.grants[gp(C1, P1, CASE_A)]));
    await no(updateDoc(doc(d, gp(C1, P1, CASE_A)), { expiresAt: ts(f.now + 13 * D) }));
    await no(deleteDoc(doc(d, gp(C1, P1, CASE_A))));
    await no(setDoc(doc(d, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0009`), { x: 1 }));
    await no(setDoc(doc(d, 'authorizationDecisions/DEC-2026-0009'), f.decisions['DEC-2026-0001']));
    await no(updateDoc(doc(d, 'authorizationDecisions/DEC-2026-0001'), { status: 'active' }));
    await no(setDoc(doc(d, 'config/principalGrants'), { approved: true, version: 1 }));
    await no(setDoc(doc(d, `cases/${CASE_X}`), f.cases[CASE_A]));
    await no(updateDoc(doc(d, `${gp(C1, P1, CASE_A)}/profile/current`), { experienceBand: 'GE10' }));
  }
});
sc('S09: file yang ditambahkan setelah grant ditolak sampai diotorisasi', async () => {
  await seed(fx());
  await no(certB(p1(), 'SYN-CERT-02'));
  await no(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`)));
});
sc('S13: adminNote tidak terekspos; proyeksi menolak adminNote/notes', async () => {
  const f = fx(); await seed(f);
  await no(getDoc(doc(p1(), `crews/${C1}`)));
  const base = { ...f.extra[`${gp(C1, P1, CASE_A)}/profile/current`], updatedAt: serverTimestamp() };
  await no(setDoc(doc(issuer(), `${gp(C1, P1, CASE_A)}/profile/current`), { ...base, adminNote: 'x' }));
  await no(setDoc(doc(issuer(), `${gp(C1, P1, CASE_A)}/profile/current`), { ...base, notes: 'x' }));
});
sc('S15/S41: data lama sharedWith tidak memberi akses (tanpa fallback, tanpa pelebaran)', async () => {
  await seed(fx());
  await no(getDoc(doc(p1(), `crews/${C1}`)));
  await no(getDoc(doc(p1(), `crews/${C1}/files/SYN-LEGACY`)));
  // crew tetap membaca miliknya sendiri; admin tetap membaca
  await ok(getDoc(doc(c1(), `crews/${C1}`)));
  await ok(getDoc(doc(admin(), `crews/${C1}`)));
});

// ========== S17–S30 ==========
const validProfile = () => ({
  schemaVersion: 1, positionCode: 'OS', departmentCode: 'DECK', experienceBand: 'Y1_3', availableFrom: '2027-02',
  certifications: [{ certificateCode: 'BST', verificationStatus: 'UNVERIFIED', validityStatus: 'UNKNOWN' }], updatedAt: serverTimestamp(),
});
const PROF_X = `${gp(C1, P1, CASE_A)}/profile/current`;
sc('S17: proyeksi profil menolak field tak dikenal', async () => {
  await seed(fx());
  await ok(setDoc(doc(issuer(), PROF_X), validProfile()));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), vesselName: 'MV X' }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), certifications: [{ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID', number: '123' }] }));
});
sc('S18: field wajib hilang / tipe salah ditolak', async () => {
  await seed(fx());
  const { experienceBand, ...noBand } = validProfile();
  await no(setDoc(doc(issuer(), PROF_X), noBand));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), schemaVersion: '1' }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), availableFrom: '2027-13' }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), experienceBand: 'TEN' }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), certifications: 'BST' }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), updatedAt: ts(Date.now() - D) }));
  await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), certifications: Array(11).fill({ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID' }) }));
});
sc('S19: data identitas terlarang tidak bisa masuk proyeksi principal', async () => {
  await seed(fx());
  for (const k of ['name', 'fullName', 'email', 'phone', 'address', 'passportNo', 'seamanBookNo', 'certificateNo', 'medical', 'bankAccount', 'notes', 'adminNote']) {
    await no(setDoc(doc(issuer(), PROF_X), { ...validProfile(), [k]: 'SYN' }), k);
  }
});
sc('S20: purpose tak dikenal / wildcard ditolak (baca & aktivasi)', async () => {
  for (const bad of ['ANY', '*', '', 'crew_screening']) {
    await env.clearFirestore();
    const f = fx(); setA(f, { purpose: bad }); await seed(f);
    await no(profA(p1()));
  }
});
sc('S21: caseId tidak sah / case yatim ditolak', async () => {
  const f = fx();
  f.grants[gp(C1, P1, 'abc')] = f.grants[gp(C1, P1, CASE_A)];
  f.extra[`${gp(C1, P1, 'abc')}/profile/current`] = f.extra[`${gp(C1, P1, CASE_A)}/profile/current`];
  delete f.cases[CASE_A];
  await seed(f);
  await no(getDoc(doc(p1(), `${gp(C1, P1, 'abc')}/profile/current`)));
  await no(profA(p1()));   // case A tidak ada di register
});
sc('S23: perubahan status verifikasi sertifikat oleh non-penerbit (crew/principal/admin web) ditolak', async () => {
  await seed(fx());
  const upd = { certifications: [{ certificateCode: 'BST', verificationStatus: 'VERIFIED', validityStatus: 'VALID' }], updatedAt: serverTimestamp() };
  await no(updateDoc(doc(c1(), PROF_X), upd));
  await no(updateDoc(doc(p1(), PROF_X), upd));
  await no(updateDoc(doc(admin(), PROF_X), upd), 'admin web');
  await ok(updateDoc(doc(issuer(), PROF_X), upd));
});
sc('S25/S40: case paralel terisolasi; versi file berubah → deny', async () => {
  let f = fx(); f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; await seed(f);
  await no(profA(p1()));
  await ok(certB(p1()));                                                 // B tidak terpengaruh A
  await no(getDoc(doc(p1(), `${gp(C1, P1, CASE_A)}/files/SYN-CERT-01`)));   // file B tidak diwarisi A
  await env.clearFirestore();
  f = fx(); f.extra[`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`].version = 2; await seed(f);
  await no(certB(p1()));                                                    // S27/S40
});
sc('S26: izin profil terpisah dari izin file', async () => {
  await seed(fx());
  await ok(profA(p1()));      // A: profil ya
  await no(profB(p1()));         // B: profil tidak
  await ok(certB(p1()));      // B: file ya
});
sc('S27: versi file/profil berubah material butuh penilaian ulang (versi grant ≠ versi file → deny)', async () => {
  const f = fx(); f.extra[`${gp(C1, P1, CASE_B)}/files/SYN-CERT-01`].version = 3; await seed(f);
  await no(certB(p1()));
});
sc('S28: aktivasi/akses tanpa bukti dasar hukum ditolak', async () => {
  let f = fx(); delete f.decisions['DEC-2026-0001'].legalBasisCode; await seed(f);
  await no(profA(p1()));
  await env.clearFirestore();
  f = fx(); delete f.grants[gp(C1, P1, CASE_A)].noticeVersion; await seed(f);
  await no(profA(p1()));
});

// ========== S31–S44 (OSC-DT-ADD-007-02) ==========
sc('S31: decisionRef valid + register cocok → allow; kosong/bebas/0000/salah tipe → deny', async () => {
  await seed(fx());
  await ok(profA(p1()));
  for (const bad of ['', 'keputusan direktur', 'DEC-2026-0000', 'DEC-26-0001', 20260001, null]) {
    await env.clearFirestore();
    const f = fx();
    f.grants[gp(C1, P1, CASE_A)].decisionRef = bad;
    if (bad === 'DEC-2026-0000') f.decisions['DEC-2026-0000'] = f.decisions['DEC-2026-0001'];
    await seed(f);
    await no(profA(p1()), String(bad));
  }
});
sc('S32: register hilang / dicabut / tidak cocok → deny', async () => {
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
    await no(profA(p1()));
  }
});
sc('S34: expiresAt hilang/null/string/<= issuedAt ditolak (baca)', async () => {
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
    await no(profA(p1()));
  }
});
sc('S35: enam purpose — tepat batas maksimum allow, +1 detik deny (validasi baca)', async () => {
  for (const [purpose, days] of Object.entries(MAX)) {
    for (const [extra, allow] of [[0, true], [1000, false]]) {
      await env.clearFirestore();
      const f = fx();
      setA(f, { purpose, expiresAt: ts(f.issued + days * D + extra) });
      await seed(f);
      if (allow) await ok(profA(p1()), `${purpose} tepat`);
      else await no(profA(p1()), `${purpose} +1s`);
    }
  }
});
sc('S36: sebelum expiry allow, sesudah expiry deny (waktu server)', async () => {
  let f = fx(); await seed(f);
  await ok(profA(p1()));
  await env.clearFirestore();
  f = fx(); setA(f, { issuedAt: ts(f.now - 14 * D - 1000), expiresAt: ts(f.now - 1000) }); await seed(f);
  await no(profA(p1()));
});
sc('S37: config hilang/tidak disetujui/versi salah, keputusan expired, case tutup → deny', async () => {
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
    await no(profA(p1()));
  }
});
sc('S38: cabut grant / keputusan / approval akun → akses baru ditolak', async () => {
  const muts = [
    (f) => { f.grants[gp(C1, P1, CASE_A)].status = 'revoked'; },
    (f) => { f.decisions['DEC-2026-0001'].status = 'revoked'; },
    (f) => { f.users[P1].approved = false; },
    (f) => { f.users[P1].role = 'crew'; },
  ];
  for (const m of muts) {
    await env.clearFirestore();
    const f = fx(); m(f); await seed(f);
    await no(profA(p1()));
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
sc('S35/S34 aktivasi: issuedAt waktu server, batas maksimum dihormati', async () => {
  let { f, g } = activationFixture(14 * D - 5000); await seed(f);
  await ok(activate(issuer(), g));
  await env.clearFirestore();
  ({ f, g } = activationFixture(14 * D + 60000)); await seed(f);
  await no(activate(issuer(), g));                                       // melebihi 14 hari
  await env.clearFirestore();
  ({ f, g } = activationFixture(10 * D)); await seed(f);
  await no(activate(issuer(), { ...g, issuedAt: ts(f.now - 5 * D) }));   // issuedAt palsu
  await no(activate(issuer(), { ...g, expiresAt: '2026-12-18' }));       // tipe salah
  await no(activate(issuer(), { ...g, purpose: 'ANY' }));                // S20
  const { legalBasisCode, ...noBasis } = g;
  await no(activate(issuer(), noBasis));                                  // S28 tanpa dasar hukum
});
sc('S28/S33 aktivasi: tanpa riwayat atomik, tanpa keputusan, oleh non-admin → deny', async () => {
  const { f, g } = activationFixture(10 * D); await seed(f);
  await no(setDoc(doc(issuer(), gp(C1, P1, CASE_A)), g));               // tanpa history di batch
  await no(activate(issuer(), { ...g, decisionRef: 'DEC-2026-0005' }, 'DEC-2026-0005')); // register tidak ada
  await no(activate(p1(), g));
  await no(activate(admin(), g), 'admin web bukan penerbit (#27)');
  await no(activate(issuer(), { ...g }, 'DEC-2026-0001', 'abc'));       // S21 caseId tidak sah
});
sc('S39: perpanjangan/ubah purpose/scope tanpa keputusan baru deny; revisi sah atomik allow', async () => {
  const f = fx();
  // keputusan baru DEC-2026-0003 untuk case A, cakupan sama, expiry baru
  const newExp = ts(f.now + 13 * D);
  // R3: keputusan baru harus disetujui SETELAH grant berlaku diterbitkan (keputusan segar)
  f.decisions['DEC-2026-0003'] = { ...f.decisions['DEC-2026-0001'], expiresAt: newExp, approvedAt: ts(f.now - 60e3) };
  await seed(f);
  const a = issuer();
  const gref = doc(a, gp(C1, P1, CASE_A));
  await no(updateDoc(gref, { expiresAt: ts(f.now + 13 * D) }));                       // perpanjangan tanpa keputusan baru
  await no(updateDoc(gref, { purpose: 'CREW_PLACEMENT' }));                            // ubah purpose
  await no(updateDoc(gref, { fileIds: ['SYN-CERT-01'], fileVersions: { 'SYN-CERT-01': 1 } })); // perluasan scope
  await no(deleteDoc(gref));
  const g2 = { ...f.grants[gp(C1, P1, CASE_A)], decisionRef: 'DEC-2026-0003', issuedAt: serverTimestamp(), expiresAt: newExp };
  const b = writeBatch(a);
  b.set(gref, g2);
  b.set(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`), g2);
  await ok(b.commit());                                                             // revisi sah atomik
  await ok(profA(p1()));
  // riwayat immutable
  await no(updateDoc(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`), { status: 'x' }));
  await no(deleteDoc(doc(a, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0003`)));
  // pencabutan: hanya status + revokedAt
  await no(updateDoc(gref, { status: 'revoked', revokedAt: serverTimestamp(), fileIds: ['X'] }));
  await ok(updateDoc(gref, { status: 'revoked', revokedAt: serverTimestamp() }));
  await no(profA(p1()));
});
sc('S41: collectionGroup / list lintas case ditolak untuk principal', async () => {
  await seed(fx());
  for (const g of ['cases', 'files', 'profile', 'manifest', 'history', 'principalGrants']) {
    await no(getDocs(collectionGroup(p1(), g)), g);
  }
});
sc('S42: register/bukti/grant/config privat; proyeksi tanpa metadata keputusan', async () => {
  await seed(fx());
  await no(getDoc(doc(p1(), 'authorizationDecisions/DEC-2026-0001')));
  await no(getDoc(doc(p1(), gp(C1, P1, CASE_A))));
  await no(getDoc(doc(p1(), 'config/principalGrants')));
  const snap = await ok(profA(p1()));
  const forbidden = ['decisionRef', 'legalBasisCode', 'noticeVersion', 'approverUid', 'principalUid', 'crewUid', 'caseId', 'name', 'email', 'phone'];
  assert.deepEqual(Object.keys(snap.data()).filter((k) => forbidden.includes(k)), []);
  const cs = await ok(getDoc(doc(p1(), `cases/${CASE_A}`)));
  assert.deepEqual(Object.keys(cs.data()).filter((k) => ['decisionRef', 'legalBasisCode', 'approverUid'].includes(k)), []);
});
sc('S43: baca sah selesai di bawah batas get/exists (≤10); desain = 5 dokumen', async () => {
  await seed(fx());
  // Aturan menolak dengan error bila >10 panggilan; keberhasilan baca file B membuktikan ≤10.
  await ok(certB(p1()));
  await ok(profA(p1()));
});


// ========== R2: tindak lanjut review ChatGPT 7455316521 ==========
sc('R2-ISSUER: admin web tidak bisa menerbitkan/mencabut grant atau menulis riwayat/proyeksi (#27)', async () => {
  const f = fx(); await seed(f);
  const g = f.grants[gp(C1, P1, CASE_A)];
  await no(setDoc(doc(admin(), gp(C1, P1, CASE_X)), g), 'admin web create grant');
  await no(updateDoc(doc(admin(), gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: serverTimestamp() }), 'admin web revoke');
  await no(setDoc(doc(admin(), `${gp(C1, P1, CASE_A)}/history/DEC-2026-0009`), g), 'admin web history');
  await no(setDoc(doc(admin(), `${gp(C1, P1, CASE_A)}/manifest/current`), { schemaVersion: 1, profileAllowed: true, fileIds: [], updatedAt: serverTimestamp() }), 'admin web manifest');
  await no(deleteDoc(doc(admin(), `${gp(C1, P1, CASE_A)}/profile/current`)), 'admin web hapus proyeksi');
  // admin web tetap boleh membaca metadata grant untuk audit
  await ok(getDoc(doc(admin(), gp(C1, P1, CASE_A))), 'admin web baca grant');
  // identitas tiruan: klaim penerbit tapi provider bukan custom / uid lain → deny
  await no(updateDoc(doc(as(ISSUER_UID, { oscGrantIssuer: true, firebase: { sign_in_provider: 'google.com' } }), gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: serverTimestamp() }), 'provider google');
  await no(updateDoc(doc(as('SYN-OTHER', ISSUER_TOKEN), gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: serverTimestamp() }), 'uid lain');
  await ok(updateDoc(doc(issuer(), gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: serverTimestamp() }), 'penerbit sah revoke');
});
sc('R2-ADMIN: admin tanpa email hardcoded; klaim tanpa dokumen hidup aktif → deny', async () => {
  const f = fx(); await seed(f);
  const a = admin();
  await ok(getDoc(doc(a, gp(C1, P1, CASE_A))), 'klaim + admins aktif');
  await no(getDoc(doc(as('SYN-ADMIN', { ...ADMIN_TOKEN, oscAdmin: false }), gp(C1, P1, CASE_A))), 'tanpa klaim');
  await no(getDoc(doc(as('SYN-ADMIN', { ...ADMIN_TOKEN, email: 'admin-lama@syn.invalid', oscAdmin: false }), gp(C1, P1, CASE_A))), 'email lama tanpa klaim');
  await backend((d) => updateDoc(doc(d, 'admins/SYN-ADMIN'), { active: false }));
  await no(getDoc(doc(a, gp(C1, P1, CASE_A))), 'token lama, admin dicabut (langsung)');
  await no(getDoc(doc(as('SYN-ADMIN2', ADMIN_TOKEN), gp(C1, P1, CASE_A))), 'klaim tanpa dokumen admins');
});
sc('R2-REVOKE: pencabutan langsung berlaku untuk token lama yang sama (tanpa menunggu token kedaluwarsa)', async () => {
  // Klaim role/approved di token TIDAK dipakai: token principal ini sengaja membawa klaim basi.
  const STALE = { ...P1_TOKEN, role: 'principal', approved: true };
  const muts = [
    ['grant revoked', (d) => updateDoc(doc(d, gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: Timestamp.now() })],
    ['keputusan revoked', (d) => updateDoc(doc(d, 'authorizationDecisions/DEC-2026-0001'), { status: 'revoked' })],
    ['akun principal approved=false', (d) => updateDoc(doc(d, `users/${P1}`), { approved: false })],
    ['case closed', (d) => updateDoc(doc(d, `cases/${CASE_A}`), { status: 'closed' })],
    ['config approved=false', (d) => updateDoc(doc(d, 'config/principalGrants'), { approved: false })],
  ];
  for (const [label, mut] of muts) {
    await env.clearFirestore(); await seed(fx());
    const tok = as(P1, STALE);                       // satu konteks/token dipakai sebelum & sesudah
    await ok(profA(tok), `${label}: sebelum`);
    await backend(mut);
    await no(profA(tok), `${label}: sesudah, token sama`);
  }
});
sc('R2-EVAL: deny karena dokumen hilang (evaluation error) punya kontrol positif', async () => {
  const muts = [
    ['keputusan hilang', (d) => deleteDoc(doc(d, 'authorizationDecisions/DEC-2026-0001'))],
    ['case hilang', (d) => deleteDoc(doc(d, `cases/${CASE_A}`))],
    ['config hilang', (d) => deleteDoc(doc(d, 'config/principalGrants'))],
    ['users hilang', (d) => deleteDoc(doc(d, `users/${P1}`))],
    ['grant hilang', (d) => deleteDoc(doc(d, gp(C1, P1, CASE_A)))],
  ];
  for (const [label, mut] of muts) {
    await env.clearFirestore(); await seed(fx());
    await ok(profA(p1()), `${label}: kontrol positif`);   // fixture lengkap = allow
    await backend(mut);
    const e = await no(profA(p1()), `${label}: deny`);
    assert.equal(e.code, 'permission-denied', label);     // alasan: ditolak rules, bukan error jaringan/emulator
  }
});


// ========== R3: tindak lanjut review ChatGPT 7477803319 (PR28-R2-SECURITY-REVIEW) ==========
const META = (id, v = 1) => ({ fileId: id, version: v, type: 'application/pdf', size: 9, updatedAt: serverTimestamp() });
sc('R3-PROXY: proyeksi file metadata saja; isi berkas/path/URL tidak bisa masuk; tanpa jalur baca isi berkas', async () => {
  await seed(fx());
  const F = `${gp(C1, P1, CASE_B)}/files/SYN-CERT-03`;
  await ok(setDoc(doc(issuer(), F), META('SYN-CERT-03')), 'metadata sah');
  await no(setDoc(doc(issuer(), F), { ...META('SYN-CERT-03'), data: 'data:application/pdf;base64,U1lO' }), 'isi base64');
  for (const k of ['storagePath', 'url', 'downloadUrl', 'signedUrl', 'gsUri', 'bytes', 'contentB64', 'name']) {
    await no(setDoc(doc(issuer(), F), { ...META('SYN-CERT-03'), [k]: 'SYN' }), k);
  }
  await no(setDoc(doc(issuer(), F), { ...META('SYN-CERT-03'), size: 0 }), 'size 0');
  // principal dengan grant sah: metadata terbaca, tidak ada field isi/lokasi berkas di dalamnya
  const snap = await ok(certB(p1()), 'principal baca metadata');
  assert.deepEqual(Object.keys(snap.data()).sort(), ['fileId', 'size', 'type', 'updatedAt', 'version']);
  // berkas asli (legacy, berisi data) tetap tertutup bagi principal
  await no(getDoc(doc(p1(), `crews/${C1}/files/SYN-LEGACY`)), 'berkas asli');
  await no(getDocs(collection(p1(), `crews/${C1}/files`)), 'list berkas asli');
});
sc('R3-ISSUER-KILL: kill switch penerbit langsung berlaku untuk token penerbit lama (tulis & baca)', async () => {
  const f = fx(); await seed(f);
  const tok = issuer();                                      // satu konteks/token sebelum & sesudah
  await ok(getDoc(doc(tok, gp(C1, P1, CASE_A))), 'sebelum: baca grant');
  await ok(setDoc(doc(tok, `${gp(C1, P1, CASE_B)}/files/SYN-CERT-04`), META('SYN-CERT-04')), 'sebelum: tulis metadata');
  await backend((d) => updateDoc(doc(d, `issuers/${ISSUER_UID}`), { active: false }));
  await no(getDoc(doc(tok, gp(C1, P1, CASE_A))), 'sesudah: baca grant, token sama');
  await no(setDoc(doc(tok, `${gp(C1, P1, CASE_B)}/files/SYN-CERT-05`), META('SYN-CERT-05')), 'sesudah: tulis metadata');
  await no(updateDoc(doc(tok, gp(C1, P1, CASE_A)), { status: 'revoked', revokedAt: serverTimestamp() }), 'sesudah: revoke');
  await no(getDoc(doc(tok, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0001`)), 'sesudah: baca history');
  // dokumen issuers hilang = tolak; klien mana pun tidak bisa mengaktifkan kembali
  await backend((d) => deleteDoc(doc(d, `issuers/${ISSUER_UID}`)));
  await no(getDoc(doc(tok, gp(C1, P1, CASE_A))), 'dokumen issuers hilang');
  for (const d of [tok, admin(), p1()]) await no(setDoc(doc(d, `issuers/${ISSUER_UID}`), { active: true }), 'aktifkan ulang via klien');
  // akses principal yang sah tidak bergantung pada status penerbit (pencabutan principal lewat config/grant)
  await ok(profA(p1()), 'principal tetap sah');
});
sc('R3-REPLAY: A → B → A ditolak; keputusan basi ditolak; revisi segar allow', async () => {
  const f = fx();
  const exp = ts(f.now + 12 * D);
  f.decisions['DEC-2026-0003'] = { ...f.decisions['DEC-2026-0001'], expiresAt: exp, approvedAt: ts(f.now - 60e3) };
  f.decisions['DEC-2026-0004'] = { ...f.decisions['DEC-2026-0001'], expiresAt: exp, approvedAt: ts(f.issued - D) }; // basi
  f.decisions['DEC-2026-0001'].expiresAt = exp;
  // approvedAt DEC-0001 sengaja di depan agar uji freshness lolos: penolakan B → A murni karena riwayat sudah ada
  f.decisions['DEC-2026-0001'].approvedAt = ts(f.now + H);
  const gA = f.grants[gp(C1, P1, CASE_A)];
  f.extra[`${gp(C1, P1, CASE_A)}/history/DEC-2026-0001`] = { ...gA };   // riwayat A pra-ada (immutable)
  await seed(f);
  const a = issuer();
  const gref = doc(a, gp(C1, P1, CASE_A));
  const rev = (ref) => {
    const g = { ...gA, decisionRef: ref, issuedAt: serverTimestamp(), expiresAt: exp };
    const b = writeBatch(a); b.set(gref, g); b.set(doc(a, `${gp(C1, P1, CASE_A)}/history/${ref}`), g); return b.commit();
  };
  await no(rev('DEC-2026-0004'), 'keputusan basi (approvedAt < issuedAt grant)');
  await ok(rev('DEC-2026-0003'), 'A → B (keputusan segar)');
  await no(rev('DEC-2026-0001'), 'B → A (replay decisionRef lama, riwayat sudah ada)');
  // Celah R2 yang ditutup R3: tanpa menulis history di batch, existsAfter(history lama) bernilai true.
  // R3 mewajibkan !exists(history) sebelum batch, sehingga replay ini ditolak.
  await no(setDoc(gref, { ...gA, decisionRef: 'DEC-2026-0001', issuedAt: serverTimestamp(), expiresAt: exp }), 'replay tanpa history');
  // create grant baru dengan decisionRef yang riwayatnya sudah ada (path grant dihapus backend)
  await backend((d) => deleteDoc(doc(d, gp(C1, P1, CASE_A))));
  await no(rev('DEC-2026-0003'), 'create ulang dengan riwayat pra-ada');
  let snap; await backend(async (d) => { snap = await getDoc(doc(d, `${gp(C1, P1, CASE_A)}/history/DEC-2026-0001`)); });
  assert.equal(snap.data().decisionRef, 'DEC-2026-0001');                // riwayat A tidak tertimpa
});
sc('R3-ROLLBACK: rollback deny-first (config off) — tanpa sharedWith, admin tidak terkunci', async () => {
  const f = fx(); await seed(f);
  await ok(profA(p1()), 'sebelum: akses grant sah');
  await backend((d) => updateDoc(doc(d, 'config/principalGrants'), { approved: false }));  // kill switch grant
  await no(profA(p1()), 'grant: profil');
  await no(certB(p1()), 'grant: metadata file');
  await no(getDoc(doc(p1(), `crews/${C1}`)), 'legacy sharedWith: profil crew');
  await no(getDoc(doc(p1(), `crews/${C1}/files/SYN-LEGACY`)), 'legacy sharedWith: berkas');
  await ok(getDoc(doc(admin(), `crews/${C1}`)), 'admin: profil crew');
  await ok(getDoc(doc(admin(), `crews/${C1}/files/SYN-LEGACY`)), 'admin: berkas');
  await ok(getDoc(doc(admin(), gp(C1, P1, CASE_A))), 'admin: grant');
  await ok(getDoc(doc(c1(), `crews/${C1}`)), 'crew: profil sendiri');
  await ok(getDoc(doc(p1(), `users/${P1}`)), 'principal: akun sendiri');
});
test('R3-STATIC: draf aturan tidak punya jalur baca lewat sharedWith dan tidak menyimpan isi berkas di proyeksi', () => {
  const src = readFileSync(RULES, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.equal(/in\s+(resource\.data|get\([^)]*\)\.data)\.sharedWith/.test(src), false, 'jalur baca sharedWith');
  const vp = src.slice(src.indexOf('function validProjFile'), src.indexOf('match /requests'));
  assert.ok(vp.length > 100, 'validProjFile ditemukan');
  assert.equal(/'data'/.test(vp), false, 'field data di proyeksi');
});
