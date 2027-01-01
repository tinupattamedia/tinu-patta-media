// CERT-PORTAL-FLOW-01 B1 r2: boot PRODUKSI halaman pemohon. Konfigurasi web publik & versi SDK CDN = persis halaman live /portal/ (proyek osc-portal-d2f7b).
// Tanpa sakelar emulator. Hanya berarti setelah rules r6 dipublish (B2); sebelum itu halaman tidak boleh dirilis.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
import * as A from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import * as F from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";
import { wireTrainAuth, loadGeo } from "./portal-wire-train.mjs";
import H from "./portal-intent.mjs";   // B1 r2: ESM build-time terpin, tanpa eval
const app = initializeApp({apiKey:"AIzaSyDaAcIrOl57jqGIx5muo9-Vs6UMv2a5VKE",authDomain:"osc-portal-d2f7b.firebaseapp.com",projectId:"osc-portal-d2f7b",storageBucket:"osc-portal-d2f7b.firebasestorage.app",messagingSenderId:"1082443960918",appId:"1:1082443960918:web:0b37872d2a3244e49361f7"});
const UI = window.OSCTrainUI, D = window.OSCTrainData, f = (u, o) => fetch(u, o);
if (UI && D) {
  loadGeo({ fetchFn: f, base: '/data/geo/', UI });
  window.OSCIntent = H; wireTrainAuth({ A, F, auth: A.getAuth(app), db: F.getFirestore(app), D, H, UI });   // impor gagal = modul tidak jalan = tanpa sesi (fail-closed)
}
