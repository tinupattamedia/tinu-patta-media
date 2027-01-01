// CERT-PORTAL-FLOW-01 S2c r1 (REVISE Dot #8212800562) — label status portal pemohon (privat, ID/EN). Murni, tanpa jaringan/DOM.
// Teks mengikuti Dot #8212625864: status teknis != bukti kursi/sertifikat; satu langkah berikut + pemilik per status.
const L = {
  UNRECORDED:      ['Belum tercatat diterima OSC', 'Not yet recorded as received by OSC', 'Kirim permohonan lewat portal atau tunggu konfirmasi tercatat', 'Submit through the portal or wait for recorded confirmation', 'pemohon', 'applicant'],
  MAIL_DRAFT:      ['Draf email dibuka — permohonan belum tercatat diterima', 'Email draft opened — request not yet recorded as received', 'Kirim email dari aplikasi email Anda', 'Send the email from your mail app', 'pemohon', 'applicant'],
  DRAFT:           ['Draf — belum dikirim', 'Draft — not submitted', 'Lengkapi dan kirim permohonan', 'Complete and submit the request', 'pemohon', 'applicant'],
  SUBMITTED:       ['Permohonan diterima', 'Request received', 'Menunggu verifikasi OSC', 'Awaiting OSC verification', 'OSC', 'OSC'],
  OSC_REVIEW:      ['Sedang diverifikasi OSC', 'Under OSC review', 'OSC memeriksa kelengkapan', 'OSC checks completeness', 'OSC', 'OSC'],
  NEED_INFO:       ['Perlu informasi tambahan', 'More information needed', 'Perbarui permohonan sesuai catatan OSC', 'Update the request per OSC note', 'pemohon', 'applicant'],
  OSC_VERIFIED:    ['Diverifikasi OSC', 'Verified by OSC', 'OSC meninjau langkah berikut; data tidak diteruskan ke lembaga pada tahap ini', 'OSC reviews next steps; data is not shared with any provider at this stage', 'OSC', 'OSC'],
  CONSENT_PENDING: ['Menunggu persetujuan untuk meneruskan', 'Awaiting permission to share', 'Beri atau tolak persetujuan berbagi ke lembaga', 'Grant or refuse permission to share with the provider', 'pemohon', 'applicant'],
  ASSIGNED:        ['Diteruskan ke lembaga diklat', 'Shared with training provider', 'Menunggu lembaga mulai meninjau', 'Waiting for the provider to start review', 'lembaga diklat', 'training provider'],
  PROVIDER_REVIEW: ['Sedang ditinjau lembaga diklat', 'Under provider review', 'Lembaga meninjau kelayakan', 'Provider reviews eligibility', 'lembaga diklat', 'training provider'],
  CONFIRMED_ELIG:  ['Kelayakan dikonfirmasi; kursi belum dikonfirmasi', 'Eligibility confirmed; seat not confirmed', 'Menunggu lembaga menetapkan angkatan', 'Waiting for the provider to set a cohort', 'lembaga diklat', 'training provider'],
  CONFIRMED_SEAT:  ['Kursi dikonfirmasi lembaga untuk angkatan tertentu', 'Seat confirmed by provider for a specific cohort', 'Ikuti petunjuk pendaftaran dari lembaga', 'Follow the provider’s enrolment instructions', 'pemohon', 'applicant'],
  DECLINED:        ['Tidak dapat diproses lembaga', 'Provider could not proceed', 'OSC menghubungi Anda untuk opsi lain', 'OSC contacts you about other options', 'OSC', 'OSC'],
  COMPLETED:       ['Kasus ditutup (bukan tanda sertifikat terbit)', 'Case closed (not a sign a certificate was issued)', 'Tidak ada tindakan', 'No action', '—', '—'],
  CANCELLED:       ['Dibatalkan', 'Cancelled', 'Ajukan permohonan baru bila perlu', 'Submit a new request if needed', 'pemohon', 'applicant'],
};
// Hanya status teknis ini yang diterima sebagai input; kunci turunan (UNRECORDED/MAIL_DRAFT/CONFIRMED_*) internal saja.
const STATES = new Set(['DRAFT','SUBMITTED','OSC_REVIEW','NEED_INFO','OSC_VERIFIED','CONSENT_PENDING','ASSIGNED','PROVIDER_REVIEW','CONFIRMED','DECLINED','COMPLETED','CANCELLED']);
const NEEDS_RECORD = new Set([...STATES].filter(s => s !== 'DRAFT' && s !== 'CANCELLED'));
// Bukti kursi (angkatan bernama terverifikasi lembaga) baru ada di S3; sampai field bertipe itu ada, label kursi TIDAK pernah tampil.
const SEAT_EVIDENCE_ENABLED = false;
// state: status kasus; ev: {recorded?:true, mailDraftOpened?:true} — hanya nilai boolean true yang dihitung
function statusLabel(state, lang = 'id', ev = {}) {
  if (typeof state !== 'string' || !STATES.has(state)) return null;       // asing/prototipe/turunan -> fail-closed
  const e = (ev !== null && typeof ev === 'object') ? ev : {};
  const recorded = e.recorded === true, draftOpened = e.mailDraftOpened === true;
  let key = state;
  if (NEEDS_RECORD.has(state) && !recorded) key = draftOpened ? 'MAIL_DRAFT' : 'UNRECORDED';  // draf dibuka / belum tercatat != diterima
  else if (state === 'CONFIRMED') key = 'CONFIRMED_ELIG';   // CONFIRMED_SEAT tak terjangkau sampai SEAT_EVIDENCE_ENABLED + validator bukti S3
  if (!Object.prototype.hasOwnProperty.call(L, key)) return null;
  const r = L[key]; const i = lang === 'en' ? 1 : 0;
  return { key, label: r[i], next: r[2 + i], owner: r[4 + i] };
}
if (typeof module !== 'undefined') module.exports = { statusLabel, LABELS: L, STATES };
