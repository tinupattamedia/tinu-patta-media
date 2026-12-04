# Rollback aman, risiko residual & pencatatan rilis — PR #22 (Temporary Full GTM Block)

Revisi 3–4 Des 2026 atas review ChatGPT 7374001755, 7378905031 (F01–F08) dan 7388093276 (F09–F14). Seluruh uji memakai data sintetis tanpa GTM asli.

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

Pemeriksa bersifat **fail-closed** (F09–F11). Pemeriksaan gagal bila:
- Playwright atau browser tidak tersedia, atau bukti jaringan salah satu halaman tidak lengkap;
- respons bukan HTTP 200, ada redirect, atau origin respons tidak sama persis;
- Content-Type tidak sesuai;
- SHA-256 HTML/JS (termasuk `/consent.js` tanpa versi) tidak cocok dengan manifest rilis yang disetujui `docs/claude/release/manifest-<versi>.json`;
- `window.OSCConsent.suspended !== true` di salah satu dari 3 halaman (stub juga wajib `true`);
- ada error JS.

Service worker diblokir pada pemeriksa. Batasannya: pemeriksa tidak mewakili pengunjung yang SW lamanya sudah terpasang, tetapi `sw.js` produksi hanya meneruskan navigasi ke jaringan. Kontrol negatif sintetis untuk setiap jalur gagal: `tests/consent/prod-check.negative.test.cjs`.

Bila pemicu darurat gagal: anggap blokir tidak berlaku dan **laporkan ke Direktur serta ChatGPT**. Kegagalan pemicu darurat **bukan izin otomatis** untuk deploy rollback. Stub (§3) disiapkan sebagai PR dan di-merge hanya melalui jalur persetujuan yang berlaku.

## 3. Prosedur rollback (stub aman)
1. **Jangan** gunakan tombol "Revert" GitHub untuk PR #22.
2. Branch `claude/rollback-pr22-stub` dari `gh-pages`: salin `docs/claude/rollback/consent-safe-stub.js` menjadi `/consent.js`. Naikkan versi `?v=` di `index.html`, `shore-based/index.html`, dan `portal/index.html` (misalnya `?v=YYYYMMDD-rb`). Jangan mengubah file lain.
3. Uji:
   - `CONSENT_SRC=docs/claude/rollback/consent-safe-stub.js STUB=1 node tests/consent/full-gtm-block.test.cjs` (199/199 pada 3 Des)
   - `node tests/consent/upgrade-cache.test.cjs` bagian C (rollback dari rilis PR #22 → stub + `?v` baru, 3 halaman: reload memuat stub, HTML merujuk versi baru, 0 GTM)
4. PR "[Claude] Rollback aman PR #22 (stub tanpa GTM)" mengikuti dual-agent review. Bila ChatGPT belum merespons dalam 2 jam dan situs rusak, laporkan ke Direktur. Claude tidak me-merge sendiri.
5. Sertakan manifest rollback dalam PR yang sama: `node tests/consent/make-manifest.cjs 20261203-rb` → `docs/claude/release/manifest-20261203-rb.json`. Kontrol positif stub di `prod-check.negative.test.cjs` membuktikan stub + manifestnya lolos mode rilis.
6. Setelah deploy: jalankan pemicu darurat dengan `expect_release=20261203-rb`. Ketiga halaman harus berfungsi.

Perilaku stub:
- tanpa kode pemuat GTM, `gtag()` no-op;
- cookie analitik sisa dihapus di halaman publik;
- **tanpa** panel/tautan "Pengaturan privasi" (kekurangan yang disadari: pengunjung tidak melihat informasi penangguhan analitik sampai panel dikembalikan lewat PR berikutnya);
- **tidak** menghentikan kode lama di tab yang sudah terbuka (batas yang sama seperti §4);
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
| Back/forward setelah deploy, **cache HTTP belum diperbarui** oleh kunjungan lain | **Temuan F13:** tanpa bfcache pun, navigasi riwayat memakai cache "prefer cache" yang mengabaikan `max-age`. Akibatnya HTML **dan** `consent.js` lama dari cache **dijalankan ulang** → kode lama, 1 percobaan GTM (Chromium headless) | `bfcache-probe` skenario OSC |
| Back/forward setelah deploy, cache sudah diperbarui (tab lain telah reload) | dimuat ulang → kode baru, 0 GTM | `upgrade-cache` B |
| bfcache sungguhan (`pageshow.persisted === true`) | **BELUM TERVERIFIKASI** di Chromium headless lokal: halaman trivial pun tidak dipulihkan. Probe di CI mencoba Chromium/Firefox/WebKit headless dan Chromium/Firefox headed (Xvfb); hasil per browser ada di artefak `consent-evidence-bfcache`. Bila bfcache aktif, JS lama ikut dipulihkan, dengan kelas risiko yang sama seperti tab lama. | `bfcache-probe` |
| Cache kosong (kunjungan pertama) | kode baru, 0 GTM | `upgrade-cache` B |

`sw.js` hanya menangani navigasi lewat jaringan dan tidak meng-cache JS. Header cache produksi yang sebenarnya dicatat oleh langkah *Produksi read-only* di CI (`evidence/prod-check.json`), karena lingkungan Claude tidak bisa mengakses osc-crew.com.

**Siapa yang terdampak residual:** hanya pengunjung yang dulu memilih "Terima analitik" (Consent Mode PR #20, tayang sejak 2 Des 2026 ±06.45 WITA) dan:
- masih punya tab situs yang terbuka sejak sebelum rilis, atau
- kembali ke halaman lama lewat Back/Forward (bfcache, **atau cache HTTP riwayat** selama entri cache lama masih ada di browser), atau
- membuka tab baru ≤10 menit sejak kunjungan terakhirnya sebelum rilis.

**Tidak ada batas waktu terjamin** untuk berakhirnya residual ini (F12). Residual berakhir per pengunjung saat tab ditutup, halaman di-reload, atau cache riwayat browser tergantikan.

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

Usulan Claude: **M1** sebagai dasar. M1 berarti menerima risiko residual, sehingga **memerlukan keputusan khusus Direktur** dan tidak boleh diasumsikan. **M2 hanya evaluasi** setelah inventaris container GTM tersedia, bukan perubahan konfigurasi. Setiap perubahan GTM/GA4 (M2–M4) memerlukan keputusan Direktur tersendiri.

## 6. Pencatatan rilis & measurement gap (F08)
Catat empat waktu terpisah (UTC dan WITA) di PR #22 dan #15:
1. **T_merge**: SHA dan waktu merge.
2. **T_deploy**: waktu run "pages build and deployment" sukses (Actions).
3. **T_verify**: waktu pemicu darurat (`expect_release=20261203`) **lulus** pada produksi. Ini verifikasi publik independen dari CI dan artefak `prod-check.json`.
4. **Checkpoint administratif** = T_verify + 24 jam: tinjauan pertama data GA4 yang masih masuk dari tab lama atau riwayat. Ini **bukan** akhir risiko residual. Tab lama dan cache riwayat tidak punya batas waktu terjamin (§4).

**Measurement gap GA4** berlaku sejak T_deploy hingga **reaktivasi resmi** (keputusan Direktur). Selama gap, hit GA4 yang masih muncul berasal dari residual kode lama, bersifat parsial, dan tidak representatif. Gap berarti tidak ada pengukuran GA4 OSC yang andal, **bukan nol pengunjung**. Indikator sementara: Search Console dan register RFQ.
