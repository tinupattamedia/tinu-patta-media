// MPN-ONBOARD-01 r4c: boot PRODUKSI halaman pemohon MPN (mpn.html). Konfigurasi web publik & versi SDK CDN = persis boot diklat (proyek osc-portal-d2f7b).
// Tanpa sakelar emulator. Hanya berarti setelah rules mpnRequests/mpnKeys dipublish (via laptop, dual GO); sebelum itu halaman tidak boleh dirilis.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import * as F from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";
import * as M from "./mpn-intake.mjs";
import { wireMpnAuth } from "./portal-wire-mpn.mjs";
const app = initializeApp({apiKey:"AIzaSyDaAcIrOl57jqGIx5muo9-Vs6UMv2a5VKE",authDomain:"osc-portal-d2f7b.firebaseapp.com",projectId:"osc-portal-d2f7b",storageBucket:"osc-portal-d2f7b.firebasestorage.app",messagingSenderId:"1082443960918",appId:"1:1082443960918:web:0b37872d2a3244e49361f7"});
const fw = f => () => { const u = window.OSCMpnUI; if (u && typeof u[f] === 'function') u[f](); };
const UI = { reload: fw('reload'), suspend: fw('suspend'), resume: fw('resume') };   // r4c: suspend/resume saat token tertunda
const W = wireMpnAuth({ A, F, auth: A.getAuth(app), db: F.getFirestore(app), M, UI });   // impor gagal = modul tidak jalan = tanpa sesi (fail-closed)
window.OSC_MPN = Object.freeze(Object.assign({}, W.api, { me: W.me }));
UI.reload();
