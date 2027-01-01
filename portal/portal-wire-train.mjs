// CERT-PORTAL-FLOW-01 B1 r1: pengkabelan NYATA halaman pemohon train.html — Auth/sesi/peran + registri wilayah.
// Privat, AMBER, Rp0, tanpa rilis. SDK disuntikkan (A = firebase/auth, F = firebase/firestore modular) agar sama persis untuk emulator dan produksi.
// Prinsip: fail-closed. Tanpa pengguna / token gagal / sesi usang -> UI.signOut(). Peran admin di UI hanya tampilan; rules r6 tetap penegak.
// Sesi baru HANYA saat (uid, klaim tanpa iat/exp/auth_time) berubah -> refresh token biasa tidak mereset formulir. Hasil token lama (gen) dibuang.
// Peran admin TIDAK dari daftar email di klien: probe bacaan antrean admin di server (rules = satu-satunya sumber); ditolak/galat = bukan admin.
// r2 (Dot #8255568396): (4) SETIAP event token untuk uid sama yang sudah bersesi -> kontrol admin & hasil baca istimewa dicabut SEKETIKA (sebelum getIdTokenResult);
//   dipulihkan hanya setelah klaim sama + probe admin server terverifikasi (UI.restoreAdmin), tanpa mereset isian. (5) tanpa eval: intent = ESM build-time (portal-intent.mjs).
// r1 (Dot #3 8255048199):
//  (1) klaim berubah untuk uid yang sama -> kontrol admin dicabut (UI.suspendAdmin) SEBELUM probe; isian tidak direset sampai sesi baru ditetapkan.
//  (2) stop() = dibuang: gen dinaikkan, flag disposed, langganan dicabut, UI.signOut(); callback/hasil token tertunda tidak lagi menyentuh UI.
//  (3) loadGeo: epoch naik + registri dicabut (UI.geoInvalidate) SEBELUM fetch; gagal pada epoch terbaru -> tetap nonaktif; hasil epoch lama dibuang.
export const GEO_FILES = { data: 'wilayah-id-v1.json', license: 'LICENSE-ODbL-1.0.md', notice: 'NOTICE.txt' };

export function claimKey(uid, claims) {
  const c = Object.assign({}, claims || {}); delete c.iat; delete c.exp; delete c.auth_time;
  return uid + '|' + JSON.stringify(Object.keys(c).sort().map(k => [k, c[k]]));
}

export function wireTrainAuth({ A, F, auth, db, D, H, UI, onState }) {
  if (!A || !F || !auth || !db || !D || typeof D.makeTrainApi !== 'function' || !H || !UI) throw new Error('WIRE_DEPS');
  let gen = 0, key = null, disposed = false;
  const st = s => { if (!disposed && typeof onState === 'function') { try { onState(s); } catch (e) {} } };
  const suspend = () => { if (typeof UI.suspendAdmin === 'function') UI.suspendAdmin(); };
  const out = why => { if (key !== null) { key = null; UI.signOut(); } st({ signedIn: false, why }); };
  const unsub = A.onIdTokenChanged(auth, u => {
    if (disposed) return;
    const my = ++gen;
    if (!u) { out('NO_USER'); return; }
    if (key !== null && !key.startsWith(u.uid + '|')) { key = null; UI.signOut(); }   // ganti pengguna: cabut adaptor lama SEBELUM await
    const live = () => !disposed && my === gen && auth.currentUser === u;             // hasil usang / sesudah stop dibuang
    const had = key !== null;
    if (had) { suspend(); if (typeof UI.suspendSession === 'function') UI.suspendSession(); }   // (4) jendela token tertunda: peran + kirim dicabut dulu (isian dipertahankan)
    u.getIdTokenResult().then(async t => {
      if (!live()) return;
      if (t.claims.email_verified !== true) { key = null; UI.signOut(); st({ signedIn: false, why: 'UNVERIFIED' }); return; }   // RETURN-01 r2: tanpa klaim terverifikasi -> tanpa adaptor/probe (juga saat dingin)
      const k = claimKey(u.uid, t.claims), same = had && k === key;                  // (1)+(4) klaim berubah: tetap tercabut sampai sesi baru
      const api = same ? null : D.makeTrainApi(F, db, { uid: u.uid }, H);
      let admin = false;
      const probe = same ? (typeof UI.probeAdmin === 'function' ? UI.probeAdmin : null) : (typeof api.adminQueue === 'function' ? () => api.adminQueue() : null);
      if (t.claims.email_verified === true && probe) { try { const r = await probe(); admin = !!(r && r.ok === true); } catch (e) { admin = false; } }
      if (!live()) return;
      if (same) { UI.restoreAdmin(admin); st({ signedIn: true, same: true, admin }); return; }   // isian dipertahankan
      key = k; UI.setSession(api, admin);
      st({ signedIn: true, admin });
    }, () => { if (!live()) return; out('TOKEN'); });
  });
  const stop = () => {                                                                 // (2)
    if (disposed) return;
    disposed = true; gen++;
    try { if (typeof unsub === 'function') unsub(); } catch (e) {}
    key = null; UI.signOut();
  };
  return { stop };
}

let geoEpoch = 0;
export async function loadGeo({ fetchFn, base, UI }) {
  const my = ++geoEpoch;                                                               // (3)
  if (typeof UI.geoInvalidate === 'function') UI.geoInvalidate();
  try {
    const get = async f => { const r = await fetchFn(base + f, { cache: 'no-store', credentials: 'same-origin', redirect: 'error' });
      if (!r.ok) throw new Error('HTTP_' + r.status); return new Uint8Array(await r.arrayBuffer()); };
    const [data, license, notice] = await Promise.all([get(GEO_FILES.data), get(GEO_FILES.license), get(GEO_FILES.notice)]);
    if (my !== geoEpoch) return { ok: false, code: 'STALE' };
    const r = await UI.setGeoBytes({ data, license, notice });
    if (my !== geoEpoch) return { ok: false, code: 'STALE' };
    return r;
  } catch (e) {
    if (my === geoEpoch && typeof UI.geoInvalidate === 'function') UI.geoInvalidate();
    return { ok: false, code: 'GEO_FETCH' };
  }
}
