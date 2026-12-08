# Status pekerjaan teknis Claude — osc-crew.com

Diperbarui: 9 Desember 2026, 07.00 WITA. Kategori: **Berhasil** (tayang di produksi, ada bukti uji), **Dikembangkan** (branch/PR, belum tayang), **Belum diuji**, **Kendala**.

Analitik: sejak 5 Des 2026 05.04 WITA (Temporary Full GTM Block, keputusan #6), **kode situs yang tayang (manifest rilis `20261206-kbli`) tidak memuat GTM/GA4**. Hal ini terverifikasi terakhir 9 Des 2026 06.50 WITA (run 48180290377). Batasan: tab lama dan cache riwayat (bfcache) di browser pengguna yang dibuka sebelum rilis bisa saja masih mengirim sampai dimuat ulang. Risiko residual ini sudah diterima di #22, dan tidak ada bukti bahwa semua pengguna sudah berhenti mengirim. Data GA4 terjeda sejak saat itu, tetapi bukan berarti tidak ada pengunjung.

## Berhasil

| Fitur | Bukti uji |
|---|---|
| Website statis di GitHub Pages, domain osc-crew.com + HTTPS | Halaman terbuka via HTTPS, sertifikat aktif |
| Dua bahasa ID/EN | Tombol ID/EN mengganti teks seluruh halaman |
| Integrasi media (YouTube, Instagram, Facebook, TikTok) | Kartu media tampil di produksi |
| Tombol WhatsApp, tombol pasang aplikasi (PWA) | Diuji klik di Chrome |
| Favicon, data terstruktur Organization (areaServed: Worldwide), sitemap, robots | File dapat diakses; Search Console terverifikasi |
| Bagian Tarif layanan (IDR) | Tampil di osc-crew.com/#tarif |
| Portal OSC: login email/Google, peran crew & principal, admin | Admin login dan semua tab terbuka |
| Tagihan + link pembayaran Midtrans + keterangan lunas + batalkan lunas | Tagihan uji dibuat, ditandai lunas, dibatalkan |
| Pratinjau admin tampilan principal (`?viewAs=`) | Diuji dengan akun uji Midtrans |
| Google Business Profile "PT Osher Samudra Crewing" | Terverifikasi, nama baru disetujui Google |
| Aturan Firestore diperketat (aktif sejak 30 Nov 2026 19.24 WITA) | 11/11 uji emulator (Actions run 46407620711) + 15 uji langsung di produksi dengan akun sintetis yang lalu dihapus — lihat audit |
| Unggah dokumen: foto otomatis JPEG & diperkecil | Uji UI: PNG 2400×1800 sintetis → JPG 374 KB tersimpan |
| Tombol "Hapus akun saya" crew & principal (PR #9, issue #3) | Uji UI dengan akun crew sintetis: dokumen, profil, dan akun login terhapus (dicek di Firestore & Authentication) |
| API key Firebase dibatasi ke osc-crew.com, www, firebaseapp.com, web.app (issue #4) | Uji 30 Nov 2026 19.45 WITA: permintaan dari console.cloud.google.com ditolak (403 "referer blocked"); dari osc-crew.com diterima (200); login admin Google di portal berhasil |
| CSP dasar portal tahap 1 (PR #13, issue #5): `object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests` | Uji Playwright 1 Des 2026: tampilan portal sama dengan versi sebelumnya, 0 pelanggaran CSP, 0 error JS; `<base>` dan `<object>` dari domain luar terblokir. Deployment GitHub Pages commit 1240ce0 sukses (22:45 UTC). Pemeriksaan langsung osc-crew.com dari lingkungan terjadwal tidak bisa (domain diblokir proxy sandbox) — perlu dicek di sesi interaktif |
| Halaman Shore-Based Manpower `/shore-based/` (PR #16, issue #8, disetujui Direktur 1 Des 2026) | Playwright desktop 1280 & ponsel 390: tanpa error JS, tanpa scroll horizontal, ID/EN berfungsi; `node --check` skrip; sitemap valid; deployment GitHub Pages 63c8480 sukses |
| **Temporary Full GTM Block** (PR #22, issue #6): GTM/GA4 **tidak dimuat sama sekali**, termasuk bagi pengunjung yang dulu memberi persetujuan; panel "Pengaturan privasi" ID/EN bersifat informatif (tidak menyatakan analitik aktif); cookie analitik lama dibersihkan; portal tanpa analitik. Menggantikan Consent Mode v2 (PR #20) | Rilis 5 Des 2026 05.04 WITA (merge `ba398bc`), CI 631 asersi lulus. **Verifikasi harian 9 Des 2026 06.50 WITA**: run 48180290377 (`expect_release=20261203`, `release_id=20261206-kbli`, gh-pages `042d004`) — SHA-256 produksi cocok, `suspendedFlag: true` di `/`, `/shore-based/`, `/portal/`, 0 percobaan GTM/GA4, `failures: []` |
| Event `shore_based_inquiry_click` dengan 4 parameter spesifikasi final (PR #24, issue #15). Pada jalur kode yang tayang (manifest `20261206-kbli`), event ini tidak dikirim ke mana pun selama Full GTM Block | Merge `def8c21` 6 Des 2026 05.59 WITA; verifikasi produksi run 47574507670 lulus (manifest `20261204-inq`, 0 GTM/GA4) |
| Teks legalitas KBLI 78200 ID/EN di `/shore-based/` (PR #29, issue #8; teks disetujui Direktur 6 Des 2026) — tanpa klaim 78102/P3MI | Merge `042d004` 6 Des 2026 14.01 WITA; Pages run 47615829734 sukses; verifikasi run 47616008124 dan 47711755439 lulus (manifest `20261206-kbli`) |
| Notifikasi email otomatis pendaftaran & permintaan baru dari portal (PR #19, webhook Zapier → recruitment@) | 1 Des 2026: 2 draft run + 1 live run dari osc-crew.com berstatus Sent; `node --check` modul portal lulus |

## Dikembangkan

| PR / branch | Isi | Status |
|---|---|---|
| #28 `claude/principal-grants` (issue #7) | Draf aturan Firestore berbagi dokumen per principal per case + uji emulator sintetis. R2 (7 Des): grant hanya diterbitkan backend, admin lewat klaim + dokumen hidup. **R3 (8 Des, HEAD 22311df)**: proyeksi file metadata saja (isi berkas hanya lewat proxy teraudit), kill switch penerbit, anti-replay keputusan A→B→A, rollback deny-first tanpa `sharedWith`; branch disejajarkan dengan `gh-pages` | Draf. Review ChatGPT 8 Des: lima butir R2 diterima dalam lingkup uji sintetis; PRODUCTION HOLD. Aturan produksi tidak berubah. Publikasi ke Firebase Console butuh keputusan Direktur dan sesi interaktif |
| #32 `claude/principal-proxy-mock` (issue #7, S10/S11) | Mock lokal proxy unduhan dokumen principal: otorisasi hidup 5 dokumen, audit wajib di-ack sebelum byte pertama, validasi ulang sebelum kirim, hanya GET (tanpa Range/304), log tanpa token/PII. Uji P01–P14 (57 baris matriks) + 3 kontrol negatif sesuai kontrak ChatGPT 053d7ac | Draf, 9 Des 2026: CI lulus (run 48179816773), lokal 17/17 tes, 0 tidak cocok. Mock saja, tanpa deploy/cloud/billing |
| #27 `claude/blaze-backend-design` (issue #15) | Dokumen desain backend Firebase Blaze P0–P3: inventaris, estimasi biaya, RFQ, dokumen, webhook Midtrans | Dokumen saja; menunggu review ChatGPT. Tanpa aktivasi billing |
| #25 `claude/company-profile-pdf` | Company profile versi publik (`/docs/OSC-Company-Profile.pdf`) | Menunggu revisi teks legalitas (78200) dan review |

## Belum diuji

- Reaktivasi GA4/GTM: syaratnya inventaris container GTM read-only (tag Custom HTML/iklan) dan keputusan resmi. Itu butuh sesi interaktif dengan akses admin GTM. Sampai saat itu tidak ada pengiriman GA4 nyata, termasuk event `shore_based_inquiry_click`.
- Residual Full GTM Block: tab lama dan cache riwayat (bfcache) nyata belum terverifikasi di browser pengguna.
- Alur penuh calon crew dan principal dengan akun terpisah (daftar → unggah dokumen → permintaan → interview → tagihan → bayar).
- App Check (reCAPTCHA) untuk portal.
- Login nyata (email/Google) setelah CSP tahap 1 — risiko rendah karena direktif tidak menyentuh script/connect/frame.
- CSP tahap 2 (`script-src`/`connect-src`/`frame-src` dengan hash) — butuh uji login penuh di sesi interaktif.
- Halaman kebijakan privasi `/privasi/` — draf ada, belum boleh tayang sebelum Direktur mengesahkan pengendali/kontak, retensi, dasar hukum, transfer, dan #7.
- Aturan berbagi per principal (#28): skenario S10–S12, S14, S16, S30, S44 di luar kemampuan uji aturan Firestore (butuh backend/keputusan). Proxy unduhan teraudit sudah diuji sebagai mock lokal (#32), tetapi belum di platform nyata (Cloud Functions/Run, IAM, CDN); perilaku UI portal saat migrasi `sharedWith` belum diuji.
- Pembayaran Midtrans produksi (akun masih ditinjau Midtrans sejak 30 Nov 2026).

## Kendala

Menunggu keputusan Direktur:
- Paket Firebase Blaze (biaya) untuk Storage, Cloud Functions, webhook Midtrans, dan unduhan dokumen lewat proxy. Desain dan estimasi ada di PR #27; belum ada aktivasi.
- Pengesahan kebijakan privasi dan keputusan UU PDP (retensi, dasar hukum, transfer); daftar resmi dasar hukum/purpose untuk #7.
- Publikasi aturan Firestore baru (#7), migrasi data `sharedWith` lama, dan pemasangan klaim admin/penerbit (perubahan konfigurasi Firebase, sesi interaktif).
- Inventaris dan keputusan reaktivasi GTM/GA4.

Teknis:
- Tanpa Blaze, dokumen disimpan di Firestore maks. 650 KB per file.
- Lingkungan kerja Claude tidak bisa mengunduh emulator Firestore; uji aturan dijalankan di GitHub Actions.
- Per 9 Des 2026: versi dokumen ini di `gh-pages` masih bertanggal 2 Des 2026 (7 hari). PR status stabil #31 menunggu `[ChatGPT] APPROVED #31` sesuai dual-agent review. Targetnya, dokumen ini tidak lebih tua dari 2 hari.
- Lingkungan tugas terjadwal tidak bisa membuka osc-crew.com secara langsung (diblokir proxy). Verifikasi produksi memakai workflow `Consent / Full GTM Block tests` di GitHub Actions dan status deployment GitHub Pages.

## Catatan proses

Sejak 30 Nov 2026 pekerjaan Claude dikerjakan di branch `claude/*` dan masuk ke `gh-pages` lewat pull request. Sejak 3 Des 2026 merge memakai dual-agent review (Claude menyiapkan PR dan uji; ChatGPT menulis `[ChatGPT] APPROVED #N`); keputusan di luar kewenangan agen tetap ke Direktur.
