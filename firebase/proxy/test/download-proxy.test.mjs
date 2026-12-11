// [Claude] Uji lokal proxy unduhan principal P01–P14 (kontrak ChatGPT 053d7ac) + kontrol negatif.
// Data SINTETIS saja (SYN-*), byte fixture inert, tanpa layanan cloud. Jalankan: node --test proxy/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createDownloadProxy as realFactory, LIFECYCLE_OWNED } from '../download-proxy.mjs';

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
      // Keputusan kedua yang sah untuk case yang sama (uji perubahan scope, R2).
      'DEC-2026-0103': { status: 'active', principalUid: P, crewUid: CREW, caseId: CASE, purpose: 'SYN_PURPOSE', expiresAt: T0 + 14 * DAY, fileIds: [FILE], fileVersions: { [FILE]: 2 } },
    },
  };
  const trace = [];
  const logs = [];
  const audits = [];
  const calls = { repo: 0, bytesOpen: 0, verify: 0, authRounds: 0 };
  const flags = { iterClosed: false };
  let corrN = 0;
  const hooks = { onAudit: null, auditMode: 'ok', outcomeMode: 'ok', bytesMode: 'ok', repoThrow: null, repoThrowOnRound: null, verifyThrow: false, onFirstChunk: null, source: null, clock: () => T0 };
  const clone = (x) => (x == null ? null : structuredClone(x));
  const maybeThrow = (k) => {
    if (hooks.repoThrow === k) throw new Error('backend');
    if (k === 'user' && hooks.repoThrowOnRound === calls.authRounds) throw new Error('backend');
  };
  const repo = {
    async getUser(u) { calls.repo++; calls.authRounds++; trace.push('repo:user'); maybeThrow('user'); return clone(docs.users[u]); },
    async getConfig() { calls.repo++; trace.push('repo:config'); maybeThrow('config'); return clone(docs.config); },
    async getCase(c) { calls.repo++; trace.push('repo:case'); maybeThrow('case'); return clone(docs.cases[c]); },
    async getGrant(cr, p, c) { calls.repo++; trace.push('repo:grant'); maybeThrow('grant'); return clone(docs.grants[`${cr}/${p}/${c}`]); },
    async getDecision(d) { calls.repo++; trace.push('repo:decision'); maybeThrow('decision'); return clone(docs.decisions[d]); },
  };
  const outcomeAck = {
    ok: async () => ({ ok: true }), false: async () => false, null: async () => null, undefined: async () => undefined,
    'ok-false': async () => ({ ok: false }), 'malformed-ok-string': async () => ({ ok: 'true' }), 'malformed-empty': async () => ({}),
    throw: async () => { throw new Error('sink down'); }, hang: () => new Promise(() => {}),
  };
  const deps = {
    repo,
    clock: () => hooks.clock(),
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
        if (ev.type === 'delivery_outcome' && hooks.outcomeMode !== 'ok') { trace.push(`audit:outcome:${hooks.outcomeMode}`); return outcomeAck[hooks.outcomeMode](); }
        audits.push(structuredClone(ev));
        trace.push(`audit:${ev.type}:ack`);
        return { ok: true };
      },
    },
    bytes: {
      open(ref) {
        calls.bytesOpen++; trace.push('bytes:open');
        // F03: sumber berskrip (iterator manual) untuk next() tertunda, potongan tidak valid, dan cleanup gagal/macet.
        if (hooks.source) {
          const sc = hooks.source; let i = 0;
          return { [Symbol.asyncIterator]() { return {
            next() {
              const it = sc.items[i++];
              if (it === undefined) { flags.iterClosed = true; return Promise.resolve({ done: true, value: undefined }); }
              if (it === 'PENDING') { trace.push('bytes:pending'); return new Promise(() => {}); }
              if (it === 'THROW') return Promise.reject(new Error('source'));
              return Promise.resolve({ done: false, value: it });
            },
            return() {
              trace.push('bytes:return');
              if (sc.ret === 'throw') return Promise.reject(new Error('cleanup failed'));
              if (sc.ret === 'hang') return new Promise(() => {});
              flags.iterClosed = true; trace.push('bytes:closed');
              return Promise.resolve({ done: true, value: undefined });
            },
          }; } };
        }
        const mode = hooks.bytesMode;
        return (async function* () {
          try {
            if (hooks.onFirstChunk) await hooks.onFirstChunk();
            if (mode === 'fail_first') throw new Error('source');
            yield CONTENT.subarray(0, 40);
            if (mode === 'fail_mid') throw new Error('source mid');
            yield CONTENT.subarray(40);
          } finally { flags.iterClosed = true; trace.push('bytes:closed'); }
        })();
      },
    },
  };
  return { docs, trace, logs, audits, calls, hooks, flags, repo, deps };
}

