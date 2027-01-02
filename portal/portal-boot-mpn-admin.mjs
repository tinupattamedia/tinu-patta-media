// MPN-ADMIN-WIRE-01 r0: boot PRODUKSI antrean admin MPN (mpn-admin.html), pola = portal-boot-mpn.mjs r4c. Konfigurasi web publik & versi SDK CDN = persis boot diklat (proyek osc-portal-d2f7b).
// Tanpa sakelar emulator. Hanya berarti setelah rules mpnRequests/mpnKeys dipublish (via laptop, dual GO); sebelum itu halaman tidak boleh dirilis.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import * as F from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";
import * as M from "./mpn-intake.mjs";
import { wireMpnAuth } from "./portal-wire-mpn.mjs";
import * as RT from "./mpn-rights-admin.js";   // RC-FINAL r1: panel hak (modul r2, bare import dipetakan importmap ke CDN 13.3.0)
const app = initializeApp({apiKey:"AIzaSyDaAcIrOl57jqGIx5muo9-Vs6UMv2a5VKE",authDomain:"osc-portal-d2f7b.firebaseapp.com",projectId:"osc-portal-d2f7b",storageBucket:"osc-portal-d2f7b.firebasestorage.app",messagingSenderId:"1082443960918",appId:"1:1082443960918:web:0b37872d2a3244e49361f7"});
const fw = f => () => { const u = window.OSCMpnAdminUI; if (u && typeof u[f] === 'function') u[f](); };
const UI = { reload: fw('reload'), suspend: fw('suspend'), resume: fw('resume') };   // r4c: suspend/resume saat token tertunda
const W = wireMpnAuth({ A, F, auth: A.getAuth(app), db: F.getFirestore(app), M, UI });   // impor gagal = modul tidak jalan = tanpa sesi (fail-closed)
const a = W.api; window.OSC_MPN_ADMIN = Object.freeze({ counts: a.counts, page: a.page, review: a.review, reject: a.reject, convert: a.convert, close: a.close });   // hanya fungsi admin; peran ditegakkan rules (DENIED = kill)
const DB = F.getFirestore(app);
// RC-FINAL r1: penjaga sesi panel hak = pengguna terverifikasi sama + generasi sama dengan saat aksi dimulai (peran ditegakkan rules)
const rsess = () => { const u0 = W.me(), g0 = W.gen(); return () => !!(u0 && W.verified() === true && W.me() && W.me().uid === u0.uid && W.gen() === g0); };
window.OSC_MPN_RIGHTS = Object.freeze({ newCaseId: RT.newCaseId, KINDS: RT.KINDS, REL_OK: RT.REL_OK,
  openCase: o => { const s = rsess(); return RT.openCase(DB, { ...o, session: s }); },
  advance: o => { const s = rsess(); return RT.advance(DB, { ...o, session: s }); } });
UI.reload();
