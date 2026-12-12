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
// F03: penanda listener milik proxy (untuk uji kepemilikan listener; listener platform tidak ditandai).
export const LIFECYCLE_OWNED = Symbol.for('osc.proxy.lifecycleOwned');

const SCOPE_KEYS = ['crewUid', 'caseId', 'fileId', 'version', 'decisionRef'];
export const sameScope = (a, b) => !!a && !!b && SCOPE_KEYS.every((k) => a[k] === b[k]);

class Deny extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

// Promise yang kalah race tetap punya handler (Promise.race memasangnya), jadi penolakan susulan
// setelah timeout tidak menjadi unhandled rejection (F04 butir 5).
function withTimeout(promise, ms, code = 'audit_timeout') {
  let t;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(t)),
    new Promise((_, rej) => { t = setTimeout(() => rej(new Deny(503, code)), ms); }),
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
  const sourceTimeoutMs = opts.sourceTimeoutMs ?? 30000;
  const cleanupTimeoutMs = opts.cleanupTimeoutMs ?? 5000;
  // F04 butir 2: setiap validasi (5 lookup) berbatas waktu; repositori macet = gagal tertutup.
  const repoTimeoutMs = opts.repoTimeoutMs ?? 5000;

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

  // F03: penantian berbatas. Mengembalikan {kind:'value'|'threw'|'timeout'|'transport'}; tidak pernah
  // melempar. Promise yang kalah (mis. iter.next() yang tertunda) tetap ditangani agar tidak ada
  // penolakan tak tertangani.
  function settle(p, timeoutMs, abortP) {
    let t;
    const valP = Promise.resolve().then(() => p()).then((value) => ({ kind: 'value', value }), (err) => ({ kind: 'threw', err }));
    const timeP = new Promise((r) => { t = setTimeout(() => r({ kind: 'timeout' }), timeoutMs); });
    return Promise.race(abortP ? [valP, timeP, abortP] : [valP, timeP]).finally(() => clearTimeout(t));
  }

  // F03: cleanup sumber berbatas waktu. 'closed' | 'failed' | 'timeout' | 'none'.
  async function closeIterBounded(iter) {
    if (!iter || typeof iter.return !== 'function') return 'none';
    const r = await settle(() => iter.return(), cleanupTimeoutMs);
    return r.kind === 'value' ? 'closed' : r.kind === 'timeout' ? 'timeout' : 'failed';
  }

  // F03: pengamatan transport milik proxy, dipasang setelah intent diakui dan SEBELUM writeHead/write.
  // - 'error' dan 'close' asinkron selama backpressure, saat iter.next() tertunda, atau saat menunggu
  //   'finish' membangunkan penantian yang sedang berjalan (bukan dilempar di luar promise).
  // - detach() melepas listener 'close' milik proxy. Listener 'error' milik proxy SENGAJA tetap
  //   terpasang sebagai sink (ditandai LIFECYCLE_OWNED) agar 'error' susulan tidak menjatuhkan proses.
  //   Ini residual yang terdokumentasi dan diuji: tepat satu listener 'error' milik proxy per respons.
  // - Listener milik platform tidak pernah disentuh.
  // F04 butir 3: bila pemasangan listener melempar, error dilempar ke pemanggil (yang mencatat
  // outcome 'lifecycle_attach_failed' tepat sekali). Listener 'error' dipasang lebih dulu sehingga
  // kegagalan memasang 'close' tetap meninggalkan sink 'error'.
  function createLifecycle(res) {
    const st = { error: false, closed: false, done: false };
    let waiter = null;
    const poke = () => { const w = waiter; waiter = null; if (w) w({ kind: 'transport' }); };
    const onError = () => { st.error = true; poke(); };
    const onClose = () => { st.closed = true; poke(); };
    onError[LIFECYCLE_OWNED] = true;
    onClose[LIFECYCLE_OWNED] = true;
    res.on('error', onError);
    res.on('close', onClose);
    return {
      st,
      // F04 butir 1/2: socket yang sudah tertutup sebelum listener terpasang juga dihitung putus.
      aborted: () => st.error || st.closed || res.destroyed === true || res.socket?.destroyed === true,
      transportOutcome: (suffix = '') => (st.error ? `transport_error${suffix}` : `client_disconnected${suffix}`),
      wait(p, timeoutMs) {
        if (st.error || st.closed) return Promise.resolve({ kind: 'transport' });
        const abortP = new Promise((r) => { waiter = r; });
        return settle(p, timeoutMs, abortP).finally(() => { waiter = null; });
      },
      detach() { try { res.off('close', onClose); } catch { /* abaikan */ } },
    };
  }

  // F02 + F03: `res.end()` hanya MEMINTA penyelesaian. Server dianggap selesai hanya setelah 'finish'
  // (atau writableFinished === true). Listener 'finish' dipasang SEBELUM end; error/close datang
  // lewat lifecycle; batas waktu berlaku; listener 'finish' dilepas setelah keputusan.
  async function endAndWaitFinish(res, lc) {
    let finished = false, resolveFin;
    const finP = new Promise((r) => { resolveFin = r; });
    const onFinish = () => { finished = true; resolveFin(); };
    res.once('finish', onFinish);
    try {
      try { res.end(); } catch { return 'end_threw'; }
      if (finished || res.writableFinished === true) return 'finish';
      const w = await lc.wait(() => finP, finishTimeoutMs);
      if (finished || res.writableFinished === true) return 'finish';
      if (w.kind === 'timeout') return 'timeout';
      return lc.st.error ? 'error' : 'close';
    } finally { try { res.off('finish', onFinish); } catch { /* abaikan */ } }
  }

  // F03 + F04 butir 4: konversi potongan. Diterima: string, Uint8Array (termasuk Buffer), ArrayBuffer.
  // Ditolak (source_invalid_chunk): typed array lain (mis. Uint16Array), DataView, SharedArrayBuffer,
  // angka, objek, null.
  function toBuf(v) {
    if (typeof v === 'string' || v instanceof Uint8Array || v instanceof ArrayBuffer) return Buffer.from(v);
    throw new TypeError('invalid_chunk');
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

      // Validasi #1 (P03–P06): otorisasi hidup 5 dokumen, berbatas waktu (belum ada intent -> tanpa outcome).
      const scope = await withTimeout(authz(), repoTimeoutMs, 'repo_timeout');

      // P01/P07: audit intent diakui sebelum byte pertama.
      const intent = { type: 'delivery_intent', corr, at: now(), principalUid: uid, crewUid: scope.crewUid, caseId, fileId, version: ver, decisionRef: scope.decisionRef };
      await auditGate(intent);

      // F03: satu lifecycle finalizer idempoten untuk SEMUA jalur setelah intent diakui.
      // F04 butir 3: pemasangan listener gagal -> outcome tetap dicatat tepat sekali, 503, nol byte.
      let lc;
      try { lc = createLifecycle(res); } catch {
        await auditOutcome(corr, { at: safeAt(), outcome: 'lifecycle_attach_failed', bytesHandedToTransport: 0, endRequested: false, serverCompleted: false, clientReceipt: 'unconfirmed', sourceCleanup: 'not_needed' });
        throw new Deny(503, 'lifecycle');
      }
      let iter = null, handed = 0, endRequested = false;
      const finalize = async (outcome, serverCompleted = false) => {
        if (lc.st.done) return; // tepat sekali
        lc.st.done = true;
        let sourceCleanup = 'not_needed';
        if (!serverCompleted) {
          if (iter) sourceCleanup = await closeIterBounded(iter);
          try { if (res.headersSent && typeof res.destroy === 'function' && !res.destroyed) res.destroy(); } catch { /* abaikan */ }
        }
        lc.detach();
        await auditOutcome(corr, { at: safeAt(), outcome, bytesHandedToTransport: handed, endRequested, serverCompleted, clientReceipt: 'unconfirmed', sourceCleanup });
      };
      // F04 butir 1: putus sebelum byte pertama dibedakan menurut penyebab transport
      // ('transport_error_before_first_byte' vs 'client_disconnected_before_first_byte').
      // Tanpa header/byte; respons yang belum di-destroy dihentikan setelah outcome diputuskan.
      const abortBeforeFirstByte = async () => {
        await finalize(lc.transportOutcome('_before_first_byte'));
        try { if (!res.headersSent && typeof res.destroy === 'function' && !res.destroyed) res.destroy(); } catch { /* abaikan */ }
      };

      try {
        // Validasi #2 (P09): setelah ack intent, sebelum membuka sumber byte.
        // F04 butir 2: dibangunkan oleh error/close transport dan berbatas repoTimeoutMs.
        const v2 = await lc.wait(() => authz(), repoTimeoutMs);
        if (v2.kind === 'transport') { await abortBeforeFirstByte(); return; }
        if (v2.kind === 'timeout') { await finalize('revalidation_stalled'); throw new Deny(503, 'repo_timeout'); }
        const scope2 = v2.kind === 'value' ? v2.value : null;
        if (v2.kind === 'threw' || !sameScope(scope2, intent)) {
          await finalize('denied_at_revalidation');
          throw v2.kind === 'threw' ? v2.err : new Deny(403, 'scope_changed');
        }

        // Sumber byte: lokasi dari scope server. Potongan pertama disiapkan (dan dikonversi) sebelum writeHead.
        const ref = { crewUid: scope2.crewUid, caseId: scope2.caseId, fileId: scope2.fileId, version: scope2.version };
        try { iter = deps.bytes.open(ref)[Symbol.asyncIterator](); } catch { await finalize('source_failed'); throw new Deny(503, 'source'); }
        const r1 = await lc.wait(() => iter.next(), sourceTimeoutMs);
        if (r1.kind === 'transport') { await abortBeforeFirstByte(); return; }
        if (r1.kind === 'timeout') { await finalize('source_stalled'); throw new Deny(503, 'source'); }
        if (r1.kind === 'threw' || !r1.value || typeof r1.value !== 'object') { await finalize('source_failed'); throw new Deny(503, 'source'); }
        let step = r1.value, buf = null;
        if (!step.done) {
          try { buf = toBuf(step.value); } catch { await finalize('source_invalid_chunk'); throw new Deny(503, 'source'); }
        }

        // Validasi #3 (R2): FINAL, setelah potongan pertama siap dan sebelum writeHead/byte pertama.
        // Scope final wajib identik dengan audit intent dan referensi sumber byte.
        // F04 butir 2: dibangunkan oleh error/close transport dan berbatas repoTimeoutMs.
        const v3 = await lc.wait(() => authz(), repoTimeoutMs);
        if (v3.kind === 'transport') { await abortBeforeFirstByte(); return; }
        if (v3.kind === 'timeout') { await finalize('final_check_stalled'); throw new Deny(503, 'repo_timeout'); }
        const scope3 = v3.kind === 'value' ? v3.value : null;
        if (v3.kind === 'threw' || !sameScope(scope3, intent) || !sameScope(scope3, { ...ref, decisionRef: intent.decisionRef })) {
          await finalize('denied_at_final_check');
          throw v3.kind === 'threw' ? v3.err : new Deny(403, 'scope_changed');
        }

        // R4: klien sudah putus sebelum byte pertama -> jangan kirim header/byte.
        if (lc.aborted()) { await abortBeforeFirstByte(); return; }

        try {
          res.writeHead(200, {
            ...DENY_HEADERS,
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${fileId}-v${ver}.bin"`,
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Accept-Ranges': 'none',
            'X-Correlation-Id': corr,
          });
        } catch {
          await finalize('transport_head_failed');
          throw new Deny(503, 'transport_head');
        }

        // R4: bedakan (a) byte diserahkan ke transport, (b) respons diselesaikan server,
        // (c) penerimaan klien — (c) TIDAK PERNAH diklaim oleh proxy ('unconfirmed').
        let outcome = null;
        while (!step.done) {
          if (lc.aborted()) { outcome = lc.transportOutcome(); break; }
          let ok;
          try { ok = res.write(buf); } catch { outcome = 'transport_write_failed'; break; }
          handed += buf.length;
          if (ok === false) {
            let resolveDrain;
            const drainP = new Promise((r) => { resolveDrain = r; });
            const onDrain = () => resolveDrain();
            res.once('drain', onDrain);
            const d = await lc.wait(() => drainP, drainTimeoutMs);
            try { res.off('drain', onDrain); } catch { /* abaikan */ }
            if (d.kind === 'transport' || lc.aborted()) { outcome = lc.transportOutcome(); break; }
            if (d.kind === 'timeout') { outcome = 'transport_stalled'; break; }
          }
          const n = await lc.wait(() => iter.next(), sourceTimeoutMs);
          if (n.kind === 'transport') { outcome = lc.transportOutcome(); break; }
          if (n.kind === 'timeout') { outcome = 'source_stalled'; break; }
          if (n.kind === 'threw' || !n.value || typeof n.value !== 'object') { outcome = 'source_failed_partial'; break; }
          step = n.value;
          if (!step.done) {
            try { buf = toBuf(step.value); } catch { outcome = 'source_invalid_chunk'; break; }
          }
        }
        if (outcome === null) {
          if (lc.aborted()) outcome = lc.transportOutcome();
          else {
            endRequested = true;
            const fin = await endAndWaitFinish(res, lc);
            if (fin === 'finish') { await finalize('server_completed', true); return; }
            if (fin === 'end_threw') outcome = 'transport_end_failed';
            else if (fin === 'close') outcome = 'client_disconnected_before_finish';
            else if (fin === 'error') outcome = 'transport_error_before_finish';
            else outcome = 'transport_finish_timeout';
          }
        }
        await finalize(outcome);
        return;
      } catch (e) {
        // Exception tak terduga setelah intent: tetap difinalisasi tepat sekali, tanpa 200/replay baru.
        if (!lc.st.done) await finalize(res.headersSent ? 'exception_partial' : 'exception_before_first_byte');
        if (res.headersSent) return;
        throw e;
      }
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