function mockRes(trace, opts = {}) {
  // Model EventEmitter: 'error' tanpa listener = unhandled (di Node akan melempar di luar promise).
  // Di mock dihitung pada res.unhandled agar regresi gagal pada ASSERTION, bukan menjatuhkan runner.
  const listeners = {};
  let writes = 0, pressured = false;
  const res = {
    status: null, headers: null, chunks: [], ended: false, destroyed: false, headersSent: false, unhandled: 0,
    on(ev, fn) { (listeners[ev] ||= []).push({ fn, once: false }); return this; },
    once(ev, fn) { (listeners[ev] ||= []).push({ fn, once: true }); return this; },
    off(ev, fn) { const i = (listeners[ev] || []).findIndex((x) => x.fn === fn); if (i >= 0) listeners[ev].splice(i, 1); return this; },
    emit(ev) {
      trace.push(`res:evt:${ev}`);
      const ls = [...(listeners[ev] || [])];
      listeners[ev] = (listeners[ev] || []).filter((x) => !x.once);
      if (ev === 'error' && ls.length === 0) { this.unhandled++; trace.push('res:UNHANDLED-error'); return false; }
      ls.forEach((x) => x.fn());
      return ls.length > 0;
    },
    listeners(ev) { return (listeners[ev] || []).map((x) => x.fn); },
    listenerCount(ev) { return (listeners[ev] || []).length; },
    writableFinished: false,
    writeHead(s, h) { if (opts.writeHeadThrows) throw new Error('writeHead failed'); this.status = s; this.headers = h; this.headersSent = true; trace.push(`res:head:${s}`); },
    write(c) {
      if (opts.writeThrows) throw new Error('EPIPE');
      writes++;
      this.chunks.push(Buffer.from(c)); trace.push('res:byte');
      if (opts.disconnect === 'afterFirst' && writes === 1) this.destroyed = true;
      if (opts.disconnect === 'afterLast' && writes === 2) this.destroyed = true;
      if (opts.afterFirstWrite && writes === 1) {
        const k = opts.afterFirstWrite;
        setImmediate(() => { if (k === 'close') this.destroyed = true; this.emit(k); });
      }
      if (opts.backpressure && !pressured) {
        pressured = true; trace.push('res:backpressure');
        if (opts.backpressure === 'drain') setImmediate(() => this.emit('drain'));
        if (opts.backpressure === 'close') setImmediate(() => { this.destroyed = true; this.emit('close'); });
        if (opts.backpressure === 'error') setImmediate(() => this.emit('error'));
        if (opts.backpressure === 'error-then-close') setImmediate(() => { this.emit('error'); this.destroyed = true; this.emit('close'); });
        return false;
      }
      return true;
    },
    end() {
      if (opts.endThrows) throw new Error('end failed');
      this.ended = true; trace.push('res:end');
      // F02: penyelesaian transport dimodelkan terpisah dari end().
      const fin = opts.finish ?? 'async';
      const finish = () => { this.writableFinished = true; this.emit('finish'); };
      const close = () => { this.destroyed = true; this.emit('close'); };
      if (fin === 'async') setImmediate(finish);
      else if (fin === 'sync-flag') this.writableFinished = true; // selesai sinkron tanpa event yang sempat didengar
      else if (fin === 'close') setImmediate(close);
      else if (fin === 'error') setImmediate(() => this.emit('error'));
      else if (fin === 'finish-then-close') setImmediate(() => { finish(); close(); });
      else if (fin === 'error-after-finish') setImmediate(() => { finish(); this.emit('error'); });
      // 'never': tidak ada event (uji timeout)
    },
    destroy() { this.destroyed = true; trace.push('res:destroy'); },
  };
  // Listener milik "platform" (mis. framework/server) — tidak boleh dilepas oleh proxy.
  if (opts.platform) { res.on('close', opts.platform.close); res.on('error', opts.platform.error); }
  return res;
}
// F03: kepemilikan listener setelah finalisasi. drain/finish/close milik proxy = 0; tepat satu sink
// 'error' milik proxy (residual terdokumentasi); listener platform tetap utuh.
function listenerState(res, platform) {
  const own = (ev) => res.listeners(ev).filter((fn) => fn[LIFECYCLE_OWNED] === true).length;
  const foreign = (ev) => res.listeners(ev).filter((fn) => fn[LIFECYCLE_OWNED] !== true && (!platform || !Object.values(platform).includes(fn))).length;
  const platformOk = !platform || (res.listeners('close').includes(platform.close) && res.listeners('error').includes(platform.error));
  const ok = ['drain', 'finish', 'close'].every((ev) => own(ev) === 0 && foreign(ev) === 0) && own('error') === 1 && foreign('error') === 0 && platformOk;
  return { ok, desc: `ownErr=${own('error')} drain=${res.listenerCount('drain')} finish=${res.listenerCount('finish')} close=${res.listenerCount('close')} platformOk=${platformOk}` };
}
const body = (res) => Buffer.concat(res.chunks);
const req = (o = {}) => ({ method: 'GET', url: URL_OK, headers: { Authorization: `Bearer ${TOKEN_A}` }, ...o });

