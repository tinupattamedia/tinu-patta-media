// S3f-DREV-WIRE r1 (Dot #8228132836): konfirmasi pasca-tulis juga mensyaratkan drev persis (buat 0, edit cur+1); beda/hilang = CONFLICT, bukan tersimpan — r0: revisi data kasus drev (rules r5 S3f-CONSENT-BIND): buat = 0; setiap edit pemohon = drev+1 terikat bacaan transaksi; kasus tanpa drev (legacy) gagal-tertutup
// CERT-PORTAL-FLOW-01 S2UI-73T r4 (token siklus kasus createdAt — CASE-CYCLE-ABA-01 DIGITAL #8218010743) + r3 (token siklus/otorisasi persis) + r2 (kode rujukan; di atas S2 UI r2; rules S3-73t r1) + S2 UI r1 (REVISE DIGITAL #8216340278 butir 2) — lapisan data portal diklat (privat, offline; bukan rilis). Rp0, tanpa Functions.
// SDK disuntikkan (F = fungsi modular Firestore asli: doc, collection, query, where, writeBatch, runTransaction,
// serverTimestamp, getDocFromServer, getDocsFromServer). H = helper S2e r2 (submitPlan, recordedFrom, canonicalPrefDate).
// Prinsip: hanya bacaan SERVER (bukan cache) yang dipakai; galat/cache -> {ok:false, code}, tidak pernah null/"tidak ada".
// Status "diterima" hanya dari recordedFrom (S2e r2); label dari statusLabel (S2c r1). Jembatan mailto REV03 terpisah.
const T_FIELDS = ['location', 'contact', 'lang', 'consentProc'];
const NOTICE_V = 'PN-DIKLAT-F1-20270101';   // G6 p1-r1: versi pemberitahuan pemrosesan (sama dengan train.html & rules tNoticeV)
const GEO_RE = /^[0-9]{2}([.][0-9]{2})?$/;
const ADMIN_NEXT = { SUBMITTED: ['OSC_REVIEW'], OSC_REVIEW: ['NEED_INFO', 'OSC_VERIFIED'], NEED_INFO: ['CANCELLED'], OSC_VERIFIED: ['CANCELLED'] };   // p1-r2 (Dot #8273342233): penutupan kasus oleh OSC (jam retensi mulai)   // S2: tanpa penugasan/lembaga (S3)
const ADMIN_QUEUE = ['SUBMITTED', 'OSC_REVIEW', 'NEED_INFO', 'OSC_VERIFIED'];
const PROGRAMS = ['BST', 'AFF', 'MEFA', 'SAT'];

function err(code, extra) { return Object.assign({ ok: false, code }, extra || {}); }
// r1: 'server' = fromCache:false DAN hasPendingWrites:false (tulisan lokal tertunda bukan bukti)
function fromServer(snap) { return !!(snap && snap.metadata && snap.metadata.fromCache === false && snap.metadata.hasPendingWrites === false); }
function revOk(v) { return Number.isInteger(v) && v >= 0; }
// 73t: timestamp server identik (seconds+nanoseconds); bukan perbandingan string/klien
function sameTs(a, b) {
  return !!(a && b && Number.isInteger(a.seconds) && Number.isInteger(b.seconds) && a.seconds > 0
    && a.seconds === b.seconds && (a.nanoseconds || 0) === (b.nanoseconds || 0));
}
const CLOSED = ['CANCELLED', 'COMPLETED'];
function tsTok(v) { return (v && Number.isInteger(v.seconds)) ? { seconds: v.seconds, nanoseconds: v.nanoseconds || 0 } : null; }
function tsTokOk(v) { return !!(v && Number.isInteger(v.seconds) && v.seconds > 0 && Number.isInteger(v.nanoseconds) && v.nanoseconds >= 0); }
const REF_RE = /^RA1\.([A-Za-z0-9]{1,128})\.(i_[a-f0-9]{64})$/;
function parseRef(ref) { const m = typeof ref === 'string' ? REF_RE.exec(ref.trim()) : null; return m ? { uid: m[1], ik: m[2] } : null; }
function errCode(e) {
  const c = e && e.code;
  if (c === 'permission-denied') return 'DENIED';
  if (c === 'unavailable' || c === 'failed-precondition' || c === 'deadline-exceeded') return 'OFFLINE';
  return 'ERROR';
}
// validasi klien = cermin tAppFields (rules tetap otoritas)
function validate(form, status, H) {
  const f = form || {};
  const bad = [];
  if (typeof f.program !== 'string' || !PROGRAMS.includes(f.program)) bad.push('program');
  if (f.kind !== 'NEW' && f.kind !== 'RENEWAL') bad.push('kind');
  if (typeof f.location !== 'string' || !GEO_RE.test(f.location)) bad.push('location');
  if (typeof f.contact !== 'string' || f.contact.trim().length === 0 || f.contact.length > 120) bad.push('contact');
  if (f.lang !== 'id' && f.lang !== 'en') bad.push('lang');
  if (typeof f.consentProc !== 'boolean') bad.push('consentProc');
  if (H.canonicalPrefDate(f.prefDate) === null) bad.push('prefDate');
  if (status !== 'DRAFT' && status !== 'SUBMITTED') bad.push('status');
  if (f.consentProc !== true) bad.push('consentProc');   // p1-r2: consent wajib untuk SETIAP simpan (termasuk draf)
  return [...new Set(bad)];
}

