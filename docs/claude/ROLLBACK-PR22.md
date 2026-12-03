# Rollback aman, risiko residual & pencatatan rilis — PR #22 (Temporary Full GTM Block)

Revisi 3 Des 2026 atas review ChatGPT 7374001755 dan 7378905031 (F01–F08). Seluruh uji memakai data sintetis tanpa GTM asli.

## 1. Mengapa bukan revert biasa
`git revert` mengembalikan `consent.js` PR #20, yang memuat GTM bagi pengunjung yang pernah menekan "Terima analitik". Kontrol negatif membuktikannya: suite utama gagal 130 asersi pada versi tersebut. Revert akan melanggar keputusan Temporary Full GTM Block.

## 2. Pemicu
**Pemicu rollback fungsi** (setelah rilis, bila tidak bisa diperbaiki maju dalam ±30 menit):
- error JS dari `consent.js` yang mengganggu bahasa, WhatsApp, mailto, atau login portal;
- tata letak rusak (panel menutupi konten, scroll horizontal);
- panel privasi tidak bisa ditutup atau tidak dapat diakses keyboard.

**Pemicu darurat GTM/GA4** (F05): workflow *Consent / Full GTM Block tests* → *Run workflow* dengan `expect_release` = versi `?v` yang dirilis. Langkah *Produksi read-only* (`tests/consent/prod-check.cjs`, `EXPECT=release`) gagal bila:
- HTML salah satu dari 3 halaman tidak merujuk `/consent.js?v=<versi>` atau menyebut `googletagmanager.com`;
- `consent.js` / `consent.js?v=<versi>` produksi bukan versi blokir atau stub;
- browser pemeriksa (dengan persetujuan "granted" lama, kasus terburuk) mencoba menghubungi googletagmanager/google-analytics/analytics.google/doubleclick. Percobaan ini diblokir oleh pemeriksa sebelum keluar.

Bila pemicu darurat gagal: anggap blokir tidak berlaku. Pasang stub (§3) **dan** laporkan ke Direktur dalam satu pesan.

