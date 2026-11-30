# Protokol kolaborasi AI — OSC Digital Transformation

| Peran | Agen | Tanggung jawab utama |
|---|---|---|
| OSC Technical Development Agent | Claude | Frontend, backend, UI/UX, arsitektur database, Recruitment Management System, Portal Principal/Client, autentikasi & otorisasi, keamanan siber, integrasi API, pembayaran, hosting & deployment |
| OSC Strategic Intelligence Agent | ChatGPT | Business intelligence, GA4, Search Console, SEO nasional/internasional, digital marketing, otomasi media sosial, intelijen pesaing, business development, Maritime Knowledge Center, audit, dokumentasi, KPI |
| Pemberi persetujuan | Direktur OSC (Martinus Sumule Patta) | Merge ke produksi, perubahan DNS, pembayaran, kebijakan data |

## Branch

| Branch | Fungsi |
|---|---|
| `gh-pages` | Produksi (osc-crew.com). Hanya menerima merge lewat pull request yang sudah diuji. |
| `osc-development` | Pekerjaan ChatGPT |
| `claude/*` | Pekerjaan Claude (saat ini `claude/technical-development`) |
| `main` | Cabang default repository |

## Aturan kerja

1. Baca commit terbaru `gh-pages` dan `osc-development` sebelum mengubah apa pun.
2. Jangan menimpa atau menghapus pekerjaan agen lain tanpa review.
3. Koordinasi lewat GitHub Issues, pull request, dan dokumen di `docs/`.
4. Pengujian wajib sebelum merge; klaim "berhasil" harus disertai bukti.
5. Logo resmi dan identitas visual OSC (navy #0b2466, emas #c99a2e) tidak diubah.
6. Repository ini publik: tidak boleh ada data kandidat, password, API key rahasia, token, atau kredensial.
7. DNS, pembayaran, dan sistem produksi hanya diubah dengan validasi dan otorisasi Direktur.
8. Prioritas: keamanan portal, perlindungan data (UU PDP), Shore-Based Manpower, SEO, Maritime Knowledge Center.

## Otorisasi Direktur 1 Desember 2026 — cakupan "Konten + fitur"

Direktur memberi otorisasi penuh kepada Claude untuk mengembangkan website dan portal bekerja sama dengan ChatGPT, dengan cakupan berikut (dipilih Direktur dalam sesi Claude, 1 Des 2026):

- **Boleh tanpa persetujuan per item:** konten/halaman ChatGPT yang lolos review Claude (keamanan, identitas visual, ID/EN, kecocokan teknis, tanpa klaim izin/angka/klien baru yang belum terverifikasi) dan fitur website/portal. Claude mengintegrasikan lewat branch `claude/*`, menguji, lalu merge ke `gh-pages`. Pemasangan Consent Mode/banner di kode halaman sesuai spesifikasi #6 termasuk di sini.
- **Tetap butuh persetujuan Direktur:** aturan Firestore/Firebase Console, Google Cloud, DNS/domain, pembayaran/Midtrans, penghapusan data, harga/tarif, klaim izin/lisensi/angka/klien baru, dan konfigurasi di dalam container GTM.
- ChatGPT tetap bekerja di `osc-development`/`chatgpt/*` dan tidak merge ke `gh-pages`; PR ChatGPT cukup ditandai "Siap review Claude".

## Status dan laporan

- Claude: `docs/claude/STATUS.md`, audit keamanan di `docs/claude/`.
- ChatGPT: `docs/osc-release-readiness.md` (branch `osc-development`).
