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
 */
export async function authorize(repo, { uid, caseId, fileId, version, now }) {
  const deny = (code) => { throw new Deny(403, code); };
  const user = await repo.getUser(uid);
  if (!user || user.role !== 'principal' || user.approved !== true) deny('user');
  const config = await repo.getConfig();
  if (!config || config.approved !== true || config.version !== 1) deny('config');
  const kase = await repo.getCase(caseId);
  if (!kase || kase.status !== 'open' || kase.principalUid !== uid || !(now < ms(kase.needEndsAt))) deny('case');
  const grant = await repo.getGrant(kase.crewUid, uid, caseId);
  if (!grant || grant.status !== 'active' || grant.purpose !== kase.purpose) deny('grant');
  if (!(ms(grant.issuedAt) < ms(grant.expiresAt) && now < ms(grant.expiresAt))) deny('grant_time');
  if (ms(grant.expiresAt) > ms(kase.needEndsAt)) deny('grant_need');
  if (typeof grant.decisionRef !== 'string' || !DECISION_RE.test(grant.decisionRef)) deny('decision_ref');
  if (!Array.isArray(grant.fileIds) || !grant.fileIds.includes(fileId)) deny('file');
  if (!grant.fileVersions || grant.fileVersions[fileId] !== version) deny('version');
  const dec = await repo.getDecision(grant.decisionRef);
  if (!dec || dec.status !== 'active') deny('decision');
  if (dec.principalUid !== uid || dec.crewUid !== kase.crewUid || dec.caseId !== caseId || dec.purpose !== kase.purpose) deny('decision_match');
  if (!(now < ms(dec.expiresAt)) || ms(grant.expiresAt) > ms(dec.expiresAt)) deny('decision_time');
  if (!Array.isArray(dec.fileIds) || !dec.fileIds.includes(fileId) || !dec.fileVersions || dec.fileVersions[fileId] !== version) deny('decision_scope');
  // Lokasi byte diturunkan server, bukan dari permintaan.
  return { crewUid: kase.crewUid, caseId, fileId, version, decisionRef: grant.decisionRef };
}

export function createDownloadProxy(deps, opts = {}) {
  const auditTimeoutMs = opts.auditTimeoutMs ?? 2000;

  function emptyResponse(res, status, extra = {}) {
    res.writeHead(status, { ...DENY_HEADERS, 'Content-Length': '0', ...extra });
    res.end();
  }

  function safeLog(entry) {
    try { deps.log({ corr: entry.corr, event: entry.event, code: entry.code, bytes: entry.bytes }); } catch { /* log tidak boleh membuka jalur */ }
  }

  async function auditGate(intent) {
    const ack = await withTimeout(deps.audit.record(intent), auditTimeoutMs);
    if (!ack || ack.ok !== true) throw new Deny(503, 'audit_rejected');
    return ack;
  }

  async function auditOutcome(record) {
    // Hasil pengiriman dicatat terpisah dari intent; kegagalan di sini tidak mengubah fakta
    // bahwa intent sudah tercatat, tetapi tidak pernah dianggap "terkirim".
    try { await withTimeout(deps.audit.record(record), auditTimeoutMs); return true; } catch { return false; }
  }

  return async function handle(req, res) {
    let corr = 'corr-unavailable';
    try {
      // P05: dependensi hilang = gagal tertutup.
      for (const k of REQUIRED_DEPS) if (!deps || deps[k] == null) throw new Deny(503, 'missing_dependency');
      for (const k of REQUIRED_REPO) if (typeof deps.repo[k] !== 'function') throw new Deny(503, 'missing_dependency');
      corr = String(deps.newCorrelationId());

      // P11: hanya GET; Range/kondisional ditolak eksplisit (tidak ada 206/304 tanpa audit).
      if (req.method !== 'GET') { safeLog({ corr, event: 'deny', code: 'method' }); return emptyResponse(res, 405, { Allow: 'GET' }); }
      const h = Object.fromEntries(Object.entries(req.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      if (FORBIDDEN_REQUEST_HEADERS.some((k) => k in h)) { safeLog({ corr, event: 'deny', code: 'conditional_or_range' }); return emptyResponse(res, 416); }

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

      // P03–P06: otorisasi hidup (5 dokumen).
      const scope = await authorize(deps.repo, { uid, caseId, fileId, version: ver, now: deps.clock() });

      // P01/P07: audit intent diakui sebelum byte pertama.
      const intent = { type: 'delivery_intent', corr, at: deps.clock(), principalUid: uid, crewUid: scope.crewUid, caseId, fileId, version: ver, decisionRef: scope.decisionRef };
      await auditGate(intent);

      // P09: batas pencabutan — validasi ulang setelah ack, sebelum byte pertama.
      let scope2;
      try {
        scope2 = await authorize(deps.repo, { uid, caseId, fileId, version: ver, now: deps.clock() });
      } catch (e) {
        await auditOutcome({ type: 'delivery_outcome', corr, at: deps.clock(), outcome: 'denied_at_revalidation', bytes: 0 });
        throw e;
      }

      // Sumber byte: lokasi dari scope server. Ambil potongan pertama sebelum writeHead agar
      // kegagalan awal tetap nol byte.
      let iter, first;
      try {
        iter = deps.bytes.open({ crewUid: scope2.crewUid, caseId, fileId, version: ver })[Symbol.asyncIterator]();
        first = await iter.next();
      } catch {
        await auditOutcome({ type: 'delivery_outcome', corr, at: deps.clock(), outcome: 'source_failed', bytes: 0 });
        throw new Deny(503, 'source');
      }

      res.writeHead(200, {
        ...DENY_HEADERS,
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${fileId}-v${ver}.bin"`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Correlation-Id': corr,
      });
      let sent = 0;
      let outcome = 'delivered';
      try {
        let step = first;
        while (!step.done) {
          if (res.destroyed) { outcome = 'client_disconnected'; break; }
          const chunk = Buffer.from(step.value);
          res.write(chunk);
          sent += chunk.length;
          step = await iter.next();
        }
      } catch {
        outcome = 'source_failed_partial';
      }
      if (outcome === 'delivered') res.end(); else if (typeof res.destroy === 'function') res.destroy();
      const recorded = await auditOutcome({ type: 'delivery_outcome', corr, at: deps.clock(), outcome, bytes: sent });
      safeLog({ corr, event: recorded ? outcome : 'outcome_unrecorded', code: outcome, bytes: sent });
      return;
    } catch (e) {
      const status = e instanceof Deny ? e.status : 503;
      const code = e instanceof Deny ? e.code : 'exception';
      safeLog({ corr, event: 'deny', code });
      // P03: respons tolak seragam; tidak membedakan case milik orang lain vs tidak ada.
      try { if (!res.headersSent) emptyResponse(res, status === 403 || status === 404 ? 403 : status); } catch { /* abaikan */ }
    }
  };
}