function makeTrainApi(F, db, user, H) {
  const uid = user && user.uid;
  const appRef = id => F.doc(db, 'oscTrainApps', id);
  async function serverGet(ref) {
    try { const s = await F.getDocFromServer(ref); return fromServer(s) ? { ok: true, snap: s } : err('CACHE'); }
    catch (e) { return err(errCode(e)); }
  }
  async function serverQuery(q) {
    try {
      const r = await F.getDocsFromServer(q);
      if (!fromServer(r) || !Array.isArray(r.docs) || !r.docs.every(fromServer)) return err('CACHE');
      return { ok: true, docs: r.docs };
    } catch (e) { return err(errCode(e)); }
  }
  // milik sendiri pada path persis: ada, uid cocok, id cocok
  async function ownCase(appId) {
    if (!uid) return err('AUTH');
    const r = await serverGet(appRef(appId)); if (!r.ok) return r;
    if (!r.snap.exists()) return err('NOT_FOUND');
    const d = r.snap.data() || {};
    if (r.snap.id !== appId || d.uid !== uid || !revOk(d.rev)) return err('CONFLICT');
    return { ok: true, snap: r.snap, cur: d };
  }
  // konfirmasi pasca-tulis: dokumen persis ada, identitas cocok, rev = harapan, status = harapan; selain itu UNCONFIRMED/CONFLICT
  async function confirm(appId, want) {
    const a = await serverGet(appRef(appId)); if (!a.ok) return err('UNCONFIRMED', { appId, cause: a.code });
    if (!a.snap.exists()) return err('UNCONFIRMED', { appId, cause: 'MISSING' });
    const d = a.snap.data() || {};
    if (a.snap.id !== appId || d.uid !== want.uid || d.gen !== want.gen || d.rev !== want.rev || d.status !== want.status) return err('CONFLICT', { appId });
    if (want.drev !== undefined && d.drev !== want.drev) return err('CONFLICT', { appId, cause: 'DREV' });   // S3f r1
    if (want.ct && !sameTs(d.createdAt, want.ct)) return err('CONFLICT', { appId, cause: 'CYCLE' });   // r4: kasus lain (dipurge/dibuat ulang) bukan konfirmasi
    return { ok: true, snap: a.snap, d };
  }
  // r4 (CASE-CYCLE-ABA-01): tulis hanya bila kasus persis yang ditampilkan — rev DAN createdAt (detik+nanodetik) —
  // dibanding ulang di dalam transaksi (bacaan server); purge/dibuat ulang dengan appId/gen/rev sama -> STALE, 0 tulis.
  async function casWrite(appId, expectRev, expectCt, guard, patch) {
    let res;
    try {
      res = await F.runTransaction(db, async tx => {
        const g = await tx.get(appRef(appId));
        if (!g.exists()) return { code: 'NOT_FOUND' };
        const d = g.data() || {};
        if (g.id !== appId || !revOk(d.rev)) return { code: 'CONFLICT' };
        if (d.rev !== expectRev || !sameTs(d.createdAt, expectCt)) return { code: 'STALE', rev: d.rev };
        const bad = guard(d); if (bad) return { code: bad };
        tx.update(appRef(appId), patch); return { code: 'OK' };
      });
    } catch (e) { return err(e && e.code === 'permission-denied' ? 'CONFLICT_OR_DENIED' : errCode(e)); }
    if (!res || res.code !== 'OK') return err((res && res.code) || 'ERROR', res && res.rev !== undefined ? { rev: res.rev } : undefined);
    return { ok: true };
  }
  function item(s) {
    const d = s.data() || {};
    return { appId: s.id, status: d.status, program: d.program, kind: d.kind, prefDate: d.prefDate || null,
      location: d.location, lang: d.lang, rev: d.rev, gen: d.gen, ct: tsTok(d.createdAt),
      recorded: H.recordedFrom(s, { uid: d.uid, gen: d.gen, appId: s.id }) };
  }
  return {
    // kepala niat milik sendiri: null hanya bila server menyatakan tidak ada
    async readHead(form) {
      if (!uid) return err('AUTH');
      const pl = await H.submitPlan(uid, form, null); if (!pl) return err('INVALID');
      const r = await serverGet(F.doc(db, 'oscTrainUsers', uid, 'intent', pl.ik)); if (!r.ok) return r;
      if (!r.snap.exists()) return { ok: true, head: null };
      if (r.snap.id !== pl.ik) return err('CONFLICT');
      const d = r.snap.data();
      if (!Number.isInteger(d.gen) || typeof d.appId !== 'string' || !d.at || !Number.isInteger(d.at.seconds)) return err('CONFLICT');
      return { ok: true, head: { gen: d.gen, appId: d.appId, at: d.at }, ik: pl.ik };
    },
    async submit(form, status) {
      if (!uid) return err('AUTH');
      const bad = validate(form, status, H); if (bad.length) return err('INVALID', { fields: bad });
      const h = await this.readHead(form); if (!h.ok) return h;
      if (h.head) {                                   // satu kasus aktif per niat
        const p = await serverGet(appRef(h.head.appId));
        // r2: kasus sebelumnya yang sudah dihapus (hak hapus) tidak bisa dibaca pemilik (rules: resource null -> DENIED); kasus aktif milik sendiri selalu terbaca.
        if (!p.ok && p.code !== 'DENIED') return p;
        if (p.ok && p.snap.exists() && !['CANCELLED', 'COMPLETED'].includes(p.snap.data().status)) return err('ACTIVE_EXISTS', { appId: h.head.appId });
      }
      const plan = await H.submitPlan(uid, form, h.head ? { gen: h.head.gen, appId: h.head.appId } : null); if (!plan) return err('PLAN');
      // 73t (Keputusan Direktur #8215048977, rules S3-73t r1): niat sama dalam masa retensi -> wajib otorisasi OSC
      // {gen = gen berikut, hat = at kepala saat ini}; dikonsumsi (dihapus) pada batch yang sama.
      let grantRef = null;
      if (h.head) {
        grantRef = F.doc(db, 'oscTrainUsers', uid, 'reapply', plan.ik);
        const g = await serverGet(grantRef); if (!g.ok) return g;
        if (!g.snap.exists()) return err('REAPPLY_NEEDED', { appId: h.head.appId, ref: 'RA1.' + uid + '.' + plan.ik });
        const gd = g.snap.data() || {};
        if (gd.gen !== plan.gen || !sameTs(gd.hat, h.head.at)) return err('REAPPLY_STALE', { appId: h.head.appId, ref: 'RA1.' + uid + '.' + plan.ik });
      }
      const ts = F.serverTimestamp();
      const v = { uid, program: form.program, kind: form.kind, location: form.location, contact: form.contact.trim(),
        lang: form.lang, consentProc: form.consentProc, noticeV: NOTICE_V, consentAt: ts, status, rev: 0, gen: plan.gen, drev: 0, createdAt: ts, updatedAt: ts };
      if (H.canonicalPrefDate(form.prefDate) !== '-') v.prefDate = form.prefDate;
      try {
        const b = F.writeBatch(db);
        b.set(appRef(plan.appId), v);
        b.set(F.doc(db, 'oscTrainUsers', uid, 'intent', plan.ik), { gen: plan.gen, appId: plan.appId, at: ts });
        if (grantRef) b.delete(grantRef);
        await b.commit();
      } catch (e) { return err(errCode(e)); }
      const c = await confirm(plan.appId, { uid, gen: plan.gen, rev: 0, status, drev: 0 });   // tertulis? belum terbukti -> bukan "tersimpan"/"diterima"
      if (!c.ok) return c;
      const recorded = H.recordedFrom(c.snap, { uid, gen: plan.gen, appId: plan.appId });
      if (status === 'SUBMITTED' && recorded !== true) return err('UNCONFIRMED', { appId: plan.appId, cause: 'NOT_RECORDED' });
      return { ok: true, appId: plan.appId, gen: plan.gen, status, rev: 0, saved: true, recorded };
    },
    async listMine() {
      if (!uid) return err('AUTH');
      const q = await serverQuery(F.query(F.collection(db, 'oscTrainApps'), F.where('uid', '==', uid))); if (!q.ok) return q;
      if (!q.docs.every(s => (s.data() || {}).uid === uid)) return err('CONFLICT');
      return { ok: true, items: q.docs.map(item) };
    },
    // r1: detail segar milik sendiri untuk "lanjutkan" (kontak hanya dari kasus INI; persetujuan tidak disalin)
    async getMine(appId) {
      const o = await ownCase(appId); if (!o.ok) return o;
      const d = o.cur;
      return { ok: true, item: { appId, uid: d.uid, status: d.status, program: d.program, kind: d.kind, prefDate: d.prefDate || null,
        location: d.location, contact: d.contact, lang: d.lang, rev: d.rev, gen: d.gen, ct: tsTok(d.createdAt) } };
    },
    // edit DRAFT/NEED_INFO (niat tidak bisa diubah; ganti niat = tarik + baru). r1: expectRev bertipe WAJIB = rev yang ditampilkan.
    async update(appId, changes, status, expectRev, expectCt) {
      if (!revOk(expectRev)) return err('INVALID', { fields: ['rev'] });
      if (!tsTokOk(expectCt)) return err('INVALID', { fields: ['ct'] });   // r4: token siklus kasus WAJIB
      const o = await ownCase(appId); if (!o.ok) return o;
      const cur = o.cur;
      if (cur.rev !== expectRev || !sameTs(cur.createdAt, expectCt)) return err('STALE', { rev: cur.rev });
      if (!['DRAFT', 'NEED_INFO'].includes(cur.status)) return err('NOT_EDITABLE');
      if (!Number.isInteger(cur.drev) || cur.drev < 0) return err('LEGACY_CASE');   // S3f: tanpa revisi data -> tidak diedit (gagal-tertutup)
      const next = Object.assign({}, cur);
      for (const k of T_FIELDS) if (changes && k in changes) next[k] = k === 'contact' ? String(changes[k]).trim() : changes[k];
      const bad = validate(next, status, H); if (bad.length) return err('INVALID', { fields: bad });
      const patch = { status, rev: expectRev + 1, drev: cur.drev + 1, noticeV: NOTICE_V, consentAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() };   // G6: setiap edit terikat versi pemberitahuan berlaku
      for (const k of T_FIELDS) if (next[k] !== cur[k]) patch[k] = next[k];
      const w = await casWrite(appId, expectRev, expectCt, d => d.uid !== uid ? 'CONFLICT' : (!['DRAFT', 'NEED_INFO'].includes(d.status) ? 'NOT_EDITABLE' : (d.drev !== cur.drev ? 'STALE' : null)), patch);
      if (!w.ok) return w;
      const c = await confirm(appId, { uid, gen: cur.gen, rev: expectRev + 1, status, ct: expectCt, drev: cur.drev + 1 }); if (!c.ok) return c;
      const recorded = H.recordedFrom(c.snap, { uid, gen: cur.gen, appId });
      if (status === 'SUBMITTED' && recorded !== true) return err('UNCONFIRMED', { appId, cause: 'NOT_RECORDED' });
      return { ok: true, status, rev: expectRev + 1, saved: true, recorded };
    },
    async withdraw(appId, expectRev, expectCt) {
      if (!revOk(expectRev)) return err('INVALID', { fields: ['rev'] });
      if (!tsTokOk(expectCt)) return err('INVALID', { fields: ['ct'] });
      const o = await ownCase(appId); if (!o.ok) return o;
      const cur = o.cur;
      if (cur.rev !== expectRev || !sameTs(cur.createdAt, expectCt)) return err('STALE', { rev: cur.rev });
      if (['COMPLETED', 'CANCELLED'].includes(cur.status)) return err('NOT_EDITABLE');
      const w = await casWrite(appId, expectRev, expectCt, d => d.uid !== uid ? 'CONFLICT' : (CLOSED.includes(d.status) ? 'NOT_EDITABLE' : null),
        { status: 'CANCELLED', rev: expectRev + 1, updatedAt: F.serverTimestamp() });
      if (!w.ok) return w;
      const c = await confirm(appId, { uid, gen: cur.gen, rev: expectRev + 1, status: 'CANCELLED', ct: expectCt }); if (!c.ok) return c;
      return { ok: true, status: 'CANCELLED', rev: expectRev + 1 };
    },
    // ---- antrean admin OSC (rules: tAdm) ----
    // 73t r2 (REVISE Dot #8217005676): otorisasi lewat KODE RUJUKAN buram milik pemohon (RA1.<uid>.<ik>), bukan daftar kasus:
    // tetap bisa setelah data pribadi dihapus (kepala + tombstone), tanpa merekonstruksi PII, tanpa baris kembar.
    async adminResolveRef(ref) {
      const m = parseRef(ref); if (!m) return err('INVALID_REF');
      const hr = await serverGet(F.doc(db, 'oscTrainUsers', m.uid, 'intent', m.ik)); if (!hr.ok) return hr;
      if (!hr.snap.exists()) return err('NOT_FOUND');
      const hd = hr.snap.data() || {};
      if (!Number.isInteger(hd.gen) || typeof hd.appId !== 'string' || !hd.at || !Number.isInteger(hd.at.seconds)) return err('CONFLICT');
      const tb = await serverGet(F.doc(db, 'oscTrainTomb', hd.appId)); if (!tb.ok) return tb;
      let closed = null;
      if (tb.snap.exists()) closed = 'TOMB';
      else {
        const ap = await serverGet(appRef(hd.appId)); if (!ap.ok) return ap;
        if (ap.snap.exists()) {
          const d = ap.snap.data() || {};
          if (d.uid !== m.uid || d.gen !== hd.gen) return err('CONFLICT');
          if (!CLOSED.includes(d.status)) return err('NOT_CLOSED');
          closed = 'APP';
        } else return err('NOT_FOUND');   // tanpa kasus & tombstone: kepala menunggu purge, bukan untuk otorisasi
      }
      const gr = await serverGet(F.doc(db, 'oscTrainUsers', m.uid, 'reapply', m.ik)); if (!gr.ok) return gr;
      let grant = 'NONE', gtok = null;
      if (gr.snap.exists()) { const g = gr.snap.data() || {}; grant = (g.gen === hd.gen + 1 && sameTs(g.hat, hd.at)) ? 'VALID' : 'STALE'; gtok = { gen: g.gen, hat: tsTok(g.hat), at: tsTok(g.at) }; }
      // r3 (REVISE Dot #8217244998): token siklus persis (gen + at kepala) dan identitas otorisasi (gen/hat/at) untuk konfirmasi
      return { ok: true, ref, gen: hd.gen, nextGen: hd.gen + 1, closed, grant, head: { gen: hd.gen, at: tsTok(hd.at) }, grantTok: gtok, _m: m, _at: hd.at };
    },
    // konfirmasi eksplisit: expectGen = generasi yang dilihat admin saat memeriksa
    async adminGrantByRef(ref, expect) {
      if (!expect || !revOk(expect.gen) || !tsTokOk(expect.at)) return err('INVALID', { fields: ['head'] });
      const r = await this.adminResolveRef(ref); if (!r.ok) return r;
      if (r.gen !== expect.gen || !sameTs(r._at, expect.at)) return err('STALE');   // siklus lain (purge/dibuat ulang) -> periksa ulang
      if (r.nextGen > 50) return err('LIMIT');
      if (r.grant === 'VALID') return { ok: true, already: true };
      if (r.grant === 'STALE') return err('GRANT_STALE');
      const gref = F.doc(db, 'oscTrainUsers', r._m.uid, 'reapply', r._m.ik);
      try { await F.setDoc(gref, { gen: r.nextGen, hat: r._at, at: F.serverTimestamp() }); }
      catch (e) { return err(e && e.code === 'permission-denied' ? 'CONFLICT_OR_DENIED' : errCode(e)); }
      const c = await serverGet(gref); if (!c.ok) return err('UNCONFIRMED', { cause: c.code });
      const cd = c.snap.exists() ? c.snap.data() : null;
      if (!cd || cd.gen !== r.nextGen || !sameTs(cd.hat, r._at)) return err('UNCONFIRMED', { cause: 'MISSING' });
      return { ok: true, already: false };
    },
    // r3: cabut hanya otorisasi yang terlihat persis (gen/hat/at) — baca+banding+hapus dalam transaksi; berubah -> STALE
    async adminRevokeByRef(ref, expectGrant) {
      const m = parseRef(ref); if (!m) return err('INVALID_REF');
      if (!expectGrant || !Number.isInteger(expectGrant.gen) || !tsTokOk(expectGrant.hat) || !tsTokOk(expectGrant.at)) return err('INVALID', { fields: ['grant'] });
      const gref = F.doc(db, 'oscTrainUsers', m.uid, 'reapply', m.ik);
      let res;
      try {
        res = await F.runTransaction(db, async tx => {
          const g = await tx.get(gref);
          if (!g.exists()) return 'GONE';
          const d = g.data() || {};
          if (d.gen !== expectGrant.gen || !sameTs(d.hat, expectGrant.hat) || !sameTs(d.at, expectGrant.at)) return 'STALE';
          tx.delete(gref); return 'OK';
        });
      } catch (e) { return err(e && e.code === 'permission-denied' ? 'CONFLICT_OR_DENIED' : errCode(e)); }
      if (res === 'STALE') return err('STALE');
      if (res === 'GONE') return err('NOT_FOUND');
      const c = await serverGet(gref); if (!c.ok) return err('UNCONFIRMED', { cause: c.code });
      return c.snap.exists() ? err('UNCONFIRMED') : { ok: true };
    },
    async adminQueue() {
      const q = await serverQuery(F.query(F.collection(db, 'oscTrainApps'), F.where('status', 'in', ADMIN_QUEUE))); if (!q.ok) return q;
      return { ok: true, items: q.docs.map(s => Object.assign(item(s), { contact: s.data().contact })) };
    },
    async adminMove(appId, to, expectRev, expectCt) {
      if (!revOk(expectRev)) return err('INVALID', { fields: ['rev'] });     // r1: expectRev bertipe WAJIB
      if (!tsTokOk(expectCt)) return err('INVALID', { fields: ['ct'] });      // r4: token siklus kasus WAJIB
      const r = await serverGet(appRef(appId)); if (!r.ok) return r;
      if (!r.snap.exists()) return err('NOT_FOUND');
      const cur = r.snap.data() || {};
      if (r.snap.id !== appId || !revOk(cur.rev)) return err('CONFLICT');
      if (cur.rev !== expectRev || !sameTs(cur.createdAt, expectCt)) return err('STALE', { rev: cur.rev });
      if (!(ADMIN_NEXT[cur.status] || []).includes(to)) return err('BAD_TRANSITION');
      const w = await casWrite(appId, expectRev, expectCt, d => (d.uid !== cur.uid || d.gen !== cur.gen) ? 'CONFLICT' : (!(ADMIN_NEXT[d.status] || []).includes(to) ? 'BAD_TRANSITION' : null),
        { status: to, rev: expectRev + 1, updatedAt: F.serverTimestamp() });
      if (!w.ok) return w;
      const c = await confirm(appId, { uid: cur.uid, gen: cur.gen, rev: expectRev + 1, status: to, ct: expectCt }); if (!c.ok) return c;
      return { ok: true, status: to, rev: expectRev + 1 };
    },
  };
}
const API = { makeTrainApi, validate, ADMIN_NEXT, ADMIN_QUEUE, PROGRAMS, CLOSED, sameTs, parseRef };
if (typeof module !== 'undefined') module.exports = API;
if (typeof window !== 'undefined') window.OSCTrainData = API;
