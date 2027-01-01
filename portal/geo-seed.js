// CERT-PORTAL-FLOW-01 GEO-SEED r2 (RC1 pemblokir B6) — pengganti tunggal r1 f5e90d80; menjawab REVISE DIGITAL #8243223474 (masukan dapat-diubah pemanggil).
// r2: tiap properti raw dibaca SEKALI, diperiksa jenisnya, lalu DISALIN ke Uint8Array milik sendiri SEBELUM await pertama; hash & parse hanya atas salinan itu.
// (r1: REVISE P0 DIGITAL #8242886149.)
// Isi registri oscGeoRef dari BYTE ASLI berkas publik /data/geo/wilayah-id-v1.json (+ LICENSE + NOTICE), sekali, oleh admin OSC. Privat, AMBER, Rp0.
// Perubahan r1: (1) SHA-256 PENUH yang disahkan di-hardcode, dicek atas byte mentah SEBELUM parse; LICENSE/NOTICE wajib byte persis;
// (2) hitungan per jenis di-hardcode (38/415/93/1/5 = 552) — set nol/terpotong ditolak; (3) seedGeo TIDAK menerima objek seed dari pemanggil:
// seed dibangun di dalam penulis dari byte mentah; (4) batch kecil: provinsi <=10, kab/kota <=10 dan SATU induk per batch (anggaran
// getAfter/existsAfter rules: 1 dokumen induk per batch); (5) confirmed vs staged dipisah; respons hilang / sesi berganti sesudah kirim /
// batas waktu -> UNKNOWN (tanpa ulang buta; jalan ulang selalu mulai dari rekonsiliasi server persis); (6) bacaan server pra & pasca
// persis (fromCache=false, hasPendingWrites=false di kueri DAN tiap dokumen), pasca = himpunan 552 persis; dok yang ada & beda -> STOP.
const AUTH_SHA256 = '09e318c78ea7cd7babd2caef5efce8e6d3da3df3c3a183aeb043443083d4bccc';
const LIC_SHA256 = '26901bbfe8058500ce8f4eecf7fb11cd13196a0f1e7ff3aeb1bfcea00ca2b570';
const NOTICE_SHA256 = '55687fd1d4e551e45d7bc841dfb9c5d39d7282b537161ce85781c27412a4bd34';
const V = 'wilayah-id-v1@' + AUTH_SHA256.slice(0, 16);
const EXPECT = Object.freeze({ provinsi: 38, kabupaten: 415, kota: 93, kabupaten_administrasi: 1, kota_administrasi: 5 }), TOTAL = 552;
const META = Object.freeze({ schema: 'osc-geo-id/1', source: 'idn-area-data@4.0.1 (npm, data/provinces.csv + data/regencies.csv)',
  license_uri: 'https://opendatacommons.org/licenses/odbl/1-0/', license_file: '/data/geo/LICENSE-ODbL-1.0.md', notice: '/data/geo/NOTICE.txt' });
