# Status pekerjaan teknis Claude — osc-crew.com

Diperbarui: 2 Desember 2026, 07.00 WITA. Kategori: **Berhasil** (ada bukti uji), **Dikembangkan**, **Belum diuji**, **Kendala**.

## Berhasil (berjalan di produksi, diuji di browser)

| Fitur | Bukti uji |
|---|---|
| Website statis di GitHub Pages, domain osc-crew.com + HTTPS | Halaman terbuka via HTTPS, sertifikat aktif |
| Dua bahasa ID/EN | Tombol ID/EN mengganti teks seluruh halaman |
| Integrasi media (YouTube, Instagram, Facebook, TikTok) | Kartu media tampil di produksi |
| Tombol WhatsApp, tombol pasang aplikasi (PWA) | Diuji klik di Chrome |
| Google Analytics 4 (tag GTM-T5CCMBXD) | Hit tercatat di laporan GA4 |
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
| Consent Mode v2 Basic (PR #20, issue #6): GTM/GA4 hanya dimuat setelah "Terima analitik"; banner ID/EN + "Pengaturan privasi" di footer; portal tanpa analitik | Playwright 2 Des 2026, desktop 1280 & ponsel 390: 72/72 uji lulus (0 permintaan GTM/GA sebelum pilihan & setelah tolak; tepat 1 GTM setelah terima dengan 4 flag default denied → analytics granted; tanpa replay event; tarik persetujuan menghapus cookie _ga dan tab lain ikut; portal 0 GTM; storage diblokir → tanpa analitik; tanpa error JS/scroll horizontal). Deployment GitHub Pages 92a9877 sukses (22:45 UTC). **Digantikan oleh Temporary Full GTM Block (PR #22) sejak 5 Des 2026** |
| **Temporary Full GTM Block** (PR #22, issue #6): GTM/GA4 tidak dimuat dalam kondisi apa pun, termasuk persetujuan lama; panel "Pengaturan privasi" ID/EN dengan teks persetujuan Direktur; `consent.js?v=20261203`; cookie analitik lama dibersihkan; portal tanpa analitik. Dual-agent review: `[ChatGPT] APPROVED #22` (komentar 7424162308) atas HEAD 0d2f2e9; otorisasi Direktur 4 Des 2026 dengan M1 diterima | CI 47180720149: 631 asersi lulus (utama 371, stub 199, upgrade/rollback 31, kontrol negatif pemeriksa 24, tab lama >600 dtk 6). **T_merge** 4 Des 21:03:38 UTC (5 Des 05:03 WITA), merge `ba398bc`; **T_deploy** 21:04:14 UTC (05:04 WITA), Pages run 47424824377; **T_verify** 21:06:02 UTC (05:06 WITA), pemicu darurat `expect_release=20261203` run 47425123148 **lulus**: SHA-256 manifest cocok, 3 halaman `suspended=true`, 0 percobaan GTM/GA4 (artefak `consent-evidence` sha256 `f1583a38…f7cbd9`). Residual M1 (tab lama, cache riwayat Back/Forward, tab baru ≤10 menit) diterima Direktur, tanpa batas waktu terjamin; bfcache nyata belum terverifikasi. **Measurement gap GA4 sejak T_deploy hingga reaktivasi resmi — bukan nol trafik**; checkpoint administratif T_verify+24 jam = 6 Des 05:06 WITA. Rollback hanya lewat stub (docs/claude/ROLLBACK-PR22.md) |

## Dikembangkan (branch `claude/technical-development`, belum di produksi)


## Belum diuji

- Alur penuh calon crew dan principal dengan akun terpisah (daftar → unggah dokumen → permintaan → interview → tagihan → bayar).
- App Check (reCAPTCHA) untuk portal.
- Login nyata (email/Google) setelah CSP tahap 1 — risiko rendah karena direktif tidak menyentuh script/connect/frame.
- Inventaris container GTM (tag Custom HTML/iklan?) — syarat reaktivasi GA4; menunggu akses admin GTM (Direktur).
- Remediasi pihak ketiga (TikTok embed.js di origin OSC, click-to-load media sosial, font lokal) — issue #23.
- Halaman kebijakan privasi `/privasi/` — draf ChatGPT ada, belum boleh tayang sebelum Direktur mengesahkan pengendali/kontak, retensi, dasar hukum, transfer, dan #7.
- CSP tahap 2 (`script-src`/`connect-src`/`frame-src` dengan hash) — butuh uji login penuh di sesi interaktif dan selaras dengan Consent Mode (#6).
- Pembayaran Midtrans produksi (akun masih ditinjau Midtrans sejak 30 Nov 2026).

## Kendala

- Firebase Storage dan Cloud Functions butuh paket Blaze (kartu pembayaran); dokumen sementara disimpan di Firestore maks. 650 KB.
- Webhook Midtrans otomatis butuh komponen server (Cloud Functions/Blaze atau Cloudflare Worker).
- Lingkungan kerja Claude tidak bisa mengunduh emulator Firestore; uji aturan dijalankan di GitHub Actions.
- Lingkungan tugas terjadwal tidak bisa membuka osc-crew.com, www.gstatic.com, dan googleapis (diblokir proxy); uji portal memakai SDK Firebase dari npm dan verifikasi produksi lewat status deployment GitHub Pages.

## Catatan proses

Sebelum protokol kolaborasi ini, perubahan Claude dikirim langsung ke `gh-pages` (produksi). Mulai 30 Nov 2026, pekerjaan Claude dikerjakan di branch `claude/*` dan masuk ke `gh-pages` lewat pull request.
