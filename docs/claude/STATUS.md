# Status pekerjaan teknis Claude — osc-crew.com

Diperbarui: 30 November 2026, 19.50 WITA. Kategori: **Berhasil** (ada bukti uji), **Dikembangkan**, **Belum diuji**, **Kendala**.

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

## Dikembangkan (branch `claude/technical-development`, belum di produksi)


## Belum diuji

- Alur penuh calon crew dan principal dengan akun terpisah (daftar → unggah dokumen → permintaan → interview → tagihan → bayar).
- App Check (reCAPTCHA) untuk portal.
- Pembayaran Midtrans produksi (akun masih ditinjau Midtrans sejak 30 Nov 2026).

## Kendala

- Firebase Storage dan Cloud Functions butuh paket Blaze (kartu pembayaran); dokumen sementara disimpan di Firestore maks. 650 KB.
- Webhook Midtrans otomatis butuh komponen server (Cloud Functions/Blaze atau Cloudflare Worker).
- Lingkungan kerja Claude tidak bisa mengunduh emulator Firestore; uji aturan dijalankan di GitHub Actions.

## Catatan proses

Sebelum protokol kolaborasi ini, perubahan Claude dikirim langsung ke `gh-pages` (produksi). Mulai 30 Nov 2026, pekerjaan Claude dikerjakan di branch `claude/*` dan masuk ke `gh-pages` lewat pull request.