const CODE_P = /^[0-9]{2}$/, CODE_R = /^[0-9]{2}[.][0-9]{2}$/, NAME = /^[A-Za-z][A-Za-z .()/-]*$/, KINDS = ['kabupaten', 'kota', 'kabupaten_administrasi', 'kota_administrasi'];
const MAXB = 10, TIMEOUT = 30000;
function err(code, extra) { return Object.assign({ ok: false, code }, extra || {}); }
function sessOf(me) { try { const v = me && typeof me.session === 'function' ? me.session() : null; return (typeof me.uid === 'string' && me.uid && typeof v === 'string' && v.startsWith(me.uid + '#')) ? v : null; } catch (e) { return null; } }
function isBytes(b) { return b instanceof Uint8Array || (typeof ArrayBuffer !== 'undefined' && b instanceof ArrayBuffer); }
function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }
// salinan milik sendiri (tanpa alias pemanggil); null bila bukan byte
function own(b) { try { if (b instanceof Uint8Array) { const c = new Uint8Array(b.length); for (let i = 0; i < c.length; i++) c[i] = b[i]; return Uint8Array.from(c); } if (b instanceof ArrayBuffer) return new Uint8Array(b.slice(0)); } catch (e) { } return null; }
async function sha256hex(b) {
  const x = u8(b);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) { const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', x)); return Array.from(h, y => y.toString(16).padStart(2, '0')).join(''); }
  return require('crypto').createHash('sha256').update(x).digest('hex');
}
// buildSeed(raw): raw = byte mentah {data, license, notice}; gagal-tertutup; hasil dibekukan.
async function buildSeed(raw) {
  let rd, rl, rn; try { if (!raw || typeof raw !== 'object') return err('NO_BYTES'); rd = raw.data; rl = raw.license; rn = raw.notice; } catch (e) { return err('NO_BYTES'); }
  if (!isBytes(rd) || !isBytes(rl) || !isBytes(rn)) return err('NO_BYTES');
  const D = own(rd), L = own(rl), N = own(rn); rd = rl = rn = null; if (!D || !L || !N) return err('NO_BYTES');
  if (await sha256hex(D) !== AUTH_SHA256) return err('BAD_SHA');
  if (await sha256hex(L) !== LIC_SHA256) return err('BAD_LICENSE');
  if (await sha256hex(N) !== NOTICE_SHA256) return err('BAD_NOTICE');
  let d; try { d = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(D)); } catch (e) { return err('BAD_JSON'); }
  if (!d || d.schema !== META.schema || d.source !== META.source || d.license_uri !== META.license_uri || d.license_file !== META.license_file || d.notice !== META.notice
    || typeof d.license !== 'string' || !d.license.startsWith('Open Database License (ODbL) 1.0') || !Array.isArray(d.provinces) || !Array.isArray(d.regencies) || !d.counts) return err('BAD_SCHEMA');
  const seen = new Set(), prov = [], reg = [], pk = new Set();
  const okName = n => typeof n === 'string' && n.length > 0 && n.length <= 80 && NAME.test(n);
  for (const p of d.provinces) { if (!Array.isArray(p) || p.length !== 2 || !CODE_P.test(p[0]) || !okName(p[1]) || seen.has(p[0])) return err('BAD_PROVINCE', { at: p && p[0] }); seen.add(p[0]); pk.add(p[0]); prov.push(Object.freeze({ code: p[0], name: p[1], kind: 'provinsi', v: V })); }
  for (const r of d.regencies) { if (!Array.isArray(r) || r.length !== 4 || !CODE_R.test(r[0]) || r[1] !== r[0].slice(0, 2) || !pk.has(r[1]) || !okName(r[2]) || !KINDS.includes(r[3]) || seen.has(r[0])) return err('BAD_REGENCY', { at: r && r[0] }); seen.add(r[0]); reg.push(Object.freeze({ code: r[0], name: r[2], kind: r[3], v: V })); }
  const c = d.counts, k = x => reg.filter(r => r.kind === x).length;
  for (const key of Object.keys(EXPECT)) { const got = key === 'provinsi' ? prov.length : k(key); if (got !== EXPECT[key] || c[key] !== EXPECT[key]) return err('BAD_COUNTS', { at: key }); }
  if (Object.keys(c).length !== 5 || prov.length + reg.length !== TOTAL) return err('BAD_COUNTS');
  return Object.freeze({ ok: true, v: V, provinces: Object.freeze(prov), regencies: Object.freeze(reg), total: TOTAL });
}
// rencana batch: provinsi dulu (<=10), lalu kab/kota dikelompokkan per induk (<=10, satu induk per batch)
function planBatches(seed, have, B) {
  const out = [], todoP = seed.provinces.filter(x => !have.has(x.code));
  for (let i = 0; i < todoP.length; i += B) out.push(todoP.slice(i, i + B));
  const byP = new Map(); for (const x of seed.regencies) if (!have.has(x.code)) { const p = x.code.slice(0, 2); if (!byP.has(p)) byP.set(p, []); byP.get(p).push(x); }
  for (const l of byP.values()) for (let i = 0; i < l.length; i += B) out.push(l.slice(i, i + B));
  return out;
}
const same = (h, x) => !!h && Object.keys(h).length === 3 && h.name === x.name && h.kind === x.kind && h.v === x.v;
async function readServer(F, db) {
  const r = await F.getDocsFromServer(F.collection(db, 'oscGeoRef'));
  if (!r || !r.metadata || r.metadata.fromCache !== false || r.metadata.hasPendingWrites !== false) return { bad: 'CACHE' };
  for (const x of r.docs) if (!x.metadata || x.metadata.hasPendingWrites !== false || x.metadata.fromCache !== false) return { bad: 'CACHE' };
  return { have: new Map(r.docs.map(x => [x.id, x.data()])) };
}
function lossy(e) { const c = e && e.code; return !(c === 'permission-denied' || c === 'invalid-argument' || c === 'unauthenticated'); }
// seedGeo(F, db, me, raw, opt): opt.batch (1..10, bawaan 10), opt.timeoutMs, opt.dryRun (rencana saja, 0 tulis)
async function seedGeo(F, db, me, raw, opt) {
  opt = opt || {};
  const B = (Number.isInteger(opt.batch) && opt.batch >= 1 && opt.batch <= MAXB) ? opt.batch : MAXB;
  const T = (Number.isInteger(opt.timeoutMs) && opt.timeoutMs >= 1 && opt.timeoutMs <= 120000) ? opt.timeoutMs : TIMEOUT;
  const seed = await buildSeed(raw); if (!seed.ok) return seed;
  const S0 = sessOf(me); if (!S0) return err('AUTH');
  let confirmed = 0, pend = 0;
  const g = () => sessOf(me) === S0;
  try {
    const pre = await readServer(F, db); if (!g()) return err('AUTH', { confirmed: 0 }); if (pre.bad) return err(pre.bad, { confirmed: 0 });
    const have = pre.have, all = seed.provinces.concat(seed.regencies), want = new Map(all.map(x => [x.code, x]));
    const extra = [...have.keys()].filter(id => !want.has(id)); if (extra.length) return err('MISMATCH', { extra: extra.length, confirmed: 0 });
    for (const [id, h] of have) if (!same(h, want.get(id))) return err('MISMATCH', { at: id, confirmed: 0 });
    const plan = planBatches(seed, have, B), writes = plan.reduce((a, b) => a + b.length, 0);
    if (opt.dryRun) return { ok: true, dryRun: true, existing: have.size, planned: writes, batches: plan.length, maxPerBatch: Math.max(0, ...plan.map(b => b.length)) };
    for (const part of plan) {
      if (!g()) return err('AUTH', { confirmed });
      const b = F.writeBatch(db); part.forEach(x => b.set(F.doc(db, 'oscGeoRef', x.code), { name: x.name, kind: x.kind, v: x.v }));
      pend = part.length; let to;
      try { await Promise.race([b.commit(), new Promise((_, rj) => { to = setTimeout(() => rj(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), T); })]); }
      finally { clearTimeout(to); }
      confirmed += pend; pend = 0;
      if (!g()) return err('AUTH', { confirmed });
    }
    const post = await readServer(F, db); if (!g()) return err('AUTH', { confirmed }); if (post.bad) return err('POST_' + post.bad, { confirmed });
    if (post.have.size !== TOTAL) return err('POST_COUNT', { confirmed, got: post.have.size });
    for (const x of all) if (!same(post.have.get(x.code), x)) return err('POST_MISMATCH', { at: x.code, confirmed });
    return { ok: true, existing: have.size, written: confirmed, verified: TOTAL };
  } catch (e) {
    if (pend && (lossy(e) || !g())) return err('UNKNOWN', { confirmed, unconfirmed: pend, next: 'RECONCILE' });
    if (!g()) return err('AUTH', { confirmed });
    const c = e && e.code; return err(c === 'permission-denied' ? 'DENIED' : (c === 'unavailable' || c === 'deadline-exceeded' || c === 'failed-precondition') ? 'OFFLINE' : 'ERROR', { confirmed });
  }
}
const OSCGEOSEED = Object.freeze({ buildSeed, seedGeo, planBatches, AUTH_SHA256, V, TOTAL });
if (typeof module !== 'undefined') module.exports = OSCGEOSEED;
if (typeof window !== 'undefined') window.OSCGEOSEED = OSCGEOSEED;