## 3. Prosedur rollback (stub aman)
1. **Jangan** gunakan tombol "Revert" GitHub untuk PR #22.
2. Branch `claude/rollback-pr22-stub` dari `gh-pages`: salin `docs/claude/rollback/consent-safe-stub.js` menjadi `/consent.js`. Naikkan versi `?v=` di `index.html`, `shore-based/index.html`, dan `portal/index.html` (misalnya `?v=YYYYMMDD-rb`). Jangan mengubah file lain.
3. Uji:
   - `CONSENT_SRC=docs/claude/rollback/consent-safe-stub.js STUB=1 node tests/consent/full-gtm-block.test.cjs` (199/199 pada 3 Des)
   - `node tests/consent/upgrade-cache.test.cjs` bagian C (rollback dari rilis PR #22 → stub + `?v` baru, 3 halaman: reload memuat stub, HTML merujuk versi baru, 0 GTM)
4. PR "[Claude] Rollback aman PR #22 (stub tanpa GTM)" mengikuti dual-agent review. Bila ChatGPT belum merespons dalam 2 jam dan situs rusak, laporkan ke Direktur. Claude tidak me-merge sendiri.
5. Setelah deploy: jalankan pemicu darurat dengan `expect_release` = versi rollback (misalnya `20261203-rb`). Stub lolos pemeriksaan versi, dan ketiga halaman harus berfungsi.

Perilaku stub:
- tanpa kode pemuat GTM, `gtag()` no-op;
- cookie analitik sisa dihapus di halaman publik;
- **tanpa** panel "Pengaturan privasi" (kekurangan yang disadari);
- `window.OSCConsent` tetap ada.

Rollback **tidak** mengubah GTM, Firebase, DNS, CNAME, atau workflow Pages, dan **tidak** mengaktifkan kembali analitik.

## 4. Batas upgrade, cache & tab lama (F01–F04)
**Koreksi atas versi sebelumnya:** `max-age=600` **bukan** batas waktu berjalannya kode lama. Cache hanya menentukan *file mana yang diambil saat halaman dimuat*. JavaScript yang **sudah dimuat** di tab yang terbuka terus berjalan sampai tab di-reload, dinavigasi ulang tanpa bfcache, atau ditutup, berapa pun lamanya. Kedaluwarsa cache tidak menghentikannya.

Bukti uji (server meniru GitHub Pages `max-age=600` + ETag; rilis lama = `e0d1640`):

| Situasi | Hasil | Uji |
|---|---|---|
| Tab rilis lama yang tetap terbuka, **> 600 detik** setelah deploy (GTM tiruan) | kode lama **terus mengirim beacon** periodik dan event interaksi (klik bahasa) | `old-tab-longrun` (F03) |
| Tab baru ≤ 600 detik setelah kunjungan terakhir sebelum deploy (cache hangat) | HTML lama dari cache → kode lama (1 percobaan GTM) di `/` dan `/shore-based/`; portal tetap 0 | `upgrade-cache` B |
| Tab baru setelah cache **benar-benar kedaluwarsa** (revalidasi ETag, bukan cache kosong) | kode baru, 0 GTM | `old-tab-longrun` (F03) |
| Reload biasa setelah deploy, 3 halaman | kode baru (berkat `?v`), 0 GTM; tanpa `?v` kode lama tetap dipakai | `upgrade-cache` A, B |
| Tab lama di-reload | kode baru; beacon berhenti (0 dalam 65 detik) | `old-tab-longrun`, `upgrade-cache` B |
| Back/forward setelah deploy, 3 halaman | Di Chromium otomatis (Playwright) halaman **dimuat ulang** → kode baru. **bfcache tidak dapat diaktifkan di lingkungan uji** (dicoba dengan halaman trivial dan flag fitur, hasil tetap tidak dipulihkan). Di browser nyata, Back dapat memulihkan halaman lama dari bfcache beserta JS lamanya, dengan risiko yang sama seperti tab lama. | `upgrade-cache` B (keterbatasan) |
| Cache kosong (kunjungan pertama) | kode baru, 0 GTM | `upgrade-cache` B |

`sw.js` hanya menangani navigasi lewat jaringan dan tidak meng-cache JS. Header cache produksi yang sebenarnya dicatat oleh langkah *Produksi read-only* di CI (`evidence/prod-check.json`), karena lingkungan Claude tidak bisa mengakses osc-crew.com.

**Siapa yang terdampak residual:** hanya pengunjung yang dulu memilih "Terima analitik" (Consent Mode PR #20, tayang sejak 2 Des 2026 ±06.45 WITA) dan:
- masih punya tab situs yang terbuka sejak sebelum rilis, atau
- memulihkannya lewat Back/bfcache, atau
- membuka tab baru ≤10 menit sejak kunjungan terakhirnya sebelum rilis.

Pengunjung lain tidak memuat GTM sejak awal (Consent Mode default denied).

## 5. Opsi mitigasi risiko residual — untuk keputusan Direktur (F07)
Tidak ada opsi yang dapat **menghentikan skrip yang sudah dimuat** di tab pengunjung. Opsi hanya membatasi apa yang dikirim atau disimpan setelahnya.

| # | Opsi | Efek | Batasan | Perubahan konfigurasi? |
|---|---|---|---|---|
| M1 | Terima residual. Catat sebagai periode transisi (§6) dan biarkan tab lama habis secara alami | Tanpa tindakan tambahan | Residual berlangsung selama tab lama hidup | Tidak |
| M2 | GTM: publikasikan versi container yang tag GA4-nya dijeda/dihapus | Tab yang masih memakai `consent.js` lama dari cache (≤10 menit) dan **baru mengambil gtm.js** mendapat container tanpa tag GA4 (bergantung pada cache gtm.js di browser). Pada tab yang **sudah** memuat container lama, tag GA4 yang terpasang **tetap aktif** | Tidak menarik container yang sudah dimuat; butuh akses admin GTM dan inventaris dulu | **Ya**, butuh Direktur |
| M3 | GA4: filter data / pengecualian untuk periode transisi (property admin) | Hit dari tab lama tidak masuk laporan | Hit tetap diterima Google; hanya laporan yang difilter | **Ya**, butuh Direktur |
| M4 | GA4: permintaan penghapusan data untuk rentang periode transisi | Menghapus data periode itu dari GA4 | Tidak mencegah pengiriman; proses Google beberapa hari | **Ya**, butuh Direktur |
| M5 | Server-side (CSP/header) | Tidak mungkin di GitHub Pages tanpa CDN/proxy; dan tetap tidak berlaku untuk tab yang sudah terbuka | — | Ya (DNS/CDN), butuh Direktur dan biaya |

Rekomendasi Claude: **M1** sebagai dasar. **M2** dievaluasi bersama inventaris container GTM, saat akses admin GTM tersedia.

## 6. Pencatatan rilis & measurement gap (F08)
Catat empat waktu terpisah (UTC dan WITA) di PR #22 dan #15:
1. **T_merge**: SHA dan waktu merge.
2. **T_deploy**: waktu run "pages build and deployment" sukses (Actions).
3. **T_verify**: waktu pemicu darurat (`expect_release=20261203`) **lulus** pada produksi. Ini verifikasi publik independen dari CI dan artefak `prod-check.json`.
4. **Periode transisi** = T_deploy hingga T_verify + 24 jam. Pada periode ini GA4 dapat masih menerima hit dari tab lama (§4), sehingga data GA4 **parsial dan tidak representatif**. Data ini tidak boleh dibaca sebagai tren maupun sebagai nol trafik.

Sejak T_deploy (untuk muatan baru) hingga reaktivasi resmi: **measurement gap GA4**. Gap ini berarti tidak ada pengukuran GA4 OSC yang andal, bukan nol pengunjung. Indikator sementara: Search Console dan register RFQ.
