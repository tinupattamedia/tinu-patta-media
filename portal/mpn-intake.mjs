// MPN-ONBOARD-01 r3-1 (koreksi tunggal Dot #8285006334: penjaga sesudah t.get kunci konversi) — lapisan data permohonan calon mitra MPN (KANDIDAT PRIVAT; emulator saja).
// F = modul firebase/firestore, db = instance Firestore, me = () => user aktif (uid/email) atau null.
// Tanpa log PII: fungsi hanya mengembalikan kode + referensi, tidak pernah mencetak isi.
const UPT_NAME = {"APD":"Atase Perhubungan Den Haag","JPG":"Atase Perhubungan Jepang","MAY":"Atase Perhubungan Kuala Lumpur","UK":"Atase Perhubungan London","SIN":"Atase Perhubungan Singapura","WDC":"Atase Perhubungan Washington DC","RI":"KBRI ROMA","AMB":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Ambon","BLK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Balikpapan","BNJ":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Banjarmasin","BTN":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Banten","BTG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Bitung","DMI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Dumai","PLB":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Palembang","PJG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Panjang","PNT":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Pontianak","SMD":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Samarinda","sor":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Sorong","KAR":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Tanjung Balai Karimun","SMG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas I Tanjung Emas Semarang","BAU":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Baubau","BLI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Benoa","BTA":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Bontang","CLC":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Cilacap","CRB":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Cirebon","GSK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Gresik","JYP":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Jayapura","KDI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Kendari","BTW":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Kotabaru-Batulicin","MRD":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Marunda","PTB":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Patimban","PKN":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Pekanbaru","SPK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Tanjung Buton","TJP":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Tanjung Pinang","TRK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Tarakan","TBY":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Teluk Bayur","PAL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Teluk Palu","TNT":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas II Ternate","BIA":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Biak","GOR":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Gorontalo","KJG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Kijang","KTJ":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Kuala Tanjung","KPG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Kupang","LBJ":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Labuan Bajo","LBR":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Lembar","MDC":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Manado","PPR":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Parepare","BAI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Pulau Baai Bengkulu","SMT":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Sampit","SDK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Sunda Kelapa","TDJ":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Talang Duku Jambi","TPK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Tanjung Pakis","TJW":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas III Tanjung Wangi","BKH":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Bakauheni","BND":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Banda Naira","BNS":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Bengkalis","BIM":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Bima","END":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Ende","KTP":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Ketapang","KCI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Kuala Cinaku","KEN":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Kuala Enok","KTL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Kuala Tungkal","KMI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Kumai","LHO":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Lhokseumawe","MAL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Malahayati","MNK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Manokwari","MRK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Merauke","MLB":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Meulaboh","AKE":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Muara Angke","MTK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Muntok","NNK":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Nunukan","PDI":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Padangbai","PKL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Pangkal Balam","PKS":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Pangkalan Susu","PBL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Probolinggo","SLP":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Selat Panjang","SBG":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Sibolga","STT":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Sintete","TBA":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Tanjung Balai Asahan","TGL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Tegal","TBL":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Tembilahan","WGP":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas IV Waingapu","BGS":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Kelas V Bagansiapiapi","BTM":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Khusus Batam","BLN":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Utama Belawan, Medan","MKS":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Utama Makassar","TPS":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Utama Tanjung Perak","TPJ":"Kantor Kesyahbandaran dan Otoritas Pelabuhan Utama Tanjung Priok","BBA":"Kantor Unit Penyelenggara Pelabuhan Kelas II Bulukumba","LAR":"Kantor Unit Penyelenggara Pelabuhan Kelas II Larantuka","BGI":"Kantor Unit Penyelenggara Pelabuhan Kelas II Luwuk Banggai","NPD":"Kantor Unit Penyelenggara Pelabuhan Kelas II Nusa Penida","POP":"Kantor Unit Penyelenggara Pelabuhan Kelas II Palopo","SMK":"Kantor Unit Penyelenggara Pelabuhan Kelas II Saumlaki","TNP":"Kantor Unit Penyelenggara Pelabuhan Kelas II Tana Paser","TUL":"Kantor Unit Penyelenggara Pelabuhan Kelas II Tual","WDA":"Kantor Unit Penyelenggara Pelabuhan Kelas II Weda","ANA":"Kantor Unit Penyelenggara Pelabuhan Kelas III Ampana","BAA":"Kantor Unit Penyelenggara Pelabuhan Kelas III Ba'a","BUL":"Kantor Unit Penyelenggara Pelabuhan Kelas III Buli","DBO":"Kantor Unit Penyelenggara Pelabuhan Kelas III Dobo","JNP":"Kantor Unit Penyelenggara Pelabuhan Kelas III Jeneponto","KRJ":"Kantor Unit Penyelenggara Pelabuhan Kelas III Karimun Jawa","KDW":"Kantor Unit Penyelenggara Pelabuhan Kelas III Kendawangan","SEL":"Kantor Unit Penyelenggara Pelabuhan Kelas III Kepulauan Selayar","KLK":"Kantor Unit Penyelenggara Pelabuhan Kelas III Kolaka","LPK":"Kantor Unit Penyelenggara Pelabuhan Kelas III Lapuko","MJN":"Kantor Unit Penyelenggara Pelabuhan Kelas III Majene","MMJ":"Kantor Unit Penyelenggara Pelabuhan Kelas III Mamuju","MSJ":"Kantor Unit Penyelenggara Pelabuhan Kelas III Mesuji","PSO":"Kantor Unit Penyelenggara Pelabuhan Kelas III Poso","SNB":"Kantor Unit Penyelenggara Pelabuhan Kelas III Sinabang","SGL":"Kantor Unit Penyelenggara Pelabuhan Kelas III Sungai Lumpur"};
const SVC = ['BPON','BPOFF','SJON','SJOFF','PKL','BPEXT','BPREP'];
const REASONS = ['incomplete','duplicate','out_of_scope','unverifiable'];
const STATUSES = ['pending','reviewing','rejected','converted','withdrawn','closed'];   // RC-FINAL r1: + closed (inactive_90d)
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,'0')).join('');
const newRid = () => { const a = new Uint8Array(8); globalThis.crypto.getRandomValues(a); return 'r_' + hex(a); };
function canon(p) { // urutan kunci tetap, layanan diurutkan -> sidik jari stabil
  return JSON.stringify({name:String(p.name||'').trim(), upt:p.upt, uptOther:String(p.uptOther||'').trim(), uptSrc:String(p.uptSrc||'').trim(),
    services:[...new Set(p.services||[])].sort(), consentVer:p.consentVer, lang:p.lang});
}
async function fingerprint(p) { return (await snap(p)).fp; }
function clean(p) { return JSON.parse(canon(p)); }
// snapshot sinkron SEBELUM hash async: mutasi objek pemanggil sesudah panggilan tidak mengubah yang ditulis
async function snap(p) { const c = clean(p); return {c, fp:hex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(c))))}; }
const consentOk = p => p && p.consent === true && p.consentVer === 'mpn-notice-v1';
function makeMpnApi(F, db, me, gen) {   // gen(): generasi auth opsional (berubah juga saat refresh UID sama)
  const ref = uid => F.doc(db, 'mpnRequests', uid);
  const who = () => { const u = me(); return u && u.uid ? u : null; };
  const denied = e => (e && (e.code === 'permission-denied' || /PERMISSION_DENIED/.test(String(e.message||''))));
  // galat tulis = hasil TIDAK PASTI (commit mungkin terjadi): pemanggil wajib baca ulang server sebelum menyimpulkan
  const wfail = e => ({code: denied(e) ? 'DENIED' : 'UNKNOWN'});
  // penjaga sesi ketat: UID non-null yang sama DAN generasi sama, dicek sesudah SETIAP await (termasuk kosong/galat)
  const sess = () => { const c = me(); return c && c.uid ? {uid:c.uid, g:gen ? gen() : 0} : null; };
  const live = x => { const c = me(); return !!(x && c && c.uid === x.uid && (gen ? gen() : 0) === x.g); };
  const receipt = d => ({rid:d.rid, rev:d.rev, status:d.status});
  async function submit(p) {
    const u = who(); if (!u) return {code:'NO_AUTH'}; const x = sess();
    if (!consentOk(p)) return {code:'NO_CONSENT'};
    const {c, fp} = await snap(p); const uid = u.uid; if (!live(x)) return {code:'STALE'};   // sesi berganti selama hash: tanpa panggilan SDK
    try {
      const out = await F.runTransaction(db, async t => { if (!live(x)) return {code:'STALE'};   // r3-2: penjaga awal callback (juga tiap percobaan ulang), sebelum t.get apa pun
        const s = await t.get(ref(uid)); if (!live(x)) return {code:'STALE'};
        if (s.exists()) {
          const d = s.data();
          if (d.status === 'pending' || d.status === 'reviewing') return d.fp === fp ? {code:'REPLAY', ...receipt(d)} : {code:'CONFLICT', ...receipt(d)};
          if (d.status === 'withdrawn' || d.status === 'closed') return {code:'REAPPLY_REQUIRED', ...receipt(d)};   // RC-FINAL r1: + closed   // submit basi tidak menghidupkan ulang
          return {code:'CLOSED', ...receipt(d)};
        }
        const rid = newRid(), ts = F.serverTimestamp();
        t.set(ref(uid), {uid, rid, rev:1, fp, ...c, email:u.email, consent:true, status:'pending', createdAt:ts, updatedAt:ts});
        return {code:'CREATED', rid, rev:1, status:'pending'};
      });
      return live(x) ? out : {code:'STALE'};   // hasil untuk sesi lama tidak dilaporkan sebagai sukses
    } catch (e) { return live(x) ? wfail(e) : {code:'STALE'}; }
  }
  async function reapply(p, expectRid) { // ajukan ulang eksplisit atas permohonan withdrawn yang DITAMPILKAN
    const u = who(); if (!u) return {code:'NO_AUTH'}; const x = sess();
    if (!consentOk(p)) return {code:'NO_CONSENT'};
    const {c, fp} = await snap(p); const uid = u.uid; if (!live(x)) return {code:'STALE'};   // sesi berganti selama hash: tanpa panggilan SDK
    try {
      const out = await F.runTransaction(db, async t => { if (!live(x)) return {code:'STALE'};   // r3-2: penjaga awal callback (juga tiap percobaan ulang), sebelum t.get apa pun
        const s = await t.get(ref(uid)); if (!live(x)) return {code:'STALE'}; if (!s.exists()) return {code:'NONE'};
        const d = s.data();
        if (d.rid !== expectRid) return d.fp === fp && ['pending','reviewing'].includes(d.status) ? {code:'REPLAY', ...receipt(d)} : {code:'STALE', ...receipt(d)};
        if (!['withdrawn','closed'].includes(d.status)) return {code:'CLOSED', ...receipt(d)};   // RC-FINAL r1: ajukan ulang dari withdrawn ATAU closed
        const rid = newRid(), ts = F.serverTimestamp();
        // RC-FINAL r1 (Dot/DIGITAL material #2): arsip generasi lama immutable (mpnHist) dibuat ATOMIK dengan generasi baru (rules r6 L1116)
        t.set(F.doc(db,'mpnHist', uid + '_' + d.rid), {uid, rid:d.rid, status:d.status, consentVer:d.consentVer, createdAt:d.createdAt, updatedAt:d.updatedAt, reason:d.reason || '', archivedAt:ts});
        t.set(ref(uid), {uid, rid, rev:1, fp, ...c, email:u.email, consent:true, status:'pending', createdAt:ts, updatedAt:ts});
        return {code:'REAPPLIED', rid, rev:1, status:'pending'};
      });
      return live(x) ? out : {code:'STALE'};   // hasil untuk sesi lama tidak dilaporkan sebagai sukses
    } catch (e) { return live(x) ? wfail(e) : {code:'STALE'}; }
  }
  async function revise(p, expectRid, expectRev) { // revisi eksplisit terikat rid+rev tampil + persetujuan ulang
    const u = who(); if (!u) return {code:'NO_AUTH'}; const x = sess();
    if (!consentOk(p)) return {code:'NO_CONSENT'};
    const {c, fp} = await snap(p); const uid = u.uid; if (!live(x)) return {code:'STALE'};   // sesi berganti selama hash: tanpa panggilan SDK
    try {
      const out = await F.runTransaction(db, async t => { if (!live(x)) return {code:'STALE'};   // r3-2: penjaga awal callback (juga tiap percobaan ulang), sebelum t.get apa pun
        const s = await t.get(ref(uid)); if (!live(x)) return {code:'STALE'}; if (!s.exists()) return {code:'NONE'};
        const d = s.data();
        if (d.rid !== expectRid || d.rev !== expectRev) return {code:'STALE', ...receipt(d)};
        if (d.status !== 'pending') return {code:'CLOSED', ...receipt(d)};
        if (d.fp === fp) return {code:'REPLAY', ...receipt(d)};
        t.update(ref(uid), {...c, fp, rev:d.rev + 1, consent:true, updatedAt:F.serverTimestamp()});
        return {code:'REVISED', rid:d.rid, rev:d.rev + 1, status:'pending'};
      });
      return live(x) ? out : {code:'STALE'};   // hasil untuk sesi lama tidak dilaporkan sebagai sukses
    } catch (e) { return live(x) ? wfail(e) : {code:'STALE'}; }
  }
  async function withdraw(expectRid) {
    const u = who(); if (!u) return {code:'NO_AUTH'}; const x = sess();
    try {
      const out = await F.runTransaction(db, async t => { if (!live(x)) return {code:'STALE'};   // r3-2: penjaga awal callback (juga tiap percobaan ulang), sebelum t.get apa pun
        const s = await t.get(ref(u.uid)); if (!live(x)) return {code:'STALE'}; if (!s.exists()) return {code:'NONE'};
        const d = s.data();
        if (d.rid !== expectRid) return {code:'STALE', ...receipt(d)};
        if (d.status === 'withdrawn') return {code:'REPLAY', ...receipt(d)};
        if (!['pending','reviewing'].includes(d.status)) return {code:'CLOSED', ...receipt(d)};
        t.update(ref(u.uid), {status:'withdrawn', updatedAt:F.serverTimestamp()});
        return {code:'WITHDRAWN', rid:d.rid, rev:d.rev, status:'withdrawn'};
      });
      return live(x) ? out : {code:'STALE'};   // hasil untuk sesi lama tidak dilaporkan sebagai sukses
    } catch (e) { return live(x) ? wfail(e) : {code:'STALE'}; }
  }
  async function mine() {
    const x = sess(); if (!x) return {code:'NO_AUTH'};
    let s; try { s = await F.getDocFromServer(ref(x.uid)); } catch (e) { return live(x) ? {code: denied(e) ? 'DENIED' : 'ERROR'} : {code:'STALE'}; }
    if (!live(x)) return {code:'STALE'};   // keluar / ganti akun / refresh selama baca: hasil lama dibuang
    if (!s.exists()) return {code:'EMPTY'}; const d = s.data(); if (d.uid !== x.uid) return {code:'STALE'};
    return {code:'OK', ...receipt(d), name:d.name, upt:d.upt, uptOther:d.uptOther, uptSrc:d.uptSrc, services:d.services};
  }
  // ---------- Admin ----------
  async function counts() { // hitungan per status dari server + stempel waktu; galat != nol
    const at = new Date().toISOString(), out = {}, x = sess(); if (!x) return {code:'NO_AUTH', at};
    try {
      for (const st of STATUSES) { out[st] = (await F.getCountFromServer(F.query(F.collection(db,'mpnRequests'), F.where('status','==',st)))).data().count; if (!live(x)) return {code:'STALE', at}; }
      const all = (await F.getCountFromServer(F.collection(db,'mpnRequests'))).data().count; if (!live(x)) return {code:'STALE', at};
      const known = STATUSES.reduce((a,s) => a + out[s], 0);
      const end = new Date().toISOString();
      // kueri berurutan, BUKAN satu snapshot: angka diberi jendela baca; tidak konsisten = ditahan, bukan ditampilkan
      if (all < known) return {code:'INCONSISTENT', at, end, atomic:false};
      return {code:'OK', at, end, atomic:false, ...out, total:all, unknown:all - known};
    } catch (e) { return live(x) ? {code: denied(e) ? 'DENIED' : 'ERROR', at} : {code:'STALE', at}; }
  }
  async function page(status, size, after) { // paginasi terbatas, urut createdAt
    const n = Math.min(Math.max(size|0,1), 50), x = sess(); if (!x) return {code:'NO_AUTH'};
    try {
      const cons = [F.where('status','==',status), F.orderBy('createdAt'), F.orderBy(F.documentId())];
      if (after) cons.push(F.startAfter(after.createdAt, after.id));
      const q = await F.getDocsFromServer(F.query(F.collection(db,'mpnRequests'), ...cons, F.limit(n))); if (!live(x)) return {code:'STALE'};
      const rows = q.docs.map(x => { const d = x.data(); return {id:x.id, rid:d.rid, rev:d.rev, status:d.status, createdAt:d.createdAt,
        name:d.name, upt:d.upt, uptOther:d.uptOther, uptSrc:d.uptSrc, services:d.services}; });   // hanya admin (rules list)
      return {code:'OK', rows, more:rows.length === n, cursor:rows.length ? {id:rows[rows.length-1].id, createdAt:rows[rows.length-1].createdAt} : null};
    } catch (e) { return live(x) ? {code: denied(e) ? 'DENIED' : 'ERROR'} : {code:'STALE'}; }
  }
  async function decide(uid, shownRev, shownRid, to, extra) {
    const x = sess(); if (!x) return {code:'NO_AUTH'};
    try {
      const out = await F.runTransaction(db, async t => { if (!live(x)) return {code:'STALE'};   // r3-2: penjaga awal callback (juga tiap percobaan ulang), sebelum t.get apa pun
        const s = await t.get(ref(uid)); if (!live(x)) return {code:'STALE'}; if (!s.exists()) return {code:'NONE'};
        const d = s.data();
        if (d.rid !== shownRid || d.rev !== shownRev) return {code:'STALE', ...receipt(d)};
        if (to === 'converted' && d.status === 'converted') return d.ckey === extra.ckey ? {code:'REPLAY', ...receipt(d), pid:d.pid} : {code:'CLOSED', ...receipt(d)};
        if (d.status === to) return {code:'REPLAY', ...receipt(d)};
        const ts = F.serverTimestamp(), upd = {status:to, drev:d.rev, decidedAt:ts, updatedAt:ts};
        if (to === 'rejected') { if (!REASONS.includes(extra.reason)) return {code:'INVALID'}; upd.reason = extra.reason; }
        if (to === 'closed') { if (!['pending','reviewing'].includes(d.status)) return {code:'INVALID', ...receipt(d)}; upd.reason = 'inactive_90d'; }   // RC-FINAL r1: penutupan tidak aktif 90 hari (rules menegakkan umur ≥90 hari sejak updatedAt)
        if (to === 'converted') {
          if (d.status !== 'reviewing' || d.upt === 'OTHER') return {code:'INVALID', ...receipt(d)};
          const ck = String(extra.ckey||''); if (!new RegExp('^' + d.upt + '__[a-z0-9-]{2,80}$').test(ck)) return {code:'INVALID'};
          const kref = F.doc(db,'mpnKeys',ck), ks = await t.get(kref); if (!live(x)) return {code:'STALE'};   // r3-1: cek sesudah baca kedua, sebelum tulis apa pun
          if (ks.exists()) return {code:'DUPLICATE_KEY'};
          const pid = 'mpnr_' + uid + '_' + d.rid;
          t.set(F.doc(db,'partners',pid), {name:d.name, area:UPT_NAME[d.upt], services:d.services, sourceUrl:'https://osc-crew.com/portal/mpn.html', status:'prospect', verifiedChannel:false, note:'mpn-intake:' + d.rid + ':' + ck + ':belum-diverifikasi', createdAt:ts, updatedAt:ts});
          t.set(kref, {uid, rid:d.rid, pid, createdAt:ts});
          Object.assign(upd, {ckey:ck, pid});
        }
        t.update(ref(uid), upd);
        return {code:'DECIDED', rid:d.rid, rev:d.rev, status:to, pid:upd.pid};
      });
      return live(x) ? out : {code:'STALE'};   // hasil untuk sesi lama tidak dilaporkan sebagai sukses
    } catch (e) { return live(x) ? wfail(e) : {code:'STALE'}; }
  }
  return {reapply, submit, revise, withdraw, mine, counts, page,
    review:(uid,rev,rid) => decide(uid,rev,rid,'reviewing',{}),
    reject:(uid,rev,rid,reason) => decide(uid,rev,rid,'rejected',{reason}),
    convert:(uid,rev,rid,ckey) => decide(uid,rev,rid,'converted',{ckey}),
    close:(uid,rev,rid) => decide(uid,rev,rid,'closed',{})};
}
export {UPT_NAME, makeMpnApi, fingerprint, canon, SVC, REASONS, STATUSES};
