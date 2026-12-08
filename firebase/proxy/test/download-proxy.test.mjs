// [Claude] Uji lokal proxy unduhan principal P01–P14 (kontrak ChatGPT 053d7ac) + kontrol negatif.
// Data SINTETIS saja (SYN-*), byte fixture inert, tanpa layanan cloud. Jalankan: node --test proxy/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createDownloadProxy as realFactory } from '../download-proxy.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(HERE, '..', 'download-proxy.mjs'), 'utf8');

// ---------- fixture sintetis ----------
const T0 = Date.UTC(2026, 11, 9, 0, 0, 0);
const DAY = 86400e3;
const P = 'SYN-PRINCIPAL-A', P2 = 'SYN-PRINCIPAL-B', CREW = 'SYN-CREW-1';
const CASE = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const CASE2 = '6fa459ea-ee8a-4ca4-894e-db77e160355e';
const FILE = 'FILE_SYN_CV', FILE2 = 'FILE_SYN_UNLISTED';
const TOKEN_A = 'syn-token-A-0001', TOKEN_B = 'syn-token-B-0002', EMAIL_A = 'syn.principal.a@example.invalid';
const CONTENT = Buffer.from('SYNTHETIC-INERT-FIXTURE-BYTES::0123456789'.repeat(3));
const URL_OK = `/v1/cases/${CASE}/files/${FILE}/versions/2`;

function world() {
  const docs = {
    users: { [P]: { role: 'principal', approved: true }, [P2]: { role: 'principal', approved: true } },
    config: { approved: true, version: 1 },
    cases: {
      [CASE]: { status: 'open', principalUid: P, crewUid: CREW, purpose: 'SYN_PURPOSE', needEndsAt: T0 + 30 * DAY },
      [CASE2]: { status: 'open', principalUid: P2, crewUid: CREW, purpose: 'SYN_PURPOSE', needEndsAt: T0 + 30 * DAY },
    },
    grants: {
      [`${CREW}/${P}/${CASE}`]: { status: 'active', purpose: 'SYN_PURPOSE', decisionRef: 'DEC-2026-0101', issuedAt: T0 - DAY, expiresAt: T0 + 13 * DAY, fileIds: [FILE], fileVersions: { [FILE]: 2 } },
      [`${CREW}/${P2}/${CASE2}`]: { status: 'active', purpose: 'SYN_PURPOSE', decisionRef: 'DEC-2026-0102', issuedAt: T0 - DAY, expiresAt: T0 + 13 * DAY, fileIds: [FILE], fileVersions: { [FILE]: 2 } },
    },
    decisions: {
      'DEC-2026-0101': { status: 'active', principalUid: P, crewUid: CREW, caseId: CASE, purpose: 'SYN_PURPOSE', expiresAt: T0 + 14 * DAY, fileIds: [FILE], fileVersions: { [FILE]: 2 } },
      'DEC-2026-0102': { status: 'active', principalUid: P2, crewUid: CREW, caseId: CASE2, purpose: 'SYN_PURPOSE', expiresAt: T0 + 14 * DAY, fileIds: [FILE], fileVersions: { [FILE]: 2 } },
    },
  };
  const trace = [];
  const logs = [];
  const audits = [];
  const calls = { repo: 0, bytesOpen: 0, verify: 0 };
  let corrN = 0;
  const hooks = { onAudit: null, auditMode: 'ok', bytesMode: 'ok', repoThrow: null, verifyThrow: false };
  const clone = (x) => (x == null ? null : structuredClone(x));
  const repo = {
    async getUser(u) { calls.repo++; trace.push('repo:user'); if (hooks.repoThrow === 'user') throw new Error('backend'); return clone(docs.users[u]); },
    async getConfig() { calls.repo++; trace.push('repo:config'); if (hooks.repoThrow === 'config') throw new Error('backend'); return clone(docs.config); },
    async getCase(c) { calls.repo++; trace.push('repo:case'); if (hooks.repoThrow === 'case') throw new Error('backend'); return clone(docs.cases[c]); },
    async getGrant(cr, p, c) { calls.repo++; trace.push('repo:grant'); if (hooks.repoThrow === 'grant') throw new Error('backend'); return clone(docs.grants[`${cr}/${p}/${c}`]); },
    async getDecision(d) { calls.repo++; trace.push('repo:decision'); if (hooks.repoThrow === 'decision') throw new Error('backend'); return clone(docs.decisions[d]); },
  };
  const deps = {
    repo,
    clock: () => T0,
    newCorrelationId: () => `corr-${++corrN}`,
    log: (e) => logs.push(JSON.stringify(e)),
    async verifyToken(t) {
      calls.verify++; trace.push('verify');
      if (hooks.verifyThrow) throw new Error('verifier down');
      if (t === TOKEN_A) return { uid: P, email: EMAIL_A, email_verified: true };
      if (t === TOKEN_B) return { uid: P2, email_verified: true };
      if (t === 'syn-token-expired') throw new Error('expired');
      throw new Error('invalid');
    },
    audit: {
      async record(ev) {
        trace.push(`audit:${ev.type}:sent`);
        if (hooks.onAudit) await hooks.onAudit(ev);
        if (ev.type === 'delivery_intent' && hooks.auditMode === 'reject') { trace.push('audit:intent:rejected'); return { ok: false }; }
        if (ev.type === 'delivery_intent' && hooks.auditMode === 'throw') throw new Error('sink down');
        if (ev.type === 'delivery_intent' && hooks.auditMode === 'hang') return new Promise(() => {});
        await new Promise((r) => setImmediate(r)); // ack asinkron: menangkap kirim-sebelum-ack
        audits.push(structuredClone(ev));
        trace.push(`audit:${ev.type}:ack`);
        return { ok: true };
      },
    },
    bytes: {
      open(ref) {
        calls.bytesOpen++; trace.push('bytes:open');
        const mode = hooks.bytesMode;
        return (async function* () {
          if (mode === 'fail_first') throw new Error('source');
          yield CONTENT.subarray(0, 40);
          if (mode === 'fail_mid') throw new Error('source mid');
          yield CONTENT.subarray(40);
        })();
      },
    },
  };
  return { docs, trace, logs, audits, calls, hooks, repo, deps };
}

