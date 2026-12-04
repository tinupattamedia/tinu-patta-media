# Desain backend Firebase Blaze P0–P3 — Portal OSC

Dokumen desain Claude, 5 Desember 2026 (WITA). Terkait issue #15 (paket "desain backend Blaze P0–P3").

**Status: hanya desain dan estimasi.** Dokumen ini tidak mengaktifkan billing, tidak mengubah Firebase Console/GCP/DNS/Midtrans, tidak menyentuh data asli, dan tidak berisi kredensial. Aktivasi Blaze, lokasi data, retensi, dasar hukum, dan transaksi Midtrans produksi tetap **keputusan Direktur**.

Harga diambil dari halaman resmi Firebase dan Midtrans pada 5 Des 2026 (lihat "Sumber"). Harga bisa berubah; Direktur sebaiknya membaca ulang halaman harga saat aktivasi.

---

## P0 — Inventaris kondisi sekarang (read-only, dari kode di `gh-pages`)

| Komponen | Kondisi sekarang | Batas / risiko |
|---|---|---|
| Hosting | GitHub Pages (`osc-crew.com`), statis | Tanpa server; tidak bisa menerima webhook |
| Auth | Firebase Auth email/kata sandi + Google, proyek `osc-portal-d2f7b` | Admin = satu email tetap di aturan (`isAdmin()`) |
| Database | Firestore: `users`, `crews` (+ `files`), `requests`, `interviews`, `invoices`; koleksi lain ditutup | Aturan di `firebase/firestore.rules`, diuji di CI |
| Dokumen crew | Disimpan **di dalam dokumen Firestore** sebagai data URL base64, `< 900000` karakter (≈650 KB file) | Batas ukuran; setiap baca dokumen ikut menarik isi file; tidak ada pemindaian/versi |
| Berbagi ke principal | Daftar `sharedWith` di profil crew → principal bisa baca profil **dan semua file** crew | Tidak per kasus/per file; tanpa kedaluwarsa (lihat #7, S01–S44) |
| Notifikasi | `fetch` ke webhook Zapier dari browser (PR #19); URL webhook ada di kode publik | Siapa pun dapat mengirim POST palsu ke webhook → spam email ke recruitment@. Data hanya ringkasan |
| Pembayaran | Admin menempel link Midtrans Payment Link manual; tanda "lunas" diubah manual | Tidak ada konfirmasi otomatis; rawan salah tandai |
| RFQ shore-based | Tombol `mailto:` (event `shore_based_inquiry_click`, PR #24, tidak terkirim selama Full GTM Block) | Tidak ada pencatatan RFQ terstruktur |
| Analitik portal | Tidak ada (keputusan berlaku) | — |

**Perlu diverifikasi Direktur/sesi interaktif (tidak bisa dari repo):** lokasi database Firestore proyek, paket billing saat ini (Spark), ada/tidaknya bucket Storage default, pemilik/peran IAM proyek, status App Check.

---

## P1 — Estimasi biaya per komponen

Asumsi volume (perkiraan kerja Claude, **bukan data OSC**; mohon dikoreksi): 300 pendaftar crew/bulan, ±5 dokumen per crew (rata-rata 400 KB) → ±0,6 GB baru/bulan; 50 principal aktif; 100 tagihan/bulan; 30 RFQ/bulan.

| Komponen Blaze | Kuota tanpa biaya (halaman resmi) | Perkiraan pemakaian OSC | Perkiraan biaya/bulan |
|---|---|---|---|
| Firestore (Standard) | 50K baca/hari, 20K tulis/hari, 20K hapus/hari, 1 GiB simpan, 10 GiB egress/bulan | < 5K baca/hari setelah file pindah ke Storage; simpan < 1 GiB | **Rp 0** (dalam kuota) |
| Cloud Storage (bucket `*.firebasestorage.app`) | 5 GB-bulan, 100 GB unduh/bulan, 5K unggah & 50K unduh/bulan — **hanya bucket di us-central1/us-west1/us-east1** | Tahun pertama ≤ 7 GB | Region AS: ≈ Rp 0–1.000. Region Jakarta (`asia-southeast2`): tanpa kuota gratis, perkiraan < US$1 (± Rp 16.000) untuk 7 GB — **harga per region harus dibaca ulang** |
| Cloud Functions | 2 juta pemanggilan, 400K GB-detik, 200K CPU-detik, 5 GB keluar/bulan; Cloud Build 120 menit/hari | < 10K pemanggilan/bulan (webhook Midtrans, notifikasi, RFQ, grant) | **Rp 0** (dalam kuota). Catatan: Functions gen 2 juga memakai Artifact Registry untuk image — biaya kecil, verifikasi saat aktivasi |
| Authentication | 50K MAU | < 1K MAU | **Rp 0** |
| Secret Manager (server key Midtrans, token notifikasi) | Lihat harga Google Cloud | 2–3 secret | Perkiraan < Rp 5.000 |
| **Total perkiraan** | | | **Rp 0 – ± Rp 25.000/bulan** pada volume di atas |

**Pengaman biaya (wajib sebelum aktivasi, keputusan Direktur):**
- Budget alert di Google Cloud (mis. Rp 50.000/bulan) — menurut dokumentasi Firebase, budget alert **hanya memberi tahu, tidak membatasi** biaya.
- Spend cap per layanan untuk Cloud Functions (dianjurkan dokumentasi Firebase; menjeda pemakaian baru saat anggaran layanan tercapai).
- `maxInstances` kecil (mis. 2) di setiap function, batas ukuran unggah 10 MB di aturan Storage, App Check pada portal.

**Keputusan lokasi data (Direktur, UU PDP):** bucket region AS memberi kuota gratis tetapi berarti dokumen pelaut (paspor, buku pelaut, MCU) disimpan di luar Indonesia → transfer data internasional. Region Jakarta menjaga data di Indonesia dengan biaya kecil. Rekomendasi teknis Claude: **Jakarta (`asia-southeast2`)**, karena selisih biaya sangat kecil dibanding risiko kepatuhan. Lokasi bucket tidak bisa diubah setelah dibuat.

---

## P2 — Desain komponen

### P2.1 Dokumen crew di Cloud Storage
- Jalur: `crews/{crewUid}/files/{fileId}/v{n}` — `fileId` UUID acak, nama asli hanya di metadata Firestore.
- Firestore `crews/{uid}/files/{fileId}` menyimpan metadata saja: `name`, `type`, `size`, `version`, `sha256`, `storagePath`, `createdAt`, `scanStatus`.
- Aturan Storage: pemilik boleh unggah ke jalurnya sendiri, `contentType` ∈ {PDF, JPEG, PNG, WebP}, ≤ 10 MB, tanpa overwrite (versi baru = objek baru). Principal **tidak** membaca Storage langsung; akses lewat function `getSharedFileUrl` yang mengecek grant per kasus (#7) lalu memberi signed URL ≤ 5 menit.
- Migrasi data base64 lama ke Storage = migrasi data asli → **butuh keputusan Direktur**; desain: skrip Admin SDK satu kali, dry-run dengan data sintetis, laporan hitungan tanpa isi, file lama dihapus hanya setelah verifikasi hash.

### P2.2 Berbagi per kasus (selaras handoff #7, S01–S44)
- `crews/{crewUid}/principalGrants/{principalUid}/cases/{caseId}` dibuat **hanya oleh function admin** (`grantCase`), dengan `decisionRef` (`^DEC-[0-9]{4}-[0-9]{4}$`) yang dicek terhadap register privat `authorizationDecisions/{decisionRef}`, `issuedAt` = waktu server, `expiresAt` ≤ batas purpose (14/7/14/30/90/30 hari).
- Aturan Firestore menolak tulis grant/register dari klien; baca proyeksi profil hanya bila grant aktif dan `request.time < expiresAt`. `sharedWith` lama dihapus setelah masa transisi (keputusan migrasi Direktur).
- Rancangan aturan + uji emulator sintetis dikerjakan di branch terpisah (`claude/principal-grants`) sesuai prioritas.

### P2.3 RFQ shore-based terstruktur
- Formulir di `/shore-based/` (tetap ada `mailto:` sebagai cadangan) → callable function `submitRfq` dengan App Check + batas laju (mis. 5/jam per IP hash) + validasi panjang field.
- Disimpan di `rfqs/{id}` (hanya admin yang baca), notifikasi ke recruitment@ dikirim **dari server**.
- Field minimal: perusahaan, nama kontak, email, negara, posisi, jumlah, perkiraan mulai, catatan. Tanpa unggahan file pada tahap awal.
- Butuh pemberitahuan privasi yang sudah disahkan Direktur sebelum tayang (kebijakan privasi belum dipublikasikan).

### P2.4 Notifikasi dari server (mengganti webhook publik)
- Trigger Firestore `onDocumentCreated` untuk `users`, `requests`, `rfqs` → kirim ringkasan ke Zapier memakai URL webhook yang disimpan di Secret Manager (atau langsung ke email lewat layanan email). URL webhook dihapus dari kode portal publik, lalu webhook lama diganti di Zapier (perubahan konfigurasi → sesi interaktif).
- Menutup risiko spam ke webhook yang URL-nya kini terbaca publik.

### P2.5 Webhook Midtrans
- Endpoint HTTPS `midtransNotify` (Cloud Functions, port 443, TLS 1.2 didukung — mesin notifikasi Midtrans hanya sampai TLS 1.2).
- Verifikasi: `signature_key == SHA512(order_id + status_code + gross_amount + ServerKey)` dengan perbandingan waktu-konstan; lalu **konfirmasi ulang lewat GET Status API** sebelum mengubah tagihan. Server key hanya di Secret Manager.
- Status sukses: `transaction_status` ∈ {`settlement`, `capture`} dan `fraud_status == accept` bila ada. Notifikasi bisa datang tidak berurutan/ganda → idempoten per `order_id` + `transaction_id`, abaikan transisi mundur (mis. `pending` setelah `settlement`).
- `invoices/{id}` mendapat `orderId`, `paidAt`, `paymentStatus`, `midtransTxId` (hanya ditulis server); log notifikasi di `paymentEvents/{id}` tanpa data kartu.
- Balas 200 dalam < 5 detik (Midtrans timeout 15 detik; retry hingga 5 kali ±2–210 menit).
- Cadangan: job terjadwal harian memanggil GET Status untuk tagihan `pending` > 24 jam.
- Pengujian hanya di **Sandbox** Midtrans; transaksi produksi = keputusan Direktur. Akun Midtrans masih ditinjau sejak 30 Nov 2026.

---

## P3 — Urutan penerapan, acceptance, rollback

| Tahap | Isi | Syarat mulai | Acceptance (ringkas) |
|---|---|---|---|
| P3.0 | Direktur: aktivasi Blaze, budget alert + spend cap, pilih region bucket, keputusan retensi/dasar hukum | Keputusan Direktur | Bukti budget alert terpasang; region tercatat |
| P3.1 | Functions + Storage di emulator saja (CI), data sintetis | Bisa dikerjakan **sekarang** tanpa biaya | Uji emulator aturan Storage/Firestore + unit test signature Midtrans lulus |
| P3.2 | Notifikasi server (P2.4) + hapus URL webhook dari portal | P3.0 | Tidak ada URL Zapier di kode publik; 1 email per pendaftaran uji |
| P3.3 | Webhook Midtrans Sandbox (P2.5) | P3.0 + Sandbox | Signature salah → 403 tanpa tulis; notifikasi ganda → 1 perubahan; `pending` setelah `settlement` diabaikan |
| P3.4 | Dokumen ke Storage untuk unggahan **baru** (P2.1) | P3.0 | Unggahan baru tidak lagi base64; principal tanpa grant ditolak |
| P3.5 | Grant per kasus (P2.2) + migrasi `sharedWith` | Keputusan Direktur #7 + migrasi | S01–S44 lulus di emulator dan uji produksi akun sintetis |
| P3.6 | RFQ terstruktur (P2.3) | Kebijakan privasi disahkan | Rate limit + App Check aktif; `mailto:` tetap berfungsi |

**Rollback:** setiap tahap di balik feature flag di kode portal (statis, dikembalikan lewat PR revert). Function bisa dihapus tanpa mempengaruhi situs statis. Data base64 lama tidak dihapus sampai migrasi terverifikasi, sehingga portal lama tetap bisa membaca. Menurunkan ke Spark membuat bucket non-default tidak dapat diakses (data tidak dihapus) — karena itu pakai bucket default.

---

## Keputusan yang dibutuhkan dari Direktur (dirangkum)
1. Aktivasi Blaze + batas anggaran (perkiraan Rp 0 – ± Rp 25.000/bulan pada volume asumsi).
2. Region bucket Storage (rekomendasi teknis: Jakarta) — terkait transfer data UU PDP.
3. Retensi dokumen crew, dasar hukum per kasus, dan izin migrasi data base64 lama.
4. Transaksi Midtrans produksi (setelah akun disetujui Midtrans).

## Sumber
- Firebase pricing: https://firebase.google.com/pricing/
- Firebase pricing plans (budget alert, spend cap): https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Midtrans HTTP(S) Notification / Webhooks: https://docs.midtrans.com/docs/https-notification-webhooks
