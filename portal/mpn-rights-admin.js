// MPN-RIGHTS-WIRE-01 r2 — r1 + residual Dot #8296325820: readback hanya dari server (getDocFromServer, tanpa cache/pending), rid generasi
// yang diharapkan diverifikasi saat open, penjaga sesi/peran sebelum & sesudah await. r1 — modul klien ADMIN log hak subjek MPN (C2) atas rules r6 `2028938b` (rules tidak diubah).
// r1 (REVISE Dot #8295973578): idempoten dengan caseId stabil dari pemanggil; tahap eksplisit (tanpa "parsial berikut" default);
// replay tahap sama → hasil lama, beda isi → konflik; completed wajib pv yang dilihat UI (UI basi → konflik);
// ntfAt = waktu pemberitahuan NYATA yang diatestasi admin dari bukti manual (bukan waktu commit); alasan rilis eksplisit.
// Metadata UID/rid/ck bersifat pseudonim dan dapat ditautkan (bukan anonim): baca hanya admin; tanpa teks bebas/isi data.
import { doc, getDocFromServer, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
// Ack ambigu/galat transport/penolakan saat bersaing: baca ulang dokumen target; bila isi persis niat ini sudah tercatat → replay (dipulihkan).
// Offline/cache = UNKNOWN (galat asli diteruskan), bukan sukses. session(): penjaga sesi/peran dari UI, dipanggil sebelum dan sesudah await.
export async function _guarded(db, ref, match, fn, out, session) { return guarded(db, ref, match, fn, out, session); } // ekspor untuk uji saja
async function guarded(db, ref, match, fn, out, session) {
  const chk = async () => { if (session && (await session()) !== true) fail('stale-session', 'sesi/peran berubah; muat ulang panel'); };
  await chk();
  let res;
  try { res = await fn(); } catch (e) {
    if (String(e.code || '').startsWith('mpn-rights/')) throw e;
    let s; try { s = await getDocFromServer(ref); } catch (_) { throw e; }
    if (!s.metadata.fromCache && !s.metadata.hasPendingWrites && s.exists() && match(s.data())) res = { ...out, replay: true, recovered: true };
    else throw e; }
  await chk(); return res; }
export const KINDS = ['access', 'rectify', 'restrict', 'object', 'erase', 'withdraw_consent'];
export const STOP = ['restrict', 'object', 'withdraw_consent', 'erase'];
export const REL_OK = { restrict: ['accuracy_verified', 'legitimate_grounds'], object: ['objection_resolved', 'legitimate_grounds'], withdraw_consent: ['original_retired'], erase: ['erasure_complete'] };
const P = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'];
const STAGES = ['actioned', ...P, 'completed', 'released'];
export const newCaseId = () => { const a = new Uint8Array(8); globalThis.crypto.getRandomValues(a); return 'c_' + [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };
const L = (db, c, st) => doc(db, 'mpnRightsLog', c + '_' + st);
const ms = (v) => (v instanceof Date ? v.getTime() : v);
const delta = (stage, kind, res) => ({
  o: stage === 'received' ? 1 : stage === 'completed' ? -1 : 0,
  h: (stage === 'received' && STOP.includes(kind)) ? 1 : (stage === 'released' || (stage === 'completed' && res === 'refused_unverified' && STOP.includes(kind))) ? -1 : 0 });
function fail(code, m) { const e = new Error('MPN-RIGHTS ' + code + ': ' + m); e.code = 'mpn-rights/' + code; throw e; }
function bump(tx, db, subj, cur, d, lk) {
  if (!d.o && !d.h) return;
  const open = (cur?.open ?? 0) + d.o, hold = (cur?.hold ?? 0) + d.h;
  if (open < 0 || hold < 0) fail('invalid', 'counter negatif');
  tx.set(doc(db, 'mpnRights', subj), { open, hold, lk, at: serverTimestamp() });
}
// caseId dibuat SEKALI sebelum kirim pertama (newCaseId) dan dipakai ulang pada setiap percobaan ulang niat yang sama.
export async function openCase(db, { caseId, subj, kind, rcvAt, rid, session }) {
  if (!/^r_[0-9a-f]{16}$/.test(rid || '')) fail('invalid', 'rid generasi permohonan yang tampil di UI wajib');
  if (!/^c_[0-9a-f]{16}$/.test(caseId || '')) fail('invalid', 'caseId wajib dari newCaseId()');
  if (!KINDS.includes(kind)) fail('invalid', 'kind tidak dikenal');
  if (!/^[A-Za-z0-9]{1,128}$/.test(subj || '')) fail('invalid', 'subj tidak sah');
  const rcvMs = ms(rcvAt); if (!Number.isFinite(rcvMs) || rcvMs > Date.now()) fail('invalid', 'rcvAt wajib dan tidak di masa depan');
  const same = (d) => d.subj === subj && d.kind === kind && d.rcvAt.toMillis() === rcvMs && d.rid === rid;
  return guarded(db, L(db, caseId, 'received'), same, () => runTransaction(db, async (tx) => {
    const ex = await tx.get(L(db, caseId, 'received'));
    if (ex.exists()) { const d = ex.data();
      if (same(d)) return { caseId, stage: 'received', replay: true };
      fail('conflict', 'caseId sudah dipakai untuk permintaan lain'); }
    const q = await tx.get(doc(db, 'mpnRequests', subj)); if (!q.exists()) fail('invalid', 'permohonan tidak ada');
    if (q.data().rid !== rid) fail('conflict', 'generasi permohonan berubah (rid basi); muat ulang');
    const cur = (await tx.get(doc(db, 'mpnRights', subj))).data();
    tx.set(L(db, caseId, 'received'), { subj, rid: q.data().rid, ck: q.data().ckey ?? '', kind, stage: 'received', pv: '', rcvAt: Timestamp.fromMillis(rcvMs), res: '', ntfAt: null, ev: '', createdAt: serverTimestamp() });
    bump(tx, db, subj, cur, delta('received', kind, ''), caseId + '_received');
    return { caseId, stage: 'received', replay: false };
  }), { caseId, stage: 'received' }, session);
}
// stage eksplisit: 'actioned' | 'p1'..'p9' | 'completed' | 'released'.
// pN/completed/released: ntfAt (Date|ms) = waktu pemberitahuan nyata + attest:true (admin menyatakan ada bukti manual). Modul TIDAK mengirim pemberitahuan.
// completed: res + pv (tahap terakhir yang tampil di UI). released: res dari REL_OK[kind]; erase + ev 'copies_verified_absent'.
export async function advance(db, { caseId, stage, res = '', pv, ntfAt, attest = false, ev = '', session }) {
  if (!/^c_[0-9a-f]{16}$/.test(caseId || '')) fail('invalid', 'caseId tidak sah');
  if (!STAGES.includes(stage)) fail('invalid', 'stage tidak dikenal (parsial wajib eksplisit p1..p9)');
  const needN = stage !== 'actioned'; let ntf = null;
  if (needN) { const n = ms(ntfAt); if (!Number.isFinite(n)) fail('invalid', 'ntfAt (waktu pemberitahuan nyata) wajib');
    if (n > Date.now()) fail('invalid', 'ntfAt di masa depan'); if (attest !== true) fail('invalid', 'attest wajib (bukti manual pemberitahuan)'); ntf = Timestamp.fromMillis(n); }
  let want = null; // isi niat (pv/res/ev/ntf) ditetapkan di dalam transaksi; dipakai readback sesudah galat ambigu
  const match = (d) => want && d.pv === want.pv && d.res === want.rz && d.ev === want.e && (d.ntfAt?.toMillis() ?? null) === (ntf?.toMillis() ?? null);
  return guarded(db, L(db, caseId, stage), match, () => runTransaction(db, async (tx) => {
    const rS = await tx.get(L(db, caseId, 'received')); if (!rS.exists()) fail('invalid', 'kasus tidak ada');
    const r = rS.data(); const got = {};
    for (const st of STAGES) { const s = await tx.get(L(db, caseId, st)); got[st] = s.exists() ? s.data() : null; }
    const lastP = [...P].reverse().find((p) => got[p]);
    let pvv, rz = '', e = '';
    if (stage === 'actioned') pvv = 'received';
    else if (P.includes(stage)) { pvv = stage === 'p1' ? 'actioned' : 'p' + (Number(stage[1]) - 1); rz = 'partial'; }
    else if (stage === 'completed') { const ok = r.kind === 'erase' ? ['core_absent', 'refused_unverified'] : ['done', 'refused_unverified'];
      if (!ok.includes(res)) fail('invalid', 'res tidak sah untuk jenis ' + r.kind); rz = res;
      pvv = res === 'refused_unverified' ? 'received' : pv; if (res !== 'refused_unverified' && !['actioned', ...P].includes(pv)) fail('invalid', 'pv wajib (tahap terakhir di UI)'); }
    else { if (!STOP.includes(r.kind)) fail('invalid', 'rilis hanya jenis henti'); if (!REL_OK[r.kind].includes(res)) fail('invalid', 'alasan rilis wajib eksplisit: ' + REL_OK[r.kind].join('|'));
      if (r.kind === 'erase') { if (ev !== 'copies_verified_absent') fail('invalid', 'erase wajib bukti copies_verified_absent'); e = ev; }
      pvv = 'completed'; rz = res; }
    want = { pv: pvv, rz, e };
    const mine = got[stage];
    if (mine) { if (mine.pv === pvv && mine.res === rz && mine.ev === e && (mine.ntfAt?.toMillis() ?? null) === (ntf?.toMillis() ?? null)) return { caseId, stage, replay: true };
      fail('conflict', 'tahap ' + stage + ' sudah tercatat dengan isi lain'); }
    if (got.completed && stage !== 'released') fail('conflict', 'kasus sudah completed');
    if (stage === 'actioned' && got.completed) fail('conflict', 'sudah completed');
    if (P.includes(stage)) { if (!got[pvv]) fail('conflict', 'pendahulu ' + pvv + ' belum ada'); }
    if (stage === 'completed') { if (res === 'refused_unverified') { if (got.actioned) fail('conflict', 'refused hanya dari received'); }
      else { const last = lastP ?? (got.actioned ? 'actioned' : null); if (last !== pvv) fail('conflict', 'UI basi: tahap terakhir ' + last + ' bukan ' + pvv); } }
    if (stage === 'released') { if (!got.completed) fail('conflict', 'belum completed'); if (got.completed.res !== (r.kind === 'erase' ? 'core_absent' : 'done')) fail('conflict', 'completed bukan disposisi sah'); }
    const ref = pvv === 'received' ? r : got[pvv]; if (needN && ref && ntf.toMillis() < ref.createdAt.toMillis()) fail('invalid', 'ntfAt sebelum tahap acuan tercatat (urutan)');
    const cur = (await tx.get(doc(db, 'mpnRights', r.subj))).data();
    tx.set(L(db, caseId, stage), { subj: r.subj, rid: r.rid, ck: r.ck, kind: r.kind, stage, pv: pvv, rcvAt: r.rcvAt, res: rz, ntfAt: ntf, ev: e, createdAt: serverTimestamp() });
    bump(tx, db, r.subj, cur, delta(stage, r.kind, rz), caseId + '_' + stage);
    return { caseId, stage, replay: false };
  }), { caseId, stage }, session);
}
