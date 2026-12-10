// [Claude] Proxy unduhan berkas principal — MOCK LOKAL SAJA (Issue #7, S10/S11).
//
// Status: PRODUCTION HOLD. Modul ini tidak dideploy, tidak memanggil layanan cloud, tidak
// memakai data asli. Semua dependensi (jam, verifikasi token, repositori otorisasi, audit,
// sumber byte, log) disuntikkan sehingga perilaku bisa diuji dengan fixture sintetis.
//
// Prinsip (kontrak ChatGPT PROXY-S10-S11-ACCEPTANCE-2026-12-08, commit 053d7ac):
//  - Admin SDK melewati Firestore rules, jadi otorisasi di sini EKSPLISIT: 5 dokumen hidup
//    (users, config, case, grant, keputusan) dibaca ulang pada setiap permintaan.
//  - Audit "intent" wajib diakui (ack) SEBELUM byte pertama dikirim. Gagal/timeout = tolak.
//  - Otorisasi divalidasi ulang tepat sebelum byte pertama (batas pencabutan).
//  - Lokasi penyimpanan diturunkan server dari (crew, case, file, versi); tidak pernah dari klien.
//  - Hanya GET tanpa Range/kondisional. Tidak ada 206/304, redirect, atau signed URL.
//  - Log operasional hanya berisi correlation id + kode hasil (tanpa token, PII, byte, lokasi).
//  - Kesalahan tak terduga = gagal tertutup (fail closed), nol byte.

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DECISION_RE = /^DEC-\d{4}-(?!0000)\d{4}$/;
const PATH_RE = /^\/v1\/cases\/([^/]+)\/files\/([^/]+)\/versions\/([^/]+)$/;
const FORBIDDEN_REQUEST_HEADERS = ['range', 'if-range', 'if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since'];

export const DENY_HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

export const REQUIRED_DEPS = ['clock', 'verifyToken', 'repo', 'audit', 'bytes', 'newCorrelationId', 'log'];
const REQUIRED_REPO = ['getUser', 'getConfig', 'getCase', 'getGrant', 'getDecision'];

// R5: tujuh dependensi diperiksa keberadaan DAN tipenya. Salah tipe = gagal tertutup.
export function depsValid(deps) {
  if (!deps || typeof deps !== 'object') return false;
  for (const k of ['clock', 'verifyToken', 'newCorrelationId', 'log']) if (typeof deps[k] !== 'function') return false;
  if (!deps.repo || typeof deps.repo !== 'object') return false;
  for (const k of REQUIRED_REPO) if (typeof deps.repo[k] !== 'function') return false;
  if (!deps.audit || typeof deps.audit.record !== 'function') return false;
  if (!deps.bytes || typeof deps.bytes.open !== 'function') return false;
  return true;
}

// Identitas scope yang harus identik antara audit intent, validasi ulang, validasi final, dan sumber byte.
const SCOPE_KEYS = ['crewUid', 'caseId', 'fileId', 'version', 'decisionRef'];
export const sameScope = (a, b) => !!a && !!b && SCOPE_KEYS.every((k) => a[k] === b[k]);

class Deny extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

function withTimeout(promise, ms) {
  let t;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(t)),
    new Promise((_, rej) => { t = setTimeout(() => rej(new Deny(503, 'audit_timeout')), ms); }),
  ]);
}

function ms(v) {
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  return NaN;
}

/**
 * Otorisasi hidup. Melempar Deny bila salah satu syarat gagal. Tidak pernah memakai cache.
 * Mengembalikan objek internal (tidak pernah dikirim ke klien).
 *
 * F01 (review ChatGPT 7574287782): jam tepercaya dibaca SETELAH seluruh lookup asinkron selesai.
 * Semua batas waktu (case.needEndsAt, grant.issuedAt/expiresAt, decision.expiresAt) dievaluasi
 * terhadap cap waktu itu, sehingga kedaluwarsa yang terlewati selama lookup tetap ditolak.
 * `clock()` melempar Deny 503 bila nilainya bukan angka hingga (gagal tertutup).
 * Residual: lima lookup tidak atomik; perubahan dokumen di antara lookup tetap mungkin
 * (dibatasi oleh validasi #2 dan #3, bukan dihilangkan).
 */