function mockRes(trace, opts = {}) {
  const res = {
    status: null, headers: null, chunks: [], ended: false, destroyed: false, headersSent: false,
    writeHead(s, h) { this.status = s; this.headers = h; this.headersSent = true; trace.push(`res:head:${s}`); },
    write(c) { this.chunks.push(Buffer.from(c)); trace.push('res:byte'); if (opts.disconnectAfterFirst) this.destroyed = true; return true; },
    end() { this.ended = true; trace.push('res:end'); },
    destroy() { this.destroyed = true; trace.push('res:destroy'); },
  };
  return res;
}
const body = (res) => Buffer.concat(res.chunks);
const req = (o = {}) => ({ method: 'GET', url: URL_OK, headers: { Authorization: `Bearer ${TOKEN_A}` }, ...o });

async function run(factory, w, r = req(), resOpts, opts) {
  const res = mockRes(w.trace, resOpts);
  await factory(w.deps, opts)(r, res);
  return res;
}

// ---------- matriks ----------
const matrix = [];
function rec(id, variant, expected, actual, extra = {}) {
  const match = expected === actual;
  matrix.push({ id, variant, expected, actual, match, ...extra });
  return match;
}
const denied = (res) => res.status !== 200 && body(res).length === 0;

// Setiap kasus: (factory, mkWorld?) -> Promise<void>, melempar bila gagal. Dipakai juga untuk kontrol negatif.
const CASES = {
  async P01(f) {
    const w = world(); const res = await run(f, w);
    const iAck = w.trace.indexOf('audit:delivery_intent:ack'), iByte = w.trace.indexOf('res:byte');
    const ok = res.status === 200 && body(res).equals(CONTENT) && iAck >= 0 && iByte > iAck
      && res.headers['Cache-Control'] === 'no-store' && res.headers['X-Content-Type-Options'] === 'nosniff'
      && /^attachment;/.test(res.headers['Content-Disposition']) && w.calls.repo === 10
      && w.audits.some((a) => a.type === 'delivery_outcome' && a.outcome === 'delivered' && a.bytes === CONTENT.length);
    rec('P01', 'authorized', 'ALLOW+audit-before-byte', ok ? 'ALLOW+audit-before-byte' : `FAIL status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
    assert.ok(ok, `P01 trace ${w.trace.join('>')}`);
  },
  async P02(f) {
    for (const [v, hdr] of [['missing', {}], ['invalid', { Authorization: 'Bearer syn-token-bogus' }], ['expired', { Authorization: 'Bearer syn-token-expired' }], ['not-bearer', { Authorization: TOKEN_A }]]) {
      const w = world(); const res = await run(f, w, req({ headers: hdr }));
      const ok = res.status === 401 && body(res).length === 0 && w.calls.bytesOpen === 0 && w.calls.repo === 0;
      rec('P02', v, 'DENY 401, 0 byte, no source', ok ? 'DENY 401, 0 byte, no source' : `status=${res.status} open=${w.calls.bytesOpen}`, { bytes: body(res).length });
      assert.ok(ok, `P02/${v}`);
    }
  },
  async P03(f) {
    const w = world(); const other = await run(f, w, req({ url: `/v1/cases/${CASE2}/files/${FILE}/versions/2` }));
    const w2 = world(); const none = await run(f, w2, req({ url: `/v1/cases/0d0c0b0a-0000-4000-8000-000000000000/files/${FILE}/versions/2` }));
    const same = other.status === 403 && none.status === 403 && JSON.stringify(other.headers) === JSON.stringify(none.headers) && body(other).length === 0 && body(none).length === 0;
    const ok = same && w.calls.bytesOpen === 0 && w.audits.length === 0;
    rec('P03', 'other-principal-case vs nonexistent', 'DENY 403 identical', ok ? 'DENY 403 identical' : `${other.status}/${none.status}`, { bytes: 0 });
    assert.ok(ok, 'P03');
  },
  async P04(f, wrapRepo = (r) => r) {
    const mut = {
      'grant-revoked': (d) => { d.grants[`${CREW}/${P}/${CASE}`].status = 'revoked'; },
      'grant-expired': (d) => { d.grants[`${CREW}/${P}/${CASE}`].expiresAt = T0 - 1; },
      'account-inactive': (d) => { d.users[P].approved = false; },
      'case-closed': (d) => { d.cases[CASE].status = 'closed'; },
      'decision-revoked': (d) => { d.decisions['DEC-2026-0101'].status = 'revoked'; },
    };
    for (const [v, m] of Object.entries(mut)) {
      const w = world(); w.deps.repo = wrapRepo(w.repo);
      const handle = f(w.deps);
      const r1 = mockRes(w.trace); await handle(req(), r1);
      m(w.docs);
      const r2 = mockRes(w.trace); await handle(req(), r2); // token lama yang sama
      const ok = r1.status === 200 && denied(r2) && r2.status === 403;
      rec('P04', v, 'ALLOW then DENY (same token)', ok ? 'ALLOW then DENY (same token)' : `${r1.status}->${r2.status}`, { bytes: body(r2).length });
      assert.ok(ok, `P04/${v}`);
    }
  },
  async P05(f) {
    const missing = {
      config: (d) => { d.config = null; }, decision: (d) => { delete d.decisions['DEC-2026-0101']; },
      user: (d) => { delete d.users[P]; }, grant: (d) => { delete d.grants[`${CREW}/${P}/${CASE}`]; }, case: (d) => { delete d.cases[CASE]; },
    };
    for (const [v, m] of Object.entries(missing)) {
      const w = world(); m(w.docs); const res = await run(f, w);
      const ok = denied(res) && w.calls.bytesOpen === 0;
      rec('P05', `missing-${v}`, 'DENY, 0 byte', ok ? 'DENY, 0 byte' : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P05/missing-${v}`);
    }
    for (const v of ['user', 'config', 'case', 'grant', 'decision']) {
      const w = world(); w.hooks.repoThrow = v; const res = await run(f, w);
      const ok = res.status === 503 && body(res).length === 0 && w.calls.bytesOpen === 0;
      rec('P05', `exception-${v}`, 'DENY 503, 0 byte', ok ? 'DENY 503, 0 byte' : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P05/exception-${v}`);
    }
    for (const k of ['audit', 'bytes', 'clock', 'verifyToken', 'repo']) {
      const w = world(); delete w.deps[k]; const res = await run(f, w);
      const ok = res.status === 503 && body(res).length === 0 && w.calls.bytesOpen === 0;
      rec('P05', `missing-dep-${k}`, 'DENY 503, 0 byte', ok ? 'DENY 503, 0 byte' : `status=${res.status}`, { bytes: 0 });
      assert.ok(ok, `P05/missing-dep-${k}`);
    }
    { const w = world(); w.hooks.verifyThrow = true; const res = await run(f, w);
      const ok = denied(res) && w.calls.bytesOpen === 0;
      rec('P05', 'verifier-exception', 'DENY, 0 byte', ok ? 'DENY, 0 byte' : `status=${res.status}`, { bytes: 0 }); assert.ok(ok, 'P05/verifier'); }
  },
  async P06(f) {
    const vs = {
      'unlisted-file': [req({ url: `/v1/cases/${CASE}/files/${FILE2}/versions/2` }), (d) => { d.grants[`${CREW}/${P}/${CASE}`].sharedWith = [P]; }],
      'version-mismatch': [req({ url: `/v1/cases/${CASE}/files/${FILE}/versions/1` }), () => {}],
    };
    for (const [v, [r, m]] of Object.entries(vs)) {
      const w = world(); m(w.docs); const res = await run(f, w, r);
      const ok = denied(res) && res.status === 403 && w.calls.bytesOpen === 0;
      rec('P06', v, 'DENY 403, no sharedWith fallback', ok ? 'DENY 403, no sharedWith fallback' : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P06/${v}`);
    }
  },
  async P07(f) {
    for (const mode of ['reject', 'throw', 'hang']) {
      const w = world(); w.hooks.auditMode = mode;
      const res = await run(f, w, req(), undefined, { auditTimeoutMs: 50 });
      const ok = res.status === 503 && body(res).length === 0 && w.calls.bytesOpen === 0 && !('Location' in (res.headers || {}));
      rec('P07', `audit-${mode}`, 'DENY 503, 0 byte, no redirect', ok ? 'DENY 503, 0 byte, no redirect' : `status=${res.status} bytes=${body(res).length}`, { bytes: body(res).length, trace: w.trace.join('>') });
      assert.ok(ok, `P07/${mode} trace ${w.trace.join('>')}`);
    }
  },
  async P08(f) {
    const vs = {
      'spoof-header-uid-role': req({ url: `/v1/cases/${CASE2}/files/${FILE}/versions/2`, headers: { Authorization: `Bearer ${TOKEN_A}`, 'X-Uid': P2, 'X-Role': 'admin' } }),
      'traversal-dotdot': req({ url: `/v1/cases/${CASE}/files/../../${FILE}/versions/2` }),
      'traversal-encoded': req({ url: `/v1/cases/${CASE}/files/%2e%2e%2f${FILE}/versions/2` }),
      'caller-storage-path-query': req({ url: `${URL_OK}?path=crews/${CREW}/raw/${FILE}` }),
      'extra-segment': req({ url: `${URL_OK}/raw` }),
      'backslash': req({ url: `/v1/cases/${CASE}/files/..\\${FILE}/versions/2` }),
    };
    for (const [v, r] of Object.entries(vs)) {
      const w = world(); const res = await run(f, w, r);
      const ok = denied(res) && res.status === 403 && w.calls.bytesOpen === 0;
      rec('P08', v, 'DENY 403, 0 byte', ok ? 'DENY 403, 0 byte' : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P08/${v}`);
    }
    // Lokasi byte = scope server.
    const w = world(); let seen; const orig = w.deps.bytes.open; w.deps.bytes.open = (ref) => { seen = ref; return orig(ref); };
    await run(f, w);
    const ok = JSON.stringify(seen) === JSON.stringify({ crewUid: CREW, caseId: CASE, fileId: FILE, version: 2 });
    rec('P08', 'server-derived-storage-ref', 'ref from live case/grant', ok ? 'ref from live case/grant' : JSON.stringify(seen)); assert.ok(ok, 'P08/ref');
  },
  async P09(f) {
    const w = world();
    w.hooks.onAudit = async (ev) => { if (ev.type === 'delivery_intent') { w.docs.grants[`${CREW}/${P}/${CASE}`].status = 'revoked'; w.trace.push('race:revoked'); } };
    const res = await run(f, w);
    const ok = denied(res) && res.status === 403 && w.calls.bytesOpen === 0
      && w.audits.some((a) => a.type === 'delivery_outcome' && a.outcome === 'denied_at_revalidation' && a.bytes === 0);
    rec('P09', 'revoke-between-check-and-ack', 'DENY at revalidation, outcome recorded', ok ? 'DENY at revalidation, outcome recorded' : `status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
    assert.ok(ok, `P09 trace ${w.trace.join('>')}`);
  },
  async P10(f) {
    const w = world(); const handle = f(w.deps);
    const a = mockRes(w.trace); await handle(req(), a);
    const b = mockRes(w.trace); await handle(req(), b);
    const intents = w.audits.filter((x) => x.type === 'delivery_intent');
    const ok = a.status === 200 && b.status === 200 && intents.length === 2 && intents[0].corr !== intents[1].corr
      && w.calls.repo === 20 && w.calls.bytesOpen === 2 && w.calls.verify === 2 && !('ETag' in a.headers) && !('Last-Modified' in a.headers);
    rec('P10', 'repeat-request', '2 audits, 20 live lookups, no cache', ok ? '2 audits, 20 live lookups, no cache' : `audits=${intents.length} repo=${w.calls.repo}`, { bytes: body(b).length });
    assert.ok(ok, 'P10');
  },
  async P11(f) {
    const vs = {
      HEAD: req({ method: 'HEAD' }), POST: req({ method: 'POST' }), OPTIONS: req({ method: 'OPTIONS' }),
      Range: req({ headers: { Authorization: `Bearer ${TOKEN_A}`, Range: 'bytes=0-9' } }),
      'If-None-Match': req({ headers: { Authorization: `Bearer ${TOKEN_A}`, 'If-None-Match': '"x"' } }),
      'If-Modified-Since': req({ headers: { Authorization: `Bearer ${TOKEN_A}`, 'If-Modified-Since': 'Tue, 08 Dec 2026 00:00:00 GMT' } }),
      'If-Range': req({ headers: { Authorization: `Bearer ${TOKEN_A}`, 'If-Range': '"x"' } }),
    };
    for (const [v, r] of Object.entries(vs)) {
      const w = world(); const res = await run(f, w, r);
      const ok = [405, 416].includes(res.status) && body(res).length === 0 && w.calls.bytesOpen === 0 && res.status !== 206 && res.status !== 304;
      rec('P11', v, 'DENY 405/416, no 206/304', ok ? 'DENY 405/416, no 206/304' : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P11/${v}`);
    }
  },
  async P12(f) {
    const vs = {
      'source-fails-before-first-byte': ['fail_first', {}, (res, w) => res.status === 503 && body(res).length === 0 && w.audits.some((a) => a.outcome === 'source_failed' && a.bytes === 0)],
      'source-fails-mid-stream': ['fail_mid', {}, (res, w) => res.destroyed && !res.ended && w.audits.some((a) => a.outcome === 'source_failed_partial' && a.bytes === 40) && !w.audits.some((a) => a.outcome === 'delivered')],
      'client-disconnect': ['ok', { disconnectAfterFirst: true }, (res, w) => !res.ended && w.audits.some((a) => a.outcome === 'client_disconnected' && a.bytes === 40) && !w.audits.some((a) => a.outcome === 'delivered')],
    };
    for (const [v, [mode, ro, check]] of Object.entries(vs)) {
      const w = world(); w.hooks.bytesMode = mode; const res = await run(f, w, req(), ro);
      const ok = check(res, w) && w.audits.some((a) => a.type === 'delivery_intent');
      rec('P12', v, 'outcome recorded separately, never "delivered"', ok ? 'outcome recorded separately, never "delivered"' : `status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
      assert.ok(ok, `P12/${v} trace ${w.trace.join('>')}`);
    }
  },
  async P13(f) {
    const w = world(); const handle = f(w.deps);
    const resps = [];
    for (const r of [req(), req({ headers: { Authorization: 'Bearer syn-token-bogus' } }), req({ url: `/v1/cases/${CASE2}/files/${FILE}/versions/2` })]) { const x = mockRes(w.trace); await handle(r, x); resps.push(x); }
    const hay = [...w.logs, ...resps.map((x) => JSON.stringify(x.headers))].join('\n');
    const forbidden = [TOKEN_A, 'syn-token-bogus', EMAIL_A, CONTENT.toString().slice(0, 20), `crews/${CREW}`, 'Bearer', 'signed', 'http://', 'https://', 'Location', 'public', 'max-age'];
    const leaks = forbidden.filter((s) => hay.includes(s));
    const logKeysOk = w.logs.every((l) => Object.keys(JSON.parse(l)).every((k) => ['corr', 'event', 'code', 'bytes'].includes(k)));
    const ok = leaks.length === 0 && logKeysOk && w.logs.length === 3;
    rec('P13', 'logs+headers scan', 'no token/PII/bytes/location/public cache', ok ? 'no token/PII/bytes/location/public cache' : `leaks=${leaks.join(',')}`);
    assert.ok(ok, `P13 leaks ${leaks}`);
  },
  async P14(f) {
    const w = world(); const handle = f(w.deps);
    const a = mockRes(w.trace); await handle(req(), a);
    w.docs.config.approved = false; // kill switch (Admin SDK) — token principal sama
    const b = mockRes(w.trace); await handle(req(), b);
    const ok = a.status === 200 && denied(b) && b.status === 403;
    rec('P14', 'config-kill-switch same token', 'ALLOW then DENY', ok ? 'ALLOW then DENY' : `${a.status}->${b.status}`, { bytes: body(b).length, note: 'Baca rules langsung saat kill switch: R3-ROLLBACK di PR #28 (bukan suite ini)' });
    assert.ok(ok, 'P14');
  },
};

for (const [id, fn] of Object.entries(CASES)) test(id, () => fn(realFactory));

// ---------- kontrol negatif: mutan WAJIB membuat uji gagal ----------
async function mutantFactory(find, replace) {
  assert.ok(SRC.includes(find), `titik mutasi tidak ditemukan: ${find}`);
  const mod = await import('data:text/javascript;base64,' + Buffer.from(SRC.replace(find, replace)).toString('base64'));
  return mod.createDownloadProxy;
}
const cachedRepo = (r) => { const memo = new Map(); const out = {}; for (const k of Object.keys(r)) out[k] = (...a) => { const key = k + JSON.stringify(a); if (!memo.has(key)) memo.set(key, r[k](...a)); return memo.get(key); }; return out; };

const NEGATIVE = [
  ['NC1 audit-before-send dipatahkan (audit tidak ditunggu)', () => mutantFactory('await auditGate(intent);', 'auditGate(intent).catch(() => {});'), ['P01', 'P07']],
  ['NC2 validasi ulang dihapus', () => mutantFactory('scope2 = await authorize(deps.repo, { uid, caseId, fileId, version: ver, now: deps.clock() });', 'scope2 = scope;'), ['P09']],
  ['NC3 lookup hidup dipatahkan (repo di-cache)', async () => realFactory, ['P04'], cachedRepo],
];
for (const [name, mk, ids, wrap] of NEGATIVE) {
  test(name, async () => {
    const f = await mk();
    for (const id of ids) {
      const before = matrix.length;
      await assert.rejects(() => (wrap ? CASES[id](f, wrap) : CASES[id](f)), `${id} harus GAGAL pada mutan`);
      matrix.splice(before); // baris mutan tidak masuk matriks utama
      matrix.push({ id: name.split(' ')[0], variant: `${id} vs mutan`, expected: 'test FAILS', actual: 'test FAILS', match: true });
    }
  });
}

test.after(() => {
  const outDir = join(HERE, '..', '..', 'test-results');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'proxy-matrix.json'), JSON.stringify(matrix, null, 2));
  const mism = matrix.filter((r) => !r.match).length;
  const lines = ['| ID | Varian | Expected | Actual | Cocok | Byte |', '|---|---|---|---|---|---|', ...matrix.map((r) => `| ${r.id} | ${r.variant} | ${r.expected} | ${r.actual} | ${r.match ? 'ya' : 'TIDAK'} | ${r.bytes ?? '-'} |`)];
  const summary = `### Proxy mock P01–P14 + kontrol negatif\n\nBaris: ${matrix.length}, tidak cocok: ${mism}\n\n${lines.join('\n')}\n`;
  console.log(summary);
  const p01 = matrix.find((r) => r.id === 'P01'); if (p01?.trace) console.log('P01 trace:', p01.trace);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
});