async function run(factory, w, r = req(), resOpts, opts) {
  const res = mockRes(w.trace, resOpts);
  if (resOpts?.disconnect === 'beforeFirst') w.hooks.onFirstChunk = async () => { res.destroyed = true; };
  await factory(w.deps, opts)(r, res);
  return res;
}
const outcomeOf = (w) => w.audits.find((a) => a.type === 'delivery_outcome');
const logEvents = (w) => w.logs.map((l) => JSON.parse(l).event);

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
      && /^attachment;/.test(res.headers['Content-Disposition']) && res.headers['Accept-Ranges'] === 'none' && w.calls.repo === 15
      && w.audits.some((a) => a.type === 'delivery_outcome' && a.outcome === 'server_completed' && a.bytesHandedToTransport === CONTENT.length && a.serverCompleted === true && a.clientReceipt === 'unconfirmed');
    rec('P01', 'authorized', 'ALLOW+audit-before-byte', ok ? 'ALLOW+audit-before-byte' : `FAIL status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
    assert.ok(ok, `P01 trace ${w.trace.join('>')}`);
  },
  async P02(f) {
    for (const [v, hdr] of [['missing', {}], ['invalid', { Authorization: 'Bearer syn-token-bogus' }], ['expired', { Authorization: 'Bearer syn-token-expired' }], ['not-bearer', { Authorization: TOKEN_A }]]) {
      const w = world(); const res = await run(f, w, req({ headers: hdr }));
      const ok = res.status === 401 && res.headers['WWW-Authenticate'] === 'Bearer' && body(res).length === 0 && w.calls.bytesOpen === 0 && w.calls.repo === 0;
      rec('P02', v, 'DENY 401 + WWW-Authenticate: Bearer, 0 byte, no source', ok ? 'DENY 401 + WWW-Authenticate: Bearer, 0 byte, no source' : `status=${res.status} open=${w.calls.bytesOpen}`, { bytes: body(res).length });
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
      && w.audits.some((a) => a.type === 'delivery_outcome' && a.outcome === 'denied_at_revalidation' && a.bytesHandedToTransport === 0);
    rec('P09', 'revoke-between-check-and-ack', 'DENY at revalidation, outcome recorded', ok ? 'DENY at revalidation, outcome recorded' : `status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
    assert.ok(ok, `P09 trace ${w.trace.join('>')}`);
  },
  async P10(f) {
    const w = world(); const handle = f(w.deps);
    const a = mockRes(w.trace); await handle(req(), a);
    const b = mockRes(w.trace); await handle(req(), b);
    const intents = w.audits.filter((x) => x.type === 'delivery_intent');
    const ok = a.status === 200 && b.status === 200 && intents.length === 2 && intents[0].corr !== intents[1].corr
      && w.calls.repo === 30 && w.calls.bytesOpen === 2 && w.calls.verify === 2 && !('ETag' in a.headers) && !('Last-Modified' in a.headers);
    rec('P10', 'repeat-request', '2 audits, 30 live lookups (3x5 per request), no cache', ok ? '2 audits, 30 live lookups (3x5 per request), no cache' : `audits=${intents.length} repo=${w.calls.repo}`, { bytes: body(b).length });
    assert.ok(ok, 'P10');
  },
  async P11(f) {
    // R3: status tepat per stimulus. Metode lain = 405 + Allow: GET. Range/kondisional = 403 (kebijakan OSC).
    const H = (extra) => ({ headers: { Authorization: `Bearer ${TOKEN_A}`, ...extra } });
    const vs = {
      HEAD: [req({ method: 'HEAD' }), 405], POST: [req({ method: 'POST' }), 405], OPTIONS: [req({ method: 'OPTIONS' }), 405], PUT: [req({ method: 'PUT' }), 405],
      Range: [req(H({ Range: 'bytes=0-9' })), 403],
      'If-None-Match': [req(H({ 'If-None-Match': '"x"' })), 403],
      'If-Modified-Since': [req(H({ 'If-Modified-Since': 'Tue, 08 Dec 2026 00:00:00 GMT' })), 403],
      'If-Range': [req(H({ 'If-Range': '"x"' })), 403],
      'If-Match': [req(H({ 'If-Match': '"x"' })), 403],
      'If-Unmodified-Since': [req(H({ 'If-Unmodified-Since': 'Tue, 08 Dec 2026 00:00:00 GMT' })), 403],
    };
    for (const [v, [r, want]] of Object.entries(vs)) {
      const w = world(); const res = await run(f, w, r);
      const allowOk = want === 405 ? res.headers.Allow === 'GET' : !('Allow' in res.headers);
      const ok = res.status === want && allowOk && body(res).length === 0 && w.calls.bytesOpen === 0 && w.calls.repo === 0;
      const exp = want === 405 ? '405 + Allow: GET, 0 byte' : '403 (policy), 0 byte';
      rec('P11', v, exp, ok ? exp : `status=${res.status}`, { bytes: body(res).length });
      assert.ok(ok, `P11/${v} status=${res.status}`);
    }
  },
  async P12(f) {
    const vs = {
      'source-fails-before-first-byte': ['fail_first', {}, (res, w) => res.status === 503 && body(res).length === 0 && outcomeOf(w)?.outcome === 'source_failed' && outcomeOf(w).bytesHandedToTransport === 0],
      'source-fails-mid-stream': ['fail_mid', {}, (res, w) => res.destroyed && !res.ended && outcomeOf(w)?.outcome === 'source_failed_partial' && outcomeOf(w).bytesHandedToTransport === 40],
      'client-disconnect': ['ok', { disconnect: 'afterFirst' }, (res, w) => !res.ended && outcomeOf(w)?.outcome === 'client_disconnected' && outcomeOf(w).bytesHandedToTransport === 40],
    };
    for (const [v, [mode, ro, check]] of Object.entries(vs)) {
      const w = world(); w.hooks.bytesMode = mode; const res = await run(f, w, req(), ro);
      const ok = check(res, w) && w.audits.some((a) => a.type === 'delivery_intent') && !w.audits.some((a) => a.outcome === 'server_completed') && w.flags.iterClosed;
      rec('P12', v, 'outcome recorded separately, never "server_completed"', ok ? 'outcome recorded separately, never "server_completed"' : `status=${res.status}`, { bytes: body(res).length, trace: w.trace.join('>') });
      assert.ok(ok, `P12/${v} trace ${w.trace.join('>')}`);
    }
  },
  async P13(f) {
    const w = world(); const handle = f(w.deps);
    const resps = [];
    for (const r of [req(), req({ headers: { Authorization: 'Bearer syn-token-bogus' } }), req({ url: `/v1/cases/${CASE2}/files/${FILE}/versions/2` })]) { const x = mockRes(w.trace); await handle(r, x); resps.push(x); }
    const hay = [...w.logs, ...resps.map((x) => JSON.stringify(x.headers))].join('\n');
    const forbidden = [TOKEN_A, 'syn-token', EMAIL_A, CONTENT.toString().slice(0, 20), `crews/${CREW}`, 'Bearer syn', 'signed', 'http://', 'https://', 'Location', 'public', 'max-age'];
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
  // ---------- R1: outcome tercatat hanya bila ack.ok === true ----------
  async R1(f) {
    const paths = {
      'server_completed': { setup: () => {}, status: 200, bytes: CONTENT.length },
      'denied_at_revalidation': { setup: (w) => { w.hooks.onAudit = async (ev) => { if (ev.type === 'delivery_intent') w.docs.grants[`${CREW}/${P}/${CASE}`].status = 'revoked'; }; }, status: 403, bytes: 0 },
      'source_failed': { setup: (w) => { w.hooks.bytesMode = 'fail_first'; }, status: 503, bytes: 0 },
      'denied_at_final_check': { setup: (w) => { w.hooks.onFirstChunk = async () => { w.docs.decisions['DEC-2026-0101'].status = 'revoked'; }; }, status: 403, bytes: 0 },
    };
    for (const mode of ['false', 'null', 'undefined', 'ok-false', 'malformed-ok-string', 'malformed-empty', 'throw', 'hang']) {
      for (const [path, p] of Object.entries(paths)) {
        const w = world(); p.setup(w); w.hooks.outcomeMode = mode;
        const res = await run(f, w, req(), undefined, { auditTimeoutMs: 50 });
        const ev = logEvents(w);
        const ok = res.status === p.status && body(res).length === p.bytes && w.calls.bytesOpen <= 1
          && ev.includes('outcome_unrecorded') && !ev.includes('outcome_recorded') && !w.audits.some((a) => a.type === 'delivery_outcome');
        const exp = `${p.status}, ${p.bytes} byte, outcome_unrecorded, no resend`;
        rec('R1', `${path} / ack=${mode}`, exp, ok ? exp : `status=${res.status} bytes=${body(res).length} log=${ev.join(',')}`, { bytes: body(res).length });
        assert.ok(ok, `R1/${path}/${mode} log=${ev.join(',')} trace=${w.trace.join('>')}`);
      }
    }
    // Kontrol positif: ack {ok:true} -> outcome_recorded.
    const w = world(); await run(f, w);
    const ok = logEvents(w).includes('outcome_recorded') && !logEvents(w).includes('outcome_unrecorded');
    rec('R1', 'server_completed / ack={ok:true}', 'outcome_recorded', ok ? 'outcome_recorded' : logEvents(w).join(',')); assert.ok(ok, 'R1/positive');
  },
  // ---------- R2: validasi final setelah potongan pertama, sebelum writeHead ----------
  async R2(f) {
    const mut = {
      'grant-revoked': (d) => { d.grants[`${CREW}/${P}/${CASE}`].status = 'revoked'; },
      'decision-revoked': (d) => { d.decisions['DEC-2026-0101'].status = 'revoked'; },
      'account-inactive': (d) => { d.users[P].approved = false; },
      'case-closed': (d) => { d.cases[CASE].status = 'closed'; },
      'config-kill-switch': (d) => { d.config.approved = false; },
      'scope-changed-decisionRef': (d) => { d.grants[`${CREW}/${P}/${CASE}`].decisionRef = 'DEC-2026-0103'; },
    };
    for (const [v, m] of Object.entries(mut)) {
      const w = world(); w.hooks.onFirstChunk = async () => { m(w.docs); w.trace.push('race:mutated-during-first-chunk'); };
      const res = await run(f, w);
      const o = outcomeOf(w);
      const ok = res.status === 403 && body(res).length === 0 && !w.trace.includes('res:head:200') && !w.trace.includes('res:byte')
        && o?.outcome === 'denied_at_final_check' && o.bytesHandedToTransport === 0 && w.flags.iterClosed && w.calls.authRounds === 3;
      rec('R2', v, '403, 0 byte, no 200, denied_at_final_check, iterator closed', ok ? '403, 0 byte, no 200, denied_at_final_check, iterator closed' : `status=${res.status} outcome=${o?.outcome}`, { bytes: body(res).length, trace: w.trace.join('>') });
      assert.ok(ok, `R2/${v} trace ${w.trace.join('>')}`);
    }
  },
  // ---------- R4: streaming outcome ----------
  async R4(f) {
    const vs = {
      'disconnect-before-first-byte': [{ disconnect: 'beforeFirst' }, {}, (res, o) => res.status === null && body(res).length === 0 && o.outcome === 'client_disconnected_before_first_byte' && o.bytesHandedToTransport === 0],
      'disconnect-during-stream': [{ disconnect: 'afterFirst' }, {}, (res, o) => !res.ended && o.outcome === 'client_disconnected' && o.bytesHandedToTransport === 40],
      'disconnect-after-last-chunk': [{ disconnect: 'afterLast' }, {}, (res, o) => !res.ended && o.outcome === 'client_disconnected' && o.bytesHandedToTransport === CONTENT.length && o.serverCompleted === false],
      'write-throws': [{ writeThrows: true }, {}, (res, o) => !res.ended && o.outcome === 'transport_write_failed' && o.bytesHandedToTransport === 0],
      'end-throws': [{ endThrows: true }, {}, (res, o) => !res.ended && o.outcome === 'transport_end_failed' && o.bytesHandedToTransport === CONTENT.length && o.serverCompleted === false],
      'backpressure-drain': [{ backpressure: 'drain' }, {}, (res, o) => res.ended && body(res).equals(CONTENT) && o.outcome === 'server_completed' && o.serverCompleted === true],
      'backpressure-close': [{ backpressure: 'close' }, {}, (res, o) => !res.ended && o.outcome === 'client_disconnected' && o.bytesHandedToTransport === 40],
      'backpressure-stall-timeout': [{ backpressure: 'never' }, { drainTimeoutMs: 30 }, (res, o) => !res.ended && o.outcome === 'transport_stalled' && o.bytesHandedToTransport === 40],
    };
    for (const [v, [ro, opts, check]] of Object.entries(vs)) {
      const w = world(); const res = await run(f, w, req(), ro, opts);
      const o = outcomeOf(w) || {};
      const ok = check(res, o) && o.clientReceipt === 'unconfirmed' && w.flags.iterClosed && w.calls.bytesOpen === 1;
      rec('R4', v, 'outcome tepat, clientReceipt=unconfirmed, iterator closed', ok ? 'outcome tepat, clientReceipt=unconfirmed, iterator closed' : `outcome=${o.outcome} bytes=${o.bytesHandedToTransport}`, { bytes: o.bytesHandedToTransport, trace: w.trace.join('>') });
      assert.ok(ok, `R4/${v} outcome=${o.outcome} trace ${w.trace.join('>')}`);
    }
  },
  // ---------- R5: fail closed, tipe dependensi, waktu ----------
  async R5(f) {
    const deny = (res, w) => res.status !== 200 && body(res).length === 0 && w.calls.bytesOpen === 0 && !w.trace.includes('res:head:200');
    // (a) tujuh dependensi hilang + tipe salah.
    const depMut = {
      'missing-newCorrelationId': (d) => { delete d.newCorrelationId; }, 'missing-log': (d) => { delete d.log; },
      'missing-clock': (d) => { delete d.clock; }, 'missing-verifyToken': (d) => { delete d.verifyToken; }, 'missing-repo': (d) => { delete d.repo; },
      'missing-audit': (d) => { delete d.audit; }, 'missing-bytes': (d) => { delete d.bytes; },
      'type-clock-string': (d) => { d.clock = 'T0'; }, 'type-verifyToken-object': (d) => { d.verifyToken = {}; },
      'type-repo-getGrant-string': (d) => { d.repo = { ...d.repo, getGrant: 'x' }; }, 'type-audit-record-number': (d) => { d.audit = { record: 1 }; },
      'type-bytes-open-null': (d) => { d.bytes = { open: null }; }, 'type-newCorrelationId-number': (d) => { d.newCorrelationId = 5; },
      'type-log-string': (d) => { d.log = 'x'; },
    };
    for (const [v, m] of Object.entries(depMut)) {
      const w = world(); m(w.deps); const res = await run(f, w);
      const ok = res.status === 503 && deny(res, w) && w.calls.repo === 0;
      rec('R5', v, 'DENY 503, 0 byte', ok ? 'DENY 503, 0 byte' : `status=${res.status}`, { bytes: body(res).length }); assert.ok(ok, `R5/${v}`);
    }
    // (b) jam rusak.
    for (const [v, c] of Object.entries({ 'clock-NaN': () => NaN, 'clock-string': () => 'now', 'clock-throws': () => { throw new Error('clock'); } })) {
      const w = world(); w.hooks.clock = c; const res = await run(f, w);
      const ok = res.status === 503 && deny(res, w);
      rec('R5', v, 'DENY 503, 0 byte', ok ? 'DENY 503, 0 byte' : `status=${res.status}`, { bytes: body(res).length }); assert.ok(ok, `R5/${v}`);
    }
    // (c) kegagalan repositori pada validasi ulang (#2) dan validasi final (#3).
    for (const [v, round, outcome, opened] of [['repo-throws-at-revalidation', 2, 'denied_at_revalidation', 0], ['repo-throws-at-final-check', 3, 'denied_at_final_check', 1]]) {
      const w = world(); w.hooks.repoThrowOnRound = round; const res = await run(f, w);
      const o = outcomeOf(w);
      const ok = res.status === 503 && body(res).length === 0 && !w.trace.includes('res:head:200') && o?.outcome === outcome && w.calls.bytesOpen === opened && (opened === 0 || w.flags.iterClosed);
      rec('R5', v, `DENY 503, 0 byte, ${outcome}`, ok ? `DENY 503, 0 byte, ${outcome}` : `status=${res.status} outcome=${o?.outcome}`, { bytes: body(res).length }); assert.ok(ok, `R5/${v} trace ${w.trace.join('>')}`);
    }
    // (d) kedaluwarsa selama operasi asinkron.
    {
      const w = world(); let late = false; w.hooks.clock = () => (late ? T0 + 13 * DAY + 1 : T0);
      w.hooks.onAudit = async (ev) => { if (ev.type === 'delivery_intent') late = true; };
      const res = await run(f, w); const o = outcomeOf(w);
      const ok = res.status === 403 && deny(res, w) && o?.outcome === 'denied_at_revalidation';
      rec('R5', 'grant-expires-during-intent-ack', 'DENY 403 at revalidation', ok ? 'DENY 403 at revalidation' : `status=${res.status}`, { bytes: body(res).length }); assert.ok(ok, 'R5/expiry-ack');
    }
    {
      const w = world(); let late = false; w.hooks.clock = () => (late ? T0 + 13 * DAY + 1 : T0);
      w.hooks.onFirstChunk = async () => { late = true; };
      const res = await run(f, w); const o = outcomeOf(w);
      const ok = res.status === 403 && body(res).length === 0 && !w.trace.includes('res:head:200') && o?.outcome === 'denied_at_final_check' && w.flags.iterClosed;
      rec('R5', 'grant-expires-during-first-chunk', 'DENY 403 at final check', ok ? 'DENY 403 at final check' : `status=${res.status}`, { bytes: body(res).length }); assert.ok(ok, 'R5/expiry-chunk');
    }
    // (e) konsistensi cap waktu.
    const tsMut = {
      'issuedAt-in-future': (d) => { d.grants[`${CREW}/${P}/${CASE}`].issuedAt = T0 + 60e3; },
      'issuedAt-NaN': (d) => { d.grants[`${CREW}/${P}/${CASE}`].issuedAt = NaN; },
      'issuedAt-string': (d) => { d.grants[`${CREW}/${P}/${CASE}`].issuedAt = '2026-12-08'; },
      'expiresAt-before-issuedAt': (d) => { const g = d.grants[`${CREW}/${P}/${CASE}`]; g.issuedAt = T0 - DAY; g.expiresAt = T0 - 2 * DAY; },
      'decision-expiresAt-missing': (d) => { delete d.decisions['DEC-2026-0101'].expiresAt; },
      'needEndsAt-invalid': (d) => { d.cases[CASE].needEndsAt = 'soon'; },
    };
    for (const [v, m] of Object.entries(tsMut)) {
      const w = world(); m(w.docs); const res = await run(f, w);
      const ok = res.status === 403 && deny(res, w) && w.audits.length === 0;
      rec('R5', v, 'DENY 403, 0 byte, no audit', ok ? 'DENY 403, 0 byte, no audit' : `status=${res.status}`, { bytes: body(res).length }); assert.ok(ok, `R5/${v}`);
    }
  },
  // ---------- F01 (S10): cap waktu tepercaya dibaca setelah lookup terakhir ----------
  async F01(f) {
    const G = `${CREW}/${P}/${CASE}`;
    const GE = T0 + 13 * DAY;
    // Batas tiap komponen. Invarian data: grant.expiresAt <= needEndsAt dan <= decision.expiresAt,
    // jadi untuk batas case/decision tenggat itu disamakan dengan grant.expiresAt.
    const deadlines = {
      'grant.expiresAt': () => {},
      'case.needEndsAt': (d) => { d.cases[CASE].needEndsAt = GE; },
      'decision.expiresAt': (d) => { d.decisions['DEC-2026-0101'].expiresAt = GE; },
    };
    // Jam berpindah SELAMA lookup terakhir (getDecision) pada putaran otorisasi tertentu.
    const setup = (w, round, value) => {
      const orig = w.repo.getDecision;
      w.deps.repo = { ...w.repo, async getDecision(d) { const r = await orig(d); if (w.calls.authRounds === round) { w.hooks.clock = value; w.trace.push(`clock:moved@round${round}`); } return r; } };
    };
    for (const [comp, m] of Object.entries(deadlines)) {
      for (const round of [1, 2, 3]) {
        // (a) tepat di batas (equality) -> 403, nol byte, tanpa 200.
        { const w = world(); m(w.docs); setup(w, round, () => GE); const res = await run(f, w);
          const o = outcomeOf(w);
          const okOutcome = round === 1 ? (w.audits.length === 0)
            : round === 2 ? (o?.outcome === 'denied_at_revalidation' && o.bytesHandedToTransport === 0 && w.calls.bytesOpen === 0)
            : (o?.outcome === 'denied_at_final_check' && o.bytesHandedToTransport === 0 && w.flags.iterClosed);
          const ok = res.status === 403 && body(res).length === 0 && !w.trace.includes('res:head:200') && !w.trace.includes('res:byte') && okOutcome;
          const exp = round === 1 ? 'DENY 403, 0 byte, no 200, no audit' : round === 2 ? 'DENY 403, 0 byte, no 200, denied_at_revalidation' : 'DENY 403, 0 byte, no 200, denied_at_final_check';
          rec('F01', `${comp} = now (expiry during final lookup, round ${round})`, exp, ok ? exp : `status=${res.status} outcome=${o?.outcome}`, { bytes: body(res).length, trace: w.trace.join('>') });
          assert.ok(ok, `F01/${comp}/eq/r${round} trace ${w.trace.join('>')}`); }
        // (b) 1 ms sebelum batas -> 200 bila semua syarat sah.
        { const w = world(); m(w.docs); setup(w, round, () => GE - 1); const res = await run(f, w);
          const ok = res.status === 200 && body(res).equals(CONTENT) && outcomeOf(w)?.outcome === 'server_completed';
          rec('F01', `${comp} - 1 ms (round ${round})`, 'ALLOW 200, full bytes', ok ? 'ALLOW 200, full bytes' : `status=${res.status}`, { bytes: body(res).length });
          assert.ok(ok, `F01/${comp}/minus1/r${round}`); }
      }
    }
    // (c) jam rusak setelah lookup -> 503, nol byte.
    for (const [v, c] of Object.entries({ NaN: () => NaN, string: () => 'now', throws: () => { throw new Error('clock'); }, Infinity: () => Infinity })) {
      for (const round of [1, 2, 3]) {
        const w = world(); setup(w, round, c); const res = await run(f, w);
        const o = outcomeOf(w);
        const okOutcome = round === 1 ? w.audits.length === 0 : round === 2 ? (o?.outcome === 'denied_at_revalidation' && w.calls.bytesOpen === 0) : (o?.outcome === 'denied_at_final_check' && w.flags.iterClosed);
        const ok = res.status === 503 && body(res).length === 0 && !w.trace.includes('res:head:200') && okOutcome;
        rec('F01', `clock-${v} after final lookup (round ${round})`, 'DENY 503, 0 byte', ok ? 'DENY 503, 0 byte' : `status=${res.status}`, { bytes: body(res).length });
        assert.ok(ok, `F01/clock-${v}/r${round} trace ${w.trace.join('>')}`);
      }
    }
  },
  // ---------- F02 (S11): end diminta != server selesai != penerimaan klien ----------
  async F02(f) {
    const vs = {
      'finish': [{ finish: 'async' }, {}, (res, o) => o.outcome === 'server_completed' && o.serverCompleted === true && o.endRequested === true],
      'finish-sync-flag (writableFinished)': [{ finish: 'sync-flag' }, {}, (res, o) => o.outcome === 'server_completed' && o.serverCompleted === true],
      'close-before-finish': [{ finish: 'close' }, {}, (res, o) => o.outcome === 'client_disconnected_before_finish' && o.serverCompleted === false && o.endRequested === true],
      'async-error-before-finish': [{ finish: 'error' }, {}, (res, o) => o.outcome === 'transport_error_before_finish' && o.serverCompleted === false && res.destroyed],
      'finish-timeout': [{ finish: 'never' }, { finishTimeoutMs: 30 }, (res, o) => o.outcome === 'transport_finish_timeout' && o.serverCompleted === false && res.destroyed],
      'finish-then-close': [{ finish: 'finish-then-close' }, {}, (res, o) => o.outcome === 'server_completed' && o.serverCompleted === true],
      'error-after-finish': [{ finish: 'error-after-finish' }, {}, (res, o) => o.outcome === 'server_completed' && o.serverCompleted === true],
    };
    for (const [v, [ro, opts, check]] of Object.entries(vs)) {
      const w = world(); const res = await run(f, w, req(), ro, opts);
      await new Promise((r) => setTimeout(r, 5)); // beri waktu event susulan (close/error setelah finish)
      const outs = w.audits.filter((a) => a.type === 'delivery_outcome');
      const logOuts = logEvents(w).filter((e) => e.startsWith('outcome_'));
      const o = outs[0] || {};
      const iEnd = w.trace.indexOf('res:end');
      const iOut = w.trace.indexOf('audit:delivery_outcome:sent');
      const ls = listenerState(res);
      const listenersClean = ls.ok && res.unhandled === 0;
      const ok = check(res, o) && outs.length === 1 && logOuts.length === 1 && o.bytesHandedToTransport === CONTENT.length
        && o.clientReceipt === 'unconfirmed' && iEnd >= 0 && iOut > iEnd && listenersClean && w.calls.bytesOpen === 1;
      rec('F02', v, 'outcome tepat sekali, setelah end, listener milik proxy = 1 sink error, unhandled 0, clientReceipt=unconfirmed', ok ? 'outcome tepat sekali, setelah end, listener milik proxy = 1 sink error, unhandled 0, clientReceipt=unconfirmed' : `outcome=${o.outcome} n=${outs.length}/${logOuts.length} clean=${ls.desc} unhandled=${res.unhandled}`, { bytes: o.bytesHandedToTransport, trace: w.trace.join('>') });
      assert.ok(ok, `F02/${v} outcome=${o.outcome} trace ${w.trace.join('>')}`);
    }
    // ACK outcome gagal pada jalur selesai -> tanpa pengiriman ulang.
    for (const mode of ['throw', 'ok-false', 'hang']) {
      const w = world(); w.hooks.outcomeMode = mode;
      const res = await run(f, w, req(), { finish: 'async' }, { auditTimeoutMs: 30 });
      const ev = logEvents(w);
      const ok = res.status === 200 && body(res).equals(CONTENT) && res.chunks.length === 2 && w.calls.bytesOpen === 1
        && ev.filter((e) => e === 'outcome_unrecorded').length === 1 && !ev.includes('outcome_recorded');
      rec('F02', `finish + outcome ack=${mode}`, '200 once, outcome_unrecorded, no resend', ok ? '200 once, outcome_unrecorded, no resend' : `chunks=${res.chunks.length} log=${ev.join(',')}`, { bytes: body(res).length });
      assert.ok(ok, `F02/ack-${mode}`);
    }
  },
  // ---------- F03 (S11/R4): lifecycle finalizer idempoten untuk error/close asinkron ----------
  async F03(f) {
    const C40 = CONTENT.subarray(0, 40);
    const T = { drainTimeoutMs: 150, sourceTimeoutMs: 150, cleanupTimeoutMs: 40, finishTimeoutMs: 150 };
    // [resOpts, opts, setup(w), expected outcome, bytes, extra check, expectedSourceCleanup]
    const vs = {
      '(a) error saat write=false sebelum drain': [{ backpressure: 'error' }, T, () => {}, 'transport_error', 40, (res) => res.destroyed && !res.ended && res.status === 200, 'closed'],
      '(b1) error saat iter.next tertunda': [{ afterFirstWrite: 'error' }, T, (w) => { w.hooks.source = { items: [C40, 'PENDING'], ret: 'ok' }; }, 'transport_error', 40, (res) => res.destroyed && !res.ended, 'closed'],
      '(b2) close saat iter.next tertunda': [{ afterFirstWrite: 'close' }, T, (w) => { w.hooks.source = { items: [C40, 'PENDING'], ret: 'ok' }; }, 'client_disconnected', 40, (res) => !res.ended, 'closed'],
      '(c) writeHead melempar': [{ writeHeadThrows: true }, T, () => {}, 'transport_head_failed', 0, (res, w) => res.status === null && !w.trace.includes('res:byte'), 'closed'],
      '(d1) potongan pertama tidak valid': [{}, T, (w) => { w.hooks.source = { items: [42], ret: 'ok' }; }, 'source_invalid_chunk', 0, (res, w) => res.status === 503 && !w.trace.includes('res:head:200'), 'closed'],
      '(d2) potongan tengah tidak valid': [{}, T, (w) => { w.hooks.source = { items: [C40, { not: 'bytes' }], ret: 'ok' }; }, 'source_invalid_chunk', 40, (res) => res.destroyed && !res.ended, 'closed'],
      '(f1) cleanup sumber melempar': [{ afterFirstWrite: 'close' }, T, (w) => { w.hooks.source = { items: [C40, 'PENDING'], ret: 'throw' }; }, 'client_disconnected', 40, (res) => !res.ended, 'failed'],
      '(f2) cleanup sumber macet (berbatas)': [{ afterFirstWrite: 'close' }, T, (w) => { w.hooks.source = { items: [C40, 'PENDING'], ret: 'hang' }; }, 'client_disconnected', 40, (res) => !res.ended, 'timeout'],
      '(g) sumber tidak kunjung selesai (residual terukur)': [{}, T, (w) => { w.hooks.source = { items: [C40, 'PENDING'], ret: 'ok' }; }, 'source_stalled', 40, (res) => res.destroyed && !res.ended, 'closed'],
    };
    for (const [v, [ro, opts, setup, want, bytes, extra, cleanup]] of Object.entries(vs)) {
      const w = world(); setup(w);
      const t0 = Date.now();
      const res = await run(f, w, req(), ro, opts);
      const elapsed = Date.now() - t0;
      await new Promise((r) => setTimeout(r, 5));
      res.emit('error'); // error susulan setelah finalisasi harus terserap sink milik proxy
      const o = outcomeOf(w) || {};
      const sent = w.trace.filter((x) => x === 'audit:delivery_outcome:sent').length;
      const ls = listenerState(res);
      const ok = o.outcome === want && o.bytesHandedToTransport === bytes && body(res).length === bytes && o.serverCompleted === false
        && o.clientReceipt === 'unconfirmed' && o.sourceCleanup === cleanup && sent === 1 && res.unhandled === 0 && ls.ok
        && w.calls.bytesOpen === 1 && res.chunks.length <= 1 && elapsed < 2000 && extra(res, w);
      const exp = `${want}, ${bytes} byte, cleanup=${cleanup}, outcome 1x, unhandled 0`;
      rec('F03', v, exp, ok ? exp : `outcome=${o.outcome} bytes=${o.bytesHandedToTransport} cleanup=${o.sourceCleanup} sent=${sent} unhandled=${res.unhandled} ${ls.desc}`, { bytes: o.bytesHandedToTransport, trace: w.trace.join('>') });
      assert.ok(ok, `F03/${v} outcome=${o.outcome} cleanup=${o.sourceCleanup} unhandled=${res.unhandled} ${ls.desc} trace ${w.trace.join('>')}`);
    }
    // (e) error lalu close berurutan + ACK outcome gagal: outcome dikirim tepat sekali, unrecorded, tanpa kirim ulang.
    for (const mode of ['throw', 'ok-false', 'hang']) {
      const w = world(); w.hooks.outcomeMode = mode;
      const res = await run(f, w, req(), { backpressure: 'error-then-close' }, { ...T, auditTimeoutMs: 30 });
      await new Promise((r) => setTimeout(r, 5));
      const ev = logEvents(w);
      const sent = w.trace.filter((x) => x === 'audit:delivery_outcome:sent').length;
      const ok = res.status === 200 && res.chunks.length === 1 && w.calls.bytesOpen === 1 && sent === 1 && res.unhandled === 0
        && ev.filter((e) => e === 'outcome_unrecorded').length === 1 && !ev.includes('outcome_recorded') && w.flags.iterClosed && listenerState(res).ok;
      rec('F03', `(e) error→close + outcome ack=${mode}`, 'outcome 1x unrecorded, 40 byte, no resend, unhandled 0', ok ? 'outcome 1x unrecorded, 40 byte, no resend, unhandled 0' : `sent=${sent} log=${ev.join(',')} unhandled=${res.unhandled}`, { bytes: body(res).length });
      assert.ok(ok, `F03/e/${mode} trace ${w.trace.join('>')}`);
    }
    // (h) listener platform tidak disentuh; jalur sukses tetap server_completed.
    {
      const platform = { close: () => {}, error: () => {} };
      const w = world(); const res = await run(f, w, req(), { platform });
      await new Promise((r) => setTimeout(r, 5));
      const ls = listenerState(res, platform); const o = outcomeOf(w) || {};
      const ok = o.outcome === 'server_completed' && o.sourceCleanup === 'not_needed' && ls.ok && res.unhandled === 0;
      rec('F03', '(h) listener platform utuh + server_completed', 'platform listeners kept, own = 1 error sink', ok ? 'platform listeners kept, own = 1 error sink' : `${o.outcome} ${ls.desc}`, { bytes: o.bytesHandedToTransport });
      assert.ok(ok, `F03/h ${ls.desc}`);
    }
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
  ['NC2 validasi ulang dihapus', () => mutantFactory('scope2 = await authz();', 'scope2 = scope;'), ['P09']],
  ['NC3 lookup hidup dipatahkan (repo di-cache)', async () => realFactory, ['P04'], cachedRepo],
  ['NC4 ACK outcome diabaikan (selalu dianggap tercatat)', () => mutantFactory('recorded = !!ack && ack.ok === true;', 'recorded = true;'), ['R1']],
  ['NC5 validasi final setelah potongan pertama dihapus', () => mutantFactory('const scope3 = await authz();', 'const scope3 = intent;'), ['R2']],
  ['NC6 cap waktu lama (jam dibaca sebelum lookup)', () => mutantFactory('clock: now });', 'clock: ((t0) => () => t0)(now()) });'), ['F01']],
  ['NC7 end() dianggap finish', () => mutantFactory('const fin = await endAndWaitFinish(res, lc);', "const fin = (res.end(), 'finish');"), ['F02']],
  ['NC8 penanganan error lifecycle dihapus', () => mutantFactory("res.on('error', onError);", ''), ['F03']],
];
for (const [name, mk, ids, wrap] of NEGATIVE) {
  test(name, async () => {
    const f = await mk();
    for (const id of ids) {
      const before = matrix.length;
      await assert.rejects(() => (wrap ? CASES[id](f, wrap) : CASES[id](f)), (e) => { if (!(e instanceof assert.AssertionError)) return false; if (process.env.SHOW_NC) console.log(`[${name.split(" ")[0]}] ${id}: ${String(e.message).split("\n")[0].slice(0, 120)}`); return true; }, `${id} harus GAGAL pada assertion keamanan`);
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