export async function authorize(repo, { uid, caseId, fileId, version, clock }) {
  const deny = (code) => { throw new Deny(403, code); };
  // Tahap 1: lookup (tanpa keputusan waktu).
  const user = await repo.getUser(uid);
  if (!user || user.role !== 'principal' || user.approved !== true) deny('user');
  const config = await repo.getConfig();
  if (!config || config.approved !== true || config.version !== 1) deny('config');
  const kase = await repo.getCase(caseId);
  if (!kase || kase.status !== 'open' || kase.principalUid !== uid) deny('case');
  const grant = await repo.getGrant(kase.crewUid, uid, caseId);
  if (!grant || grant.status !== 'active' || grant.purpose !== kase.purpose) deny('grant');
  if (typeof grant.decisionRef !== 'string' || !DECISION_RE.test(grant.decisionRef)) deny('decision_ref');
  if (!Array.isArray(grant.fileIds) || !grant.fileIds.includes(fileId)) deny('file');
  if (!grant.fileVersions || grant.fileVersions[fileId] !== version) deny('version');
  const dec = await repo.getDecision(grant.decisionRef);
  if (!dec || dec.status !== 'active') deny('decision');
  if (dec.principalUid !== uid || dec.crewUid !== kase.crewUid || dec.caseId !== caseId || dec.purpose !== kase.purpose) deny('decision_match');
  if (!Array.isArray(dec.fileIds) || !dec.fileIds.includes(fileId) || !dec.fileVersions || dec.fileVersions[fileId] !== version) deny('decision_scope');

  // Tahap 2: jam tepercaya dibaca setelah lookup terakhir, lalu SEMUA batas waktu dievaluasi ulang.
  const now = clock();
  const ne = ms(kase.needEndsAt), gi = ms(grant.issuedAt), ge = ms(grant.expiresAt), de = ms(dec.expiresAt);
  // R5: semua cap waktu wajib angka hingga; issuedAt di masa depan ditolak.
  if (!Number.isFinite(ne)) deny('case');
  if (!(now < ne)) deny('case');
  if (!Number.isFinite(gi) || !Number.isFinite(ge)) deny('grant_time');
  if (gi > now) deny('grant_future');
  if (!(gi < ge && now < ge)) deny('grant_time');
  if (ge > ne) deny('grant_need');
  if (!Number.isFinite(de) || !(now < de) || ge > de) deny('decision_time');
  // Lokasi byte diturunkan server, bukan dari permintaan.
  return { crewUid: kase.crewUid, caseId, fileId, version, decisionRef: grant.decisionRef };
}

