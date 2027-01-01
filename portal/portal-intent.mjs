// DIHASILKAN tools/build-intent-esm.mjs — JANGAN DIEDIT. Sumber: portal-intent.js sha256 3d2eb96b8f5275a68ff0e5114e40b933ee4f2b84662a364fe8550e938738e40f
const module = { exports: {} };
(function (module, exports) {
// CERT-PORTAL-FLOW-01 S2e r2 (REVISE Dot #8213024767 + DIGITAL #8213113010) — helper klien portal pemohon (privat, offline). Paritas persis dengan rules S2d:
//   ik  = 'i_' + sha256(uid|program|kind|prefDate-atau-'-')      -> oscTrainUsers/{uid}/intent/{ik} (S2d r1)
//   key = 't_' + sha256(uid|program|kind|prefDate-atau-'-'|gen)   -> oscTrainApps/{key}
// WebCrypto (browser & Node >= 20). Tanpa jaringan; tidak mengirim apa pun.
const PROGRAM_RE = /^[A-Z0-9_-]{2,24}$/, KINDS = new Set(['NEW', 'RENEWAL']), MONTH_RE = /^20[2-9][0-9]-(0[1-9]|1[0-2])$/;
async function sha256hex(s) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
// tanggal pilihan: bulan kanonik saja; kosong -> '-' (tanpa preferensi); selain itu ditolak (null)
function canonicalPrefDate(v) {
  if (v === undefined || v === null || v === '') return '-';
  return (typeof v === 'string' && MONTH_RE.test(v)) ? v : null;
}
function intentTuple(uid, f) {
  if (typeof uid !== 'string' || !uid || !f || typeof f !== 'object') return null;
  if (typeof f.program !== 'string' || !PROGRAM_RE.test(f.program) || !KINDS.has(f.kind)) return null;
  const pd = canonicalPrefDate(f.prefDate); if (pd === null) return null;
  return [uid, f.program, f.kind, pd].join('|');
}
async function intentKey(uid, f) { const t = intentTuple(uid, f); return t === null ? null : 'i_' + await sha256hex(t); }
async function caseKey(uid, f, gen) {
  const t = intentTuple(uid, f); if (t === null || !Number.isInteger(gen) || gen < 0 || gen > 50) return null;
  return 't_' + await sha256hex(t + '|' + String(gen));
}
// rencana tulis atomik. head WAJIB salah satu:
//   null  = hasil baca otoritatif kepala milik sendiri "tidak ada" (pemanggil menjamin) -> gen 0
//   objek = kepala milik sendiri {gen:int 0..49, appId:kunci kasus niat INI pada gen tsb} -> gen+1
// selain itu (undefined, {}, gen -1/0.5/'0', appId niat lain) -> null (tanpa rencana; fail-closed)
async function submitPlan(uid, f, head) {
  const ik = await intentKey(uid, f); if (!ik) return null;
  let gen;
  if (head === null) gen = 0;
  else {
    if (!head || typeof head !== 'object' || !Number.isInteger(head.gen) || head.gen < 0 || head.gen > 49) return null;
    if (typeof head.appId !== 'string' || head.appId !== await caseKey(uid, f, head.gen)) return null;
    gen = head.gen + 1;
  }
  const appId = await caseKey(uid, f, gen); if (!appId) return null;
  return { ik, appId, gen };
}
// "diterima" hanya dari bacaan server tersimpan atas DOKUMEN YANG DIHARAPKAN: id persis, uid/gen bertipe, status sah, createdAt timestamp server
const RECEIVED = new Set(['SUBMITTED','OSC_REVIEW','NEED_INFO','OSC_VERIFIED','CONSENT_PENDING','ASSIGNED','PROVIDER_REVIEW','CONFIRMED','DECLINED','COMPLETED']);
const APP_ID_RE = /^t_[a-f0-9]{64}$/;
function isServerTs(v) {
  return v !== null && typeof v === 'object' && typeof v.toMillis === 'function' && Number.isInteger(v.seconds) && v.seconds > 0
    && Number.isFinite(v.toMillis()) && v.toMillis() > 0;
}
function recordedFrom(snap, expect) {
  try {
    if (!expect || typeof expect !== 'object') return false;
    const { uid, gen, appId } = expect;
    if (typeof uid !== 'string' || uid.length === 0 || !Number.isInteger(gen) || gen < 0 || gen > 50) return false;
    if (typeof appId !== 'string' || !APP_ID_RE.test(appId)) return false;
    if (!snap || typeof snap.exists !== 'function' || snap.exists() !== true || snap.id !== appId) return false;
    const m = snap.metadata; if (!m || m.fromCache !== false || m.hasPendingWrites !== false) return false;
    const d = snap.data(); if (!d || typeof d !== 'object') return false;
    return d.uid === uid && d.gen === gen && typeof d.status === 'string' && RECEIVED.has(d.status) && isServerTs(d.createdAt);
  } catch (e) { return false; }
}
if (typeof module !== 'undefined') module.exports = { canonicalPrefDate, intentKey, caseKey, submitPlan, recordedFrom, sha256hex };

})(module, module.exports);
const H = Object.freeze(Object.assign({}, module.exports));
if (typeof H.submitPlan !== 'function' || typeof H.recordedFrom !== 'function') throw new Error('INTENT_SHAPE');
export default H;
export const INTENT_SRC_SHA256 = "3d2eb96b8f5275a68ff0e5114e40b933ee4f2b84662a364fe8550e938738e40f";
