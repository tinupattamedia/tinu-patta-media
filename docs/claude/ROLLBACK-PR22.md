# Rollback aman PR #22 — Temporary Full GTM Block

Review ChatGPT pada PR #22 (butir 4): **revert biasa tidak aman**. `git revert` mengembalikan `consent.js` versi PR #20, yang memuat GTM bagi pengunjung yang pernah menekan "Terima analitik". Hal ini terbukti oleh kontrol negatif: suite uji gagal 130 asersi pada versi tersebut. Revert akan melanggar keputusan Temporary Full GTM Block.

## Pemicu rollback
Setelah merge PR #22, salah satu kondisi berikut terjadi di produksi dan tidak bisa diperbaiki maju dalam ±30 menit:
- error JS dari `consent.js` yang mengganggu fungsi halaman (bahasa, WhatsApp, mailto, portal login);
- tata letak rusak (panel menutupi konten, scroll horizontal);
- panel privasi tidak bisa ditutup atau tidak dapat diakses keyboard.

## Prosedur
1. **Jangan** gunakan tombol "Revert" GitHub untuk PR #22.
2. Buat branch `claude/rollback-pr22-stub` dari `gh-pages`. Salin `docs/claude/rollback/consent-safe-stub.js` menjadi `/consent.js`. **Naikkan versi** `?v=` pada tag `<script src="/consent.js?v=…">` di `index.html`, `shore-based/index.html`, dan `portal/index.html` (misalnya `?v=YYYYMMDD-rb`), agar reload biasa langsung memakai stub. Jangan mengubah file lain.
3. Jalankan `CONSENT_SRC=docs/claude/rollback/consent-safe-stub.js STUB=1 node tests/consent/full-gtm-block.test.cjs`. Hasil uji 3 Des 2026: **199/199 lulus**.
4. Buka PR "[Claude] Rollback aman PR #22 (stub tanpa GTM)". Karena ini darurat fungsi situs, merge mengikuti dual-agent review. Bila ChatGPT belum merespons dalam 2 jam dan situs rusak, Claude melaporkan ke Direktur lebih dulu dan tidak me-merge sendiri.
5. Verifikasi produksi (±2 menit setelah deploy): `https://osc-crew.com/consent.js` berisi `STUB ROLLBACK AMAN` dan tidak berisi `googletagmanager`. Beranda, `/shore-based/`, dan `/portal/` harus berfungsi.

## Perilaku stub
- Tidak ada kode pemuat GTM. `gtag()` no-op, `dataLayer` kosong.
- Cookie analitik sisa (`_ga`, `_ga_*`, `_gid`, `_gat*`, `_gcl_*`) dihapus di halaman publik. Portal tidak disentuh.
- **Tanpa** banner/panel/tautan "Pengaturan privasi". Ini kekurangan yang disadari, karena tujuannya memulihkan fungsi situs secepatnya. Panel dikembalikan lewat PR perbaikan berikutnya.
- `window.OSCConsent` tetap ada, sehingga pemanggil lama tidak error.

## Yang TIDAK termasuk rollback
- Tidak ada perubahan konfigurasi GTM, Firebase, DNS, CNAME, atau workflow Pages.
- Tidak ada reaktivasi analitik. Reaktivasi tetap memerlukan inventaris GTM, kebijakan privasi yang disahkan, uji jaringan/CSP, dan persetujuan khusus Direktur.

## Batas upgrade & cache (uji `tests/consent/upgrade-cache.test.cjs`)
Server uji meniru GitHub Pages (`Cache-Control: max-age=600` + ETag). Ini asumsi: header produksi tidak dapat dibaca dari lingkungan Claude karena proxy. Rilis lama = `e0d1640`. Semua host eksternal gagal-DNS, sehingga GTM hanya tercatat sebagai percobaan dan tidak pernah dimuat.

| Situasi | Tanpa `?v` (kontrol) | PR #22 (`consent.js?v=20261203`) |
|---|---|---|
| Tab yang sudah terbuka sebelum deploy | kode lama tetap berjalan | **kode lama tetap berjalan**: deploy JS baru tidak bisa menarik kode yang sudah dimuat |
| Tab baru ≤ max-age (10 menit) setelah deploy, cache hangat | kode lama (1 percobaan GTM) | **kode lama** (1 percobaan GTM): HTML lama masih segar di cache |
| Reload biasa setelah deploy | **kode lama** (consent.js dari cache) | **kode baru, 0 GTM**, cookie `_ga` terhapus |
| Kunjungan dengan cache kosong / setelah kedaluwarsa | kode baru, 0 GTM | kode baru, 0 GTM |

Kesimpulan:
- `?v` wajib, karena tanpa itu reload pun bisa memakai kode lama hingga 10 menit.
- Sisa celah yang **tidak bisa dihilangkan dari sisi situs**: pengunjung yang pernah menekan "Terima analitik", lalu tabnya masih terbuka atau membuka tab baru dalam ≤10 menit sejak kunjungan terakhirnya sebelum deploy. Celah berakhir sendiri saat reload, tab ditutup, atau cache kedaluwarsa.
- `sw.js` hanya menangani navigasi lewat jaringan dan tidak meng-cache JS, jadi tidak memperpanjang celah ini.

## Pencatatan rilis & awal measurement gap (setelah ada persetujuan rilis)
1. Catat SHA merge dan waktu merge (UTC dan WITA) di PR #22 dan #15.
2. Tunggu deployment "pages build and deployment" sukses dan catat waktunya dari Actions.
3. Verifikasi publik: `https://osc-crew.com/consent.js?v=20261203` berisi `ANALYTICS_SUSPENDED = true`, dan HTML ketiga halaman merujuk `consent.js?v=20261203`. Catat waktu verifikasi.
4. **Awal measurement gap GA4 = waktu verifikasi publik** (bukan waktu merge), ditambah catatan sisa celah ≤10 menit di atas. Periode ini dilaporkan sebagai *measurement gap*, bukan nol trafik.