export function createDownloadProxy(deps, opts = {}) {
  const auditTimeoutMs = opts.auditTimeoutMs ?? 2000;
  const drainTimeoutMs = opts.drainTimeoutMs ?? 30000;
  const finishTimeoutMs = opts.finishTimeoutMs ?? 30000;

  function emptyResponse(res, status, extra = {}) {
    res.writeHead(status, { ...DENY_HEADERS, 'Content-Length': '0', ...extra });
    res.end();
  }

  function safeLog(entry) {
    try { deps.log({ corr: entry.corr, event: entry.event, code: entry.code, bytes: entry.bytes }); } catch { /* log tidak boleh membuka jalur */ }
  }

  function now() {
    const t = deps.clock();
    if (typeof t !== 'number' || !Number.isFinite(t)) throw new Deny(503, 'clock');
    return t;
  }

  // Cap waktu untuk catatan outcome: jam tersuntik; bila jam rusak, null (bukan Date.now()).
  function safeAt() {
    try { const t = deps.clock(); return typeof t === 'number' && Number.isFinite(t) ? t : null; } catch { return null; }
  }

  async function auditGate(intent) {
    const ack = await withTimeout(deps.audit.record(intent), auditTimeoutMs);
    if (!ack || ack.ok !== true) throw new Deny(503, 'audit_rejected');
    return ack;
  }

  // R1: outcome dianggap TERCATAT hanya bila ack.ok === true. false/null/undefined/ACK rusak/
  // exception/timeout = tidak tercatat. Kegagalan ini tidak pernah memicu pengiriman ulang
  // dan tidak mengubah status respons; hanya dicatat sebagai 'outcome_unrecorded' di log.
  async function auditOutcome(corr, record) {
    let recorded = false;
    try {
      const ack = await withTimeout(deps.audit.record({ type: 'delivery_outcome', corr, ...record }), auditTimeoutMs);
      recorded = !!ack && ack.ok === true;
    } catch { recorded = false; }
    safeLog({ corr, event: recorded ? 'outcome_recorded' : 'outcome_unrecorded', code: record.outcome, bytes: record.bytesHandedToTransport ?? 0 });
    return recorded;
  }

  async function closeIter(iter) {
    try { if (iter && typeof iter.return === 'function') await iter.return(); } catch { /* sumber sudah gagal */ }
  }

  // R4: tunggu 'drain' bila write() mengembalikan false (backpressure); berhenti bila koneksi
  // ditutup atau batas waktu habis.
  function waitDrain(res) {
    return new Promise((resolve) => {
      let t;
      const done = (v) => { clearTimeout(t); res.off?.('drain', onDrain); res.off?.('close', onClose); resolve(v); };
      const onDrain = () => done('drain');
      const onClose = () => done('close');
      res.once('drain', onDrain);
      res.once('close', onClose);
      t = setTimeout(() => done('timeout'), drainTimeoutMs);
    });
  }

  // F02: `res.end()` hanya MEMINTA penyelesaian. Server dianggap selesai hanya setelah 'finish'
  // (atau writableFinished === true). Listener dipasang SEBELUM end; close/error/timeout ditangani;
  // hasil diputuskan tepat sekali dan semua listener dibersihkan.
  function endAndWaitFinish(res) {
    return new Promise((resolve) => {
      let settled = false, t;
      const handlers = {};
      const done = (v) => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        for (const [ev, fn] of Object.entries(handlers)) { try { res.off?.(ev, fn); } catch { /* abaikan */ } }
        // Cegah 'error' susulan tanpa listener menjatuhkan proses.
        try { res.once('error', () => {}); } catch { /* abaikan */ }
        resolve(v);
      };
      handlers.finish = () => done('finish');
      handlers.close = () => done(res.writableFinished === true ? 'finish' : 'close');
      handlers.error = () => done('error');
      for (const [ev, fn] of Object.entries(handlers)) res.once(ev, fn);
      t = setTimeout(() => done('timeout'), finishTimeoutMs);
      try { res.end(); } catch { done('end_threw'); return; }
      if (res.writableFinished === true) done('finish');
    });
  }

  return async function handle(req, res) {
    let corr = 'corr-unavailable';
    try {
      // P05/R5: dependensi hilang atau salah tipe = gagal tertutup.
      if (!depsValid(deps)) throw new Deny(503, 'missing_dependency');
      corr = String(deps.newCorrelationId());

      // P11/R3: hanya GET (405 + Allow: GET). Range dan seluruh header kondisional ditolak 403
      // karena kebijakan OSC (bukan 416): tidak ada 206/304.
      if (req.method !== 'GET') { safeLog({ corr, event: 'deny', code: 'method' }); return emptyResponse(res, 405, { Allow: 'GET' }); }
      const h = Object.fromEntries(Object.entries(req.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      if (FORBIDDEN_REQUEST_HEADERS.some((k) => k in h)) throw new Deny(403, 'conditional_or_range');

      // P08: jalur ketat; tanpa query, encoding, atau traversal.
      const raw = String(req.url || '');
      if (raw.includes('?') || raw.includes('%') || raw.includes('..') || raw.includes('\\')) throw new Deny(404, 'path');
      const m = PATH_RE.exec(raw);
      if (!m) throw new Deny(404, 'path');
      const [, caseId, fileId, version] = m;
      if (!UUID_V4_RE.test(caseId) || !ID_RE.test(fileId) || !/^[1-9]\d{0,5}$/.test(version)) throw new Deny(404, 'path');
      const ver = Number(version);

      // P02: token wajib, diverifikasi. Identitas HANYA dari token (header x-uid/x-role diabaikan).
      const auth = h.authorization;
      if (typeof auth !== 'string' || !auth.startsWith('Bearer ') || auth.length < 8) throw new Deny(401, 'token');
      let claims;
      try { claims = await deps.verifyToken(auth.slice(7)); } catch { throw new Deny(401, 'token'); }
      if (!claims || typeof claims.uid !== 'string' || claims.email_verified !== true) throw new Deny(401, 'token');
      const uid = claims.uid;
      const authz = () => authorize(deps.repo, { uid, caseId, fileId, version: ver, clock: now });

      // Validasi #1 (P03–P06): otorisasi hidup 5 dokumen.
      const scope = await authz();

      // P01/P07: audit intent diakui sebelum byte pertama.
      const intent = { type: 'delivery_intent', corr, at: now(), principalUid: uid, crewUid: scope.crewUid, caseId, fileId, version: ver, decisionRef: scope.decisionRef };
      await auditGate(intent);

      // Validasi #2 (P09): setelah ack intent, sebelum membuka sumber byte.
      let scope2;
      try {
        scope2 = await authz();
        if (!sameScope(scope2, intent)) throw new Deny(403, 'scope_changed');
      } catch (e) {
        await auditOutcome(corr, { at: safeAt(), outcome: 'denied_at_revalidation', bytesHandedToTransport: 0 });
        throw e;
      }

      // Sumber byte: lokasi dari scope server. Potongan pertama disiapkan sebelum writeHead.
      const ref = { crewUid: scope2.crewUid, caseId: scope2.caseId, fileId: scope2.fileId, version: scope2.version };
      let iter, first;
      try {
        iter = deps.bytes.open(ref)[Symbol.asyncIterator]();
        first = await iter.next();
      } catch {
        await closeIter(iter);
        await auditOutcome(corr, { at: safeAt(), outcome: 'source_failed', bytesHandedToTransport: 0 });
        throw new Deny(503, 'source');
      }

      // Validasi #3 (R2): FINAL, setelah potongan pertama siap dan sebelum writeHead/byte pertama.
      // Scope final wajib identik dengan audit intent dan referensi sumber byte.
      try {
        const scope3 = await authz();
        if (!sameScope(scope3, intent) || !sameScope(scope3, { ...ref, decisionRef: intent.decisionRef })) throw new Deny(403, 'scope_changed');
      } catch (e) {
        await closeIter(iter);
        await auditOutcome(corr, { at: safeAt(), outcome: 'denied_at_final_check', bytesHandedToTransport: 0 });
        throw e;
      }

      // R4: klien sudah putus sebelum byte pertama -> jangan kirim header/byte.
      if (res.destroyed) {
        await closeIter(iter);
        await auditOutcome(corr, { at: safeAt(), outcome: 'client_disconnected_before_first_byte', bytesHandedToTransport: 0, serverCompleted: false, clientReceipt: 'unconfirmed' });
        return;
      }

      res.writeHead(200, {
        ...DENY_HEADERS,
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${fileId}-v${ver}.bin"`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Accept-Ranges': 'none',
        'X-Correlation-Id': corr,
      });

      // R4: bedakan (a) byte diserahkan ke transport, (b) respons diselesaikan server,
      // (c) penerimaan klien — (c) TIDAK PERNAH diklaim oleh proxy ('unconfirmed').
      let handed = 0;
      let outcome = null;
      let step = first;
      while (!step.done) {
        if (res.destroyed) { outcome = 'client_disconnected'; break; }
        const chunk = Buffer.from(step.value);
        let ok;
        try { ok = res.write(chunk); } catch { outcome = 'transport_write_failed'; break; }
        handed += chunk.length;
        if (ok === false) {
          const why = await waitDrain(res);
          if (why === 'close' || res.destroyed) { outcome = 'client_disconnected'; break; }
          if (why === 'timeout') { outcome = 'transport_stalled'; break; }
        }
        try { step = await iter.next(); } catch { outcome = 'source_failed_partial'; break; }
      }
      let serverCompleted = false;
      let endRequested = false;
      if (outcome === null) {
        if (res.destroyed) outcome = 'client_disconnected';
        else {
          endRequested = true;
          const fin = await endAndWaitFinish(res);
          if (fin === 'finish') { serverCompleted = true; outcome = 'server_completed'; }
          else if (fin === 'end_threw') outcome = 'transport_end_failed';
          else if (fin === 'close') outcome = 'client_disconnected_before_finish';
          else if (fin === 'error') outcome = 'transport_error_before_finish';
          else outcome = 'transport_finish_timeout';
        }
      }
      if (!serverCompleted) {
        await closeIter(iter);
        try { if (typeof res.destroy === 'function' && !res.destroyed) res.destroy(); } catch { /* abaikan */ }
      }
      await auditOutcome(corr, { at: safeAt(), outcome, bytesHandedToTransport: handed, endRequested, serverCompleted, clientReceipt: 'unconfirmed' });
      return;
    } catch (e) {
      const status = e instanceof Deny ? e.status : 503;
      const code = e instanceof Deny ? e.code : 'exception';
      safeLog({ corr, event: 'deny', code });
      // P03: respons tolak seragam; tidak membedakan case milik orang lain vs tidak ada.
      const st = status === 403 || status === 404 ? 403 : status;
      try { if (!res.headersSent) emptyResponse(res, st, st === 401 ? { 'WWW-Authenticate': 'Bearer' } : {}); } catch { /* abaikan */ }
    }
  };
}
