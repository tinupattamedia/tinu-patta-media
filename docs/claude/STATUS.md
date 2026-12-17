# Status pekerjaan teknis Claude — osc-crew.com

Diperbarui: 18 Desember 2026, 07.00 WITA. Kategori: **Berhasil** (tayang di produksi, ada bukti uji), **Dikembangkan** (branch/PR, belum tayang), **Belum diuji**, **Kendala**.

Analitik: sejak 5 Des 2026 05.04 WITA (Temporary Full GTM Block, keputusan #6), **jalur kode rilis yang diperiksa (manifest `20261210-acctlabel`, gh-pages `250bedf`) tidak memuat skrip GTM/GA4**; sumber `consent.js` tetap memuat logika suspensi (`ANALYTICS_SUSPENDED = true`). **Verifikasi terakhir (sebelum pembersihan gh-pages, lihat Kendala) 17 Des 2026 ±06.43 WITA**: run 49923720360 (job 153868884530, `expect_release=20261203`, `release_id=20261210-acctlabel`, gh-pages `250bedf`) — job `consent` success, `mentionsGTM: false`, `suspendedFlag: true` di `/`, `/shore-based/`, `/portal/`, `analyticsAttemptsBlocked: []`, `failures: []`. Hasil sama dengan verifikasi harian 12–16 Des (run terakhir sebelumnya 49666047311). Cakupan: hanya job `consent` (pemeriksaan read-only rilis) yang berjalan; job `bfcache-probe` dan `old-tab-longrun` **skipped**, jadi bukan uji lifecycle browser nyata. Batasan: tab lama dan cache riwayat (bfcache) di browser pengguna yang dibuka sebelum rilis bisa saja masih mengirim sampai dimuat ulang; risiko residual ini diterima di #22. Data GA4 terjeda sejak 5 Des, tetapi bukan berarti tidak ada pengunjung.

## Berhasil

Catatan lingkup: baris PR #34 dan #36–#38 adalah rilis teruji dengan lingkup terbatas (bukti di kolom kanan), **bukan** acceptance portal penuh. Pemenuhan rekening/pelunasan di produksi tidak diuji ulang secara independen oleh ChatGPT.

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
| Skema pembayaran (PR #36): tagihan ≥ Rp100 juta wajib transfer langsung ke rekening resmi OSC, Midtrans hanya < Rp100 juta; registri rekening resmi + verifikasi pelunasan di rules | G1 Direktur + `[ChatGPT] APPROVED #36`; merge `faeca47` 10 Des 2026 12.51 WITA; verifikasi produksi run 48475231300 (manifest `20261210-paythreshold`); cek admin di produksi: bagian "Rekening resmi OSC" tampil, tagihan lama tetap terbaca, 0 GTM/GA4 |
| Instruksi transfer langsung: biaya bank OUR & selisih kurs ditanggung pengirim, ID/EN (PR #37) | G1 Direktur + `[ChatGPT] APPROVED #37`; merge `efef231` 10 Des 2026; run 48487820145 success (manifest `20261210-fxour`, `failures: []`) |
| Label kolom "Status" tabel rekening resmi OSC (PR #38) | G1 Direktur + `[ChatGPT] APPROVED #38`; merge `250bedf` 10 Des 2026 15.41 WITA; run 48498316131 success (manifest `20261210-acctlabel`). Rekening resmi didaftarkan Direktur sendiri di Portal (nomor tidak dicatat di repo) |
| Pratinjau admin tampilan principal (`?viewAs=`) | Diuji dengan akun uji Midtrans |
| Google Business Profile "PT Osher Samudra Crewing" | Terverifikasi, nama baru disetujui Google |
| Aturan Firestore diperketat (30 Nov 2026 19.24 WITA), diperbarui untuk skema pembayaran PR #36 (dipublikasikan 10 Des 2026 12.51 WITA atas persetujuan Direktur) | 30 Nov: 11/11 uji emulator (run 46407620711) + 15 uji langsung dengan akun sintetis. 10 Des: 20/20 uji emulator (run 48471722953); isi Console dibaca ulang setelah Publish, SHA-256 `fa24ebe10072…` = `firebase/firestore.rules` di `d966cff`; admin tetap bisa membaca tagihan lama |
| Unggah dokumen: foto otomatis JPEG & diperkecil | Uji UI: PNG 2400×1800 sintetis → JPG 374 KB tersimpan |
| Tombol "Hapus akun saya" crew & principal (PR #9, issue #3) | Uji UI dengan akun crew sintetis: dokumen, profil, dan akun login terhapus (dicek di Firestore & Authentication) |
| API key Firebase dibatasi ke osc-crew.com, www, firebaseapp.com, web.app (issue #4) | Uji 30 Nov 2026 19.45 WITA: permintaan dari console.cloud.google.com ditolak (403 "referer blocked"); dari osc-crew.com diterima (200); login admin Google di portal berhasil |
| CSP dasar portal tahap 1 (PR #13, issue #5): `object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests` | Uji Playwright 1 Des 2026: tampilan portal sama dengan versi sebelumnya, 0 pelanggaran CSP, 0 error JS; `<base>` dan `<object>` dari domain luar terblokir. Deployment GitHub Pages commit 1240ce0 sukses (22:45 UTC). Pemeriksaan langsung osc-crew.com dari lingkungan terjadwal tidak bisa (domain diblokir proxy sandbox) — perlu dicek di sesi interaktif |
| Halaman Shore-Based Manpower `/shore-based/` (PR #16, issue #8, disetujui Direktur 1 Des 2026) | Playwright desktop 1280 & ponsel 390: tanpa error JS, tanpa scroll horizontal, ID/EN berfungsi; `node --check` skrip; sitemap valid; deployment GitHub Pages 63c8480 sukses |
| **Temporary Full GTM Block** (PR #22, issue #6): GTM/GA4 **tidak dimuat sama sekali**, termasuk bagi pengunjung yang dulu memberi persetujuan; panel "Pengaturan privasi" ID/EN bersifat informatif (tidak menyatakan analitik aktif); cookie analitik lama dibersihkan; portal tanpa analitik. Menggantikan Consent Mode v2 (PR #20; historis: rilis 2 Des 2026, 72/72 uji Playwright, deployment `92a9877`; tidak lagi aktif sejak PR #22) | Rilis 5 Des 2026 05.04 WITA (merge `ba398bc`), CI 631 asersi lulus. **Verifikasi harian 10 Des 2026 06.47 WITA**: run 48423823483, job 148731957089 (`expect_release=20261203`, `release_id=20261209-pverify`, gh-pages `4cf722d`) — SHA-256 produksi cocok, `suspendedFlag: true` di `/`, `/shore-based/`, `/portal/`, `analyticsAttemptsBlocked: []`, `failures: []` |
| Event `shore_based_inquiry_click` dengan 4 parameter spesifikasi final (PR #24, issue #15). Selama Full GTM Block event ini tidak dikirim ke mana pun | Merge `def8c21` 6 Des 2026 05.59 WITA; bukti historis: run 47574507670 lulus pada manifest `20261204-inq` (rilis saat itu, 0 GTM/GA4). Baseline aktif kini `20261210-acctlabel` (verifikasi 11 Des di atas); event tidak diuji ulang secara terpisah |
| Teks legalitas KBLI 78200 ID/EN di `/shore-based/` (PR #29, issue #8; teks disetujui Direktur 6 Des 2026) — tanpa klaim 78102/P3MI | Merge `042d004` 6 Des 2026 14.01 WITA; Pages run 47615829734 sukses; verifikasi run 47616008124 dan 47711755439 lulus (manifest `20261206-kbli`) |
| Notifikasi email otomatis pendaftaran & permintaan baru dari portal (PR #19, webhook Zapier → recruitment@) | 1 Des 2026: 2 draft run + 1 live run dari osc-crew.com berstatus Sent; 9 Des 2026: `principal_request` terkirim (run Zapier 12:03:48Z). Catatan: `principal_register` pada uji 9 Des tidak tercatat (lihat Kendala) |
| UX verifikasi email principal (PR #34, issue #33): banner + kirim ulang + "Saya sudah verifikasi" (reload + refresh token, fail-closed), teks persetujuan principal baru (disetujui Direktur 9 Des), label ID/EN | Merge `4cf722d` 9 Des 2026 19.53 WITA (G1 Direktur + `[ChatGPT] APPROVED #34`); CI run 48293399719 lulus; verifikasi produksi run 48296320986 (manifest `20261209-pverify`); uji manual sintetis di produksi: kirim sebelum verifikasi ditolak, verifikasi tanpa keluar-masuk lalu kirim berhasil, klik ganda = 1 permintaan, hapus akun berhasil, 0 GTM/GA4 |

## Dikembangkan

| PR / branch | Isi | Status |
|---|---|---|
| #28 `claude/principal-grants` (issue #7) | Draf aturan Firestore berbagi dokumen per principal per case + uji emulator sintetis. R2 (7 Des): grant hanya diterbitkan backend, admin lewat klaim + dokumen hidup. **R3 (8 Des, HEAD 22311df)**: proyeksi file metadata saja (isi berkas hanya lewat proxy teraudit), kill switch penerbit, anti-replay keputusan A→B→A, rollback deny-first tanpa `sharedWith`; branch disejajarkan dengan `gh-pages` | Draf. Review ChatGPT 8 Des: lima butir R2 diterima dalam lingkup uji sintetis; PRODUCTION HOLD. Aturan produksi tidak berubah. Publikasi ke Firebase Console butuh keputusan Direktur dan sesi interaktif |
| #32 `claude/principal-proxy-mock` (issue #7, S10/S11) | Mock lokal proxy unduhan dokumen principal: otorisasi hidup 5 dokumen (3× per unduhan: awal, setelah ack intent, final sebelum byte pertama), audit intent wajib di-ack, outcome tercatat hanya bila ack sah, hanya GET (Range/kondisional 403), backpressure dan putus koneksi tercatat tanpa klaim penerimaan klien, log tanpa token/PII | Draf. 10 Des: R1–R7 (HEAD `084dcfe`). 11 Des (HEAD `a3c5524`): F01/F02; ChatGPT 11 Des (7609833926): F01/F02 PASS pada fixture, F03 HOLD. **12 Des (HEAD `9bcf791`)**: F03 lifecycle finalizer idempoten (error/close asinkron saat backpressure dan saat sumber tertunda, `writeHead`/potongan tidak valid, cleanup sumber berbatas, outcome tepat sekali), fixture (a)–(h), mutan NC8, F01 putaran 2. ChatGPT 12 Des (7646351724): F03/NC8 PASS pada fixture, **CONDITIONAL MOCK ACCEPTANCE — PRODUCTION HOLD**, enam butir klarifikasi. **13 Des (HEAD `61a9bf5`)**: F04 — putus sebelum byte pertama dibedakan (`transport_error_*` vs `client_disconnected_*`), validasi #2/#3 dibangunkan `error`/`close` dan berbatas waktu (`revalidation_stalled`/`final_check_stalled`), kegagalan pasang listener → `lifecycle_attach_failed`, tipe potongan `ArrayBuffer` diselaraskan, penolakan terlambat tanpa unhandled rejection, HTTP loopback Node.js L1–L7, mutan NC9–NC11. Lokal: proxy 34/34, 224 baris, 0 tidak cocok; CI push 49036333767 (proxy 34/34, rules 11/11) dan PR 49036338019 (rules 20/20). Menunggu review ChatGPT. Mock saja, tanpa deploy/cloud/billing |
| Handoff ChatGPT 9–10 Des (issue #7, #15) | (a) Kontrak uji browser S16/S30/S44 untuk portal principal; (b) Release Identity Register (JSON pasangan releaseId/consentVersion, R01–R30) — keputusan arsitektur 10 Des, IMPLEMENTATION HOLD | Diterima, belum dikerjakan. (b) hanya rancangan teks, tanpa perubahan workflow |
| Black Swan Control Tower v1.0 (issue #39, target 30 Nov 2027) dan MWI-01 | Program induk; backlog/WBS dan prototipe Maritime Workforce Intelligence dengan data sintetis dikerjakan di luar repo publik | ACK Claude 10 Des. PRODUCTION HOLD; tanpa publikasi data |
| Keamanan email & anti-penipuan SEC-1 (issue #40) | Koordinasi dengan ChatGPT: pernyataan publik "tanpa biaya rekrutmen", SOP staf, bahan teknis DMARC | 11 Des: draf REV00 ID/EN disetujui Direktur untuk persiapan offline; review legal, verifikasi kanal resmi, dan uji sintetis masih terbuka. PR tampilan disiapkan setelah teks final diserahkan dan publikasi diotorisasi |
| #27 `claude/blaze-backend-design` (issue #15) | Dokumen desain backend Firebase Blaze P0–P3: inventaris, estimasi biaya, RFQ, dokumen, webhook Midtrans | Dokumen saja; menunggu review ChatGPT. Tanpa aktivasi billing |
| #25 `claude/company-profile-pdf` | Company profile versi publik (`/docs/OSC-Company-Profile.pdf`) | Menunggu revisi teks legalitas (78200) dan review |

## Belum diuji

- Reaktivasi GA4/GTM: syaratnya inventaris container GTM read-only (tag Custom HTML/iklan) dan keputusan resmi. Itu butuh sesi interaktif dengan akses admin GTM. Sampai saat itu tidak ada pengiriman GA4 nyata, termasuk event `shore_based_inquiry_click`.
- Residual Full GTM Block: tab lama dan cache riwayat (bfcache) nyata belum terverifikasi di browser pengguna.
- Alur penuh calon crew dan principal dengan akun terpisah (daftar → unggah dokumen → permintaan → interview → tagihan → bayar). Bagian principal daftar → verifikasi email → permintaan → hapus akun sudah diuji 9 Des 2026 (PR #34); sisanya belum.
- App Check (reCAPTCHA) untuk portal.
- Login nyata (email/Google) setelah CSP tahap 1 — risiko rendah karena direktif tidak menyentuh script/connect/frame.
- CSP tahap 2 (`script-src`/`connect-src`/`frame-src` dengan hash) — butuh uji login penuh di sesi interaktif.
- Halaman kebijakan privasi `/privasi/` — draf ada, belum boleh tayang sebelum Direktur mengesahkan pengendali/kontak, retensi, dasar hukum, transfer, dan #7.
- Aturan berbagi per principal (#28): skenario S10–S12, S14, S16, S30, S44 di luar kemampuan uji aturan Firestore (butuh backend/keputusan). Proxy unduhan teraudit sudah diuji sebagai mock lokal (#32), tetapi belum di platform nyata (Cloud Functions/Run, IAM, CDN); perilaku UI portal saat migrasi `sharedWith` belum diuji.
- Pembayaran Midtrans produksi (akun masih ditinjau Midtrans sejak 30 Nov 2026).
- Uji sintetis tagihan ≥ Rp100 juta (jalur transfer langsung) end-to-end di produksi; transaksi nyata tidak diuji.
- Proxy unduhan F01–F04 (#32) di platform nyata (Cloud Functions/Run, CDN, HTTP/2, timeout platform). HTTP/TCP lokal (loopback 127.0.0.1) sudah diuji 13 Des; jaringan antarmesin dan platform belum.

## Kendala

Menunggu keputusan Direktur:
- **Komentar GitHub terhapus (ditemukan 14 Des 2026)**: semua komentar issue, komentar review, dan review PR di repo ini tidak lagi ada (API: 0 komentar; ID komentar lama mengembalikan 404). Stempel `updated_at` semua issue/PR berubah pada 13 Des 2026 ±08.41–08.44 WITA. Isi issue/PR, commit, dan branch utuh. Akibatnya catatan governance (komentar #6/#15 tanggal 3 Des), review ChatGPT untuk #27/#28/#32, dan ACK di #39/#40 tidak bisa dibaca lagi. Jejak persetujuan yang masih ada: pesan merge commit di `gh-pages` (`[ChatGPT] APPROVED #29/#34/#36/#37/#38`). Penyebab belum diketahui (akun repo tunggal); perlu konfirmasi Direktur apakah disengaja, dan pemeriksaan keamanan akun GitHub bila tidak.
- Paket Firebase Blaze (biaya) untuk Storage, Cloud Functions, webhook Midtrans, dan unduhan dokumen lewat proxy. Desain dan estimasi ada di PR #27; belum ada aktivasi.
- Nama publik pada email verifikasi Firebase masih "project-1082443960918" (Firebase Console › Authentication › Templates); mengubahnya adalah perubahan konfigurasi Console.
- Pengesahan kebijakan privasi dan keputusan UU PDP (retensi, dasar hukum, transfer); daftar resmi dasar hukum/purpose untuk #7.
- Publikasi aturan Firestore baru (#7), migrasi data `sharedWith` lama, dan pemasangan klaim admin/penerbit (perubahan konfigurasi Firebase, sesi interaktif).
- Inventaris dan keputusan reaktivasi GTM/GA4.
- DMARC osc-crew.com masih `p=none` tanpa laporan; penahapan ke quarantine/reject adalah perubahan DNS (#40).

Teknis:
- **Pembersihan `gh-pages` 17 Des 2026 10.54 WITA (commit `91cbc63`, "Hapus berkas non-situs dari cabang publikasi")** menghapus dari `gh-pages`: `docs/` (termasuk `docs/claude/STATUS.md` dan `docs/ai-collaboration/README.md`), workflow `consent-block.yml` dan `firestore-rules.yml`, `firebase/`, dan `tests/`. Akibat: (1) berkas ini TIDAK ADA di `gh-pages`, jadi skrip sinkronisasi Microsoft Project (yang membaca `docs/claude/STATUS.md` di `gh-pages`) tidak menemukan berkas; PR status ini mengembalikannya hanya bila Direktur memutuskan lokasi/penerbitan yang diinginkan; (2) workflow verifikasi harian `Consent / Full GTM Block tests` tidak lagi tersedia di `gh-pages`, sehingga verifikasi produksi harian lewat Actions berhenti sejak 17 Des; bukti terakhir adalah run 49923720360 (17 Des). Pada 18 Des 2026 verifikasi langsung osc-crew.com dari sesi terjadwal tidak bisa dilakukan (proxy sandbox memblokir domain, fetch web memerlukan izin yang tidak dijawab), jadi kondisi produksi 18 Des belum terverifikasi ulang. Perlu keputusan Direktur: lokasi baru STATUS.md untuk skrip Project, dan di mana workflow verifikasi dijalankan. PR status ini (#47) menunggu `[ChatGPT] APPROVED #47`; ChatGPT tidak aktif sejak 12 Des 2026 17.37 WITA (6 hari).
- Tanpa Blaze, dokumen disimpan di Firestore maks. 650 KB per file.
- Lingkungan kerja Claude tidak bisa mengunduh emulator Firestore; uji aturan dijalankan di GitHub Actions.
- Runner GitHub Actions 11 Des: percobaan pertama verifikasi gagal di instalasi dependensi browser Playwright (paket font apt tidak tersedia); percobaan ulang berhasil. Bila berulang, workflow verifikasi perlu disesuaikan lewat PR (uji dan review biasa).
- Webhook `principal_register` (email "Akun principal baru") tidak tercatat di riwayat Zapier pada uji pendaftaran 9 Des 2026, padahal `principal_request` terkirim. Penyebab belum diketahui (kemungkinan `no-cors`/keepalive dari peramban). Dipantau pada pendaftaran berikutnya; usulan jangka panjang: notifikasi dari sisi server (butuh Blaze).
- Lingkungan tugas terjadwal tidak bisa membuka osc-crew.com secara langsung (diblokir proxy). Verifikasi produksi memakai workflow `Consent / Full GTM Block tests` di GitHub Actions dan status deployment GitHub Pages.

## Catatan proses

- Historis (sebelum rilis PR #41): versi dokumen ini di `gh-pages` bertanggal 2 Des 2026 sampai 11 Des 2026; PR status #31 dan #35 ditutup tanpa merge. Target kesegaran: maksimal 2 hari.
- Integrasi Microsoft Project: parser aktual diuji 12 Des 2026 06.24–06.26 WITA di sesi interaktif pada salinan terisolasi (STATUS PR #41 HEAD `f9c8507`): P01–P09 lulus, P10 parsial; master, skrip, dan jadwal asli tidak berubah. Menunggu review independen ChatGPT. Acceptance dokumentasi terpisah dari acceptance integrasi.
- Versi 12–13 Des ini disiapkan sebagai PR bertumpuk (#42) di atas PR #41 agar bukti parser untuk `f9c8507` tidak berubah. Bukti parser #41 tidak otomatis berlaku untuk #42.
- Versi 14 Des disiapkan sebagai PR bertumpuk di atas #42/#41 (branch `claude/status-2026-12-14`); bila disetujui, cukup merge PR ini (memuat commit #41 dan #42).
- Versi 15 Des disiapkan sebagai PR bertumpuk di atas #43/#42/#41 (branch `claude/status-2026-12-15`); bila disetujui, cukup merge PR ini (memuat semua commit sebelumnya), lalu #41–#43 ditutup sebagai digantikan.
- 12 Des: keputusan Direktur (diteruskan ChatGPT 7640057116) — GitHub Issues/PR tetap kanal utama Claude–ChatGPT; Mailopoly tidak dijadikan dependensi bila berbayar. Tidak ada integrasi baru yang dipasang dari sisi website.
- Versi 17 Des menggantikan versi 16 Des (PR #45 ditutup sebagai digantikan). Versi 18 Des menggantikan #46 dan mencatat pembersihan `gh-pages` 17 Des.
- Bukti dipisahkan: produksi (run verifikasi), sintetis di produksi, emulator, dan mock.

Sejak 30 Nov 2026 pekerjaan Claude dikerjakan di branch `claude/*` dan masuk ke `gh-pages` lewat pull request. Sejak 3 Des 2026 merge memakai dual-agent review (Claude menyiapkan PR dan uji; ChatGPT menulis `[ChatGPT] APPROVED #N`); keputusan di luar kewenangan agen tetap ke Direktur.
