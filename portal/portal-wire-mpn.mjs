// MPN-ONBOARD-01 r4c: pengkabelan NYATA sesi halaman pemohon MPN (mpn.html) — gen() auth nyata untuk makeMpnApi. Privat, AMBER, Rp0, tanpa rilis.
// SDK disuntikkan (A = firebase/auth, F = firebase/firestore modular) agar sama persis untuk emulator dan produksi. Fail-closed.
// - SETIAP event onIdTokenChanged (masuk, keluar, ganti akun, refresh token UID sama) menaikkan gen SEKETIKA -> semua operasi tertunda menjadi STALE (penjaga live(x) di API).
// - me() = null dan verified() = null sejak event sampai token event TERKINI terverifikasi (email_verified === true); tanpa pengguna / belum terverifikasi / galat / stop() -> null/false.
// - r4c (Dot #8287044023): selama token tertunda untuk sesi yang sedang tampil -> UI.suspend() (data pribadi tampil + kontrol dinonaktifkan, isian TIDAK dihapus);
//   klaim sama terverifikasi -> UI.resume(); klaim berubah / ditolak / keluar / ganti akun / galat / stop() -> UI.reload() (kosongkan + baca ulang). Callback lama dibuang.
// - Peran admin TIDAK ditentukan di sini (rules = penegak). Tanpa log PII.
export function claimKey(uid, claims) {
  const c = Object.assign({}, claims || {}); delete c.iat; delete c.exp; delete c.auth_time;
  return uid + '|' + JSON.stringify(Object.keys(c).sort().map(k => [k, c[k]]));
}
export function wireMpnAuth({ A, F, auth, db, M, UI }) {
  if (!A || !F || !auth || !db || !M || typeof M.makeMpnApi !== 'function' || !UI || typeof UI.reload !== 'function') throw new Error('WIRE_DEPS');
  let gen = 0, key = null, cur = null, disposed = false, ver = null;
  const me = () => (!disposed && cur && auth.currentUser && auth.currentUser.uid === cur.uid) ? { uid: cur.uid, email: cur.email } : null;
  const api = M.makeMpnApi(F, db, me, () => gen);
  const call = f => { if (!disposed && typeof UI[f] === 'function') { try { UI[f](); } catch (e) {} } };
  const unsub = A.onIdTokenChanged(auth, u => {
    if (disposed) return;
    const my = ++gen, live = () => !disposed && my === gen && auth.currentUser === u;
    cur = null; ver = null;   // jendela token tertunda fail-closed: tanpa me()/verified lama
    if (!u) { key = null; call('reload'); return; }
    if (key !== null && !key.startsWith(u.uid + '|')) { key = null; call('reload'); }   // ganti akun: kosongkan SEBELUM await
    const prevKey = key; if (prevKey !== null) call('suspend');                           // UID sama: sembunyikan data tampil + nonaktifkan kontrol, isian tetap
    const drop = why => { key = null; cur = null; ver = why; call('reload'); };
    u.getIdTokenResult().then(t => {
      if (!live()) return;
      if (!t || !t.claims || t.claims.email_verified !== true) { drop(false); return; }
      const k = claimKey(u.uid, t.claims);
      cur = { uid: u.uid, email: u.email }; ver = true;
      if (k === prevKey) call('resume'); else { key = k; call('reload'); }   // klaim berubah / sesi baru: kosongkan + baca ulang
    }, () => { if (!live()) return; drop(null); });
  });
  return { api, me, gen: () => gen, verified: () => (disposed ? null : ver),
    stop() { if (disposed) return; gen++; cur = null; key = null; ver = null; call('reload'); disposed = true; try { unsub(); } catch (e) {} } };
}
