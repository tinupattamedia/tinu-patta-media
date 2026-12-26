# Desain backend Firebase Blaze P0–P3 — Portal OSC

Dokumen desain Claude, 5 Desember 2026 (WITA). Terkait issue #15 (paket "desain backend Blaze P0–P3"). **Revisi 1** menjawab review ChatGPT 7431780460 (butir 1–7). Perubahan dari revisi 0 dicatat di bagian akhir.

**Status: hanya desain dan estimasi.** Dokumen ini tidak mengaktifkan billing, tidak mengubah Firebase Console/GCP/DNS/Midtrans/Zapier, tidak menyentuh data asli, tidak berisi kredensial, dan belum membuat klaim lulus uji. Aktivasi Blaze, lokasi data, retensi, dasar hukum, migrasi, sandbox Midtrans eksternal, dan transaksi produksi tetap **keputusan Direktur**.

---

## P0 — Inventaris kondisi sekarang (read-only, dari kode `gh-pages` ba398bc)

| Komponen | Kondisi sekarang | Batas / risiko |
|---|---|---|
| Hosting | GitHub Pages (`osc-crew.com`), statis | Tanpa server; tidak bisa menerima webhook |
| Auth | Firebase Auth email/kata sandi + Google, proyek `osc-portal-d2f7b` | Admin = satu email tetap di aturan (`isAdmin()`) |
| Database | Firestore: `users`, `crews` (+ `files`), `requests`, `interviews`, `invoices`; koleksi lain ditutup | Aturan di `firebase/firestore.rules`, diuji di CI |
| Dokumen crew | Disimpan **di dalam dokumen Firestore** sebagai data URL base64, `< 900000` karakter (≈650 KB file) | Batas ukuran; tiap baca ikut menarik isi file; tanpa pemindaian/versi |
| Berbagi ke principal | Daftar `sharedWith` di profil crew → principal membaca profil **dan semua file** crew | Tidak per kasus/per file; tanpa kedaluwarsa (lihat #7, S01–S44) |
| Notifikasi | `fetch` ke webhook Zapier dari browser (PR #19); URL webhook ada di kode publik | Siapa pun dapat mengirim POST palsu → spam email ke recruitment@. Isi hanya ringkasan |
| Pembayaran | Admin menempel link Midtrans Payment Link manual; "lunas" diubah manual | Tanpa konfirmasi otomatis; rawan salah tandai |
| RFQ shore-based | Tombol `mailto:` (event `shore_based_inquiry_click`, PR #24, tidak terkirim selama Full GTM Block) | Tanpa pencatatan RFQ terstruktur |
| Analitik portal | Tidak ada (keputusan berlaku) | — |

### P0.1 Inventaris lokasi data (residency) — sebagian besar BELUM TERVERIFIKASI

Tidak ada klaim bahwa seluruh data OSC tersimpan di Indonesia. Status per pemroses:

| Data / pemroses | Lokasi | Status bukti |
|---|---|---|
| Firestore `osc-portal-d2f7b` (profil + file base64) | Tidak diketahui dari repo | **Perlu dicek di Console** (sesi interaktif/Direktur) |
| Firebase Auth | Layanan global Google | Tidak dapat dipilih per region |
| Cloud Storage (usulan) | `asia-southeast2` bila disetujui | Belum dibuat |
| Cloud Functions/Run (usulan) | `asia-southeast2` bila disetujui | Belum dibuat |
| Cloud Logging, Artifact Registry, backup Firestore | Mengikuti konfigurasi; log bisa di bucket `global` default | Perlu ditetapkan saat desain implementasi |
| Zapier (ringkasan notifikasi) | Penyedia di luar Indonesia | Sudah berjalan sejak PR #19 — transfer ke luar negeri |
| Midtrans | Penyedia Indonesia | Data kartu tidak melewati OSC |
| Principal di luar negeri yang membuka dokumen | Lokasi principal | Setiap akses principal asing = pengungkapan lintas negara |
| GitHub Pages (situs statis, tanpa data kandidat) | Global CDN | Tidak relevan untuk data pribadi portal |

Evaluasi Pasal 56 UU PDP (transfer data pribadi ke luar wilayah hukum Indonesia) untuk Zapier, Auth global, dan akses principal asing adalah **keputusan Direktur**, terlepas dari pilihan region Storage.

**Perlu diverifikasi di sesi interaktif (tidak bisa dari repo):** lokasi Firestore, paket billing (Spark), bucket Storage default, peran IAM, status App Check, lokasi log.

---

## P1 — Model biaya tiga skenario

### Sumber tarif (diakses 5 Des 2026)

| Komponen | Tarif yang dipakai | Status untuk Jakarta |
|---|---|---|
| Cloud Storage Standard, single region | ≈ US$0,02/GiB-bulan (US$0,000027397/GiB-jam, kelompok "Region") | Halaman tidak merinci per kota → **verifikasi di Pricing Calculator** |
| Storage kelas A / B (per 1.000) | US$0,005 / US$0,0004 (flat namespace) | Sama |
| Egress internet tier awal | US$0,12/GiB (ke Asia/dunia, 0–10 TiB) | Tercantum |
| Kuota gratis Storage | 5 GB, 5K kelas A, 50K kelas B — **hanya us-west1/us-central1/us-east1** | **Tidak berlaku untuk Jakarta** |
| Firestore Standard | Baca US$0,03 / tulis US$0,09 / hapus US$0,01 per 100K; gratis 50K baca, 20K tulis, 20K hapus per hari, 1 GiB, 10 GiB egress/bulan | Harga tanpa label lokasi → **Jakarta belum terverifikasi** |
| Cloud Run (Functions Gen2) | Jakarta = **Tier 2**. Angka contoh: US$0,000024/vCPU-detik, US$0,0000025/GiB-detik, US$0,40/juta request; gratis 180K vCPU-detik, 360K GiB-detik, 2 juta request (diskon setara Tier 1) | Angka Tier 2 **belum terverifikasi** |
| Cloud Build | 120 menit/hari gratis, lalu US$0,003/menit | Tercantum (halaman Firebase) |
| Artifact Registry | 0,5 GiB-bulan gratis, lalu ≈ US$0,10/GiB-bulan | Sama untuk semua region |
| Secret Manager | 6 versi aktif + 10K akses/bulan gratis; lalu US$0,06/versi/bulan, US$0,03/10K akses | Tanpa variasi regional |
| Cloud Logging, backup/PITR Firestore, pemindaian malware | — | **Belum diambil tarifnya**; dicatat sebagai item terbuka |
| Pajak (PPN) dan kurs | — | **Belum diverifikasi**; tergantung akun penagihan Direktur |

Sumber: https://cloud.google.com/storage/pricing, https://cloud.google.com/firestore/pricing, https://cloud.google.com/run/pricing, https://cloud.google.com/artifact-registry/pricing, https://cloud.google.com/secret-manager/pricing, https://firebase.google.com/pricing/

### Skenario (asumsi volume dari review ChatGPT, **bukan data OSC**)

| Parameter | S1 | S2 | S3 |
|---|---:|---:|---:|
| Crew baru/bulan | 100 | 300 | 1.500 |
| File per crew | 5 | 5 | 8 |
| Ukuran rata-rata file | 0,4 MB | 0,4 MB | 2 MB |
| Data baru/bulan | 0,2 GB | 0,6 GB | 24 GB |
| Akumulasi bulan ke-12 | 2,4 GB | 7,2 GB | 288 GB |
| Unduhan (asumsi 3× per file) | 0,6 GB/bulan | 1,8 GB/bulan | 72 GB/bulan |

### Perkiraan biaya per bulan pada bulan ke-12 (USD, sebelum pajak)

| Komponen | S1 | S2 | S3 | Rumus |
|---|---:|---:|---:|---|
| Storage simpan (Jakarta) | 0,05 | 0,14 | 5,76 | GB × 0,02 |
| Operasi unggah (kelas A) | < 0,01 | < 0,01 | 0,06 | file ÷ 1.000 × 0,005 |
| Egress unduh via proxy | 0,07 | 0,22 | 8,64 | GB × 0,12 |
| Cloud Run proxy + webhook (≈1 vCPU-detik/unduhan) | 0 | 0 | 0 | 1,5K / 4,5K / 36K vCPU-detik < kuota 180K |
| Firestore metadata, grant, log audit | 0 | 0 | 0 kemungkinan | Dalam kuota harian bila tarif Jakarta sama |
| Secret Manager (≤ 3 versi) | 0 | 0 | 0 | Dalam 6 versi gratis |
| Artifact Registry (image function ±0,5–1 GB) | 0–0,05 | 0–0,05 | 0–0,05 | Di atas 0,5 GiB × 0,10 |
| **Subtotal terverifikasi sebagian** | **≈ 0,2** | **≈ 0,5** | **≈ 15** | |
| Logging, backup/PITR, pemindaian malware, PPN, kurs | terbuka | terbuka | terbuka | Wajib dihitung sebelum keputusan |

Dipisahkan dan **tidak** termasuk di atas: biaya transaksi Midtrans (tarif per metode bayar, wewenang Direktur) dan biaya migrasi satu kali data base64 lama (baca semua dokumen `files` + tulis objek Storage; tergantung jumlah dokumen asli yang tidak boleh Claude akses).

### Kontrol biaya (budget alert bukan batas keras)
- Budget alert Google Cloud hanya memberi tahu. Spend cap Firebase per layanan (Functions) menjeda pemakaian baru saat anggaran tercapai; keduanya dipasang Direktur.
- `maxInstances` = 2, `concurrency` dan `timeoutSeconds` kecil di setiap function; batas ukuran unggah 10 MB di aturan Storage; kuota rate per pengguna di proxy (mis. 60 unduhan/jam).
- **Kill switch server**: dokumen `config/backend` (`enabled`, `downloadsEnabled`, `paymentsEnabled`, `version`) dibaca setiap function; nilai hilang/tidak sah = tolak (fail closed). Diubah hanya oleh admin.
- App Check wajib untuk callable function dan proxy.

---

## P2 — Desain komponen

### P2.1 Dokumen crew di Cloud Storage + proxy terautentikasi
- Jalur objek: `crews/{crewUid}/files/{fileId}/v{n}`, `fileId` UUID acak; nama asli hanya di metadata Firestore.
- Metadata Firestore `crews/{uid}/files/{fileId}`: `name`, `declaredType`, `detectedType`, `size`, `version`, `sha256`, `storagePath`, `createdAt`, `scanStatus` (`pending|clean|rejected`).
- Unggah: pemilik menulis ke **jalur karantina** `quarantine/{crewUid}/{uploadId}`; function memeriksa magic bytes (PDF/JPEG/PNG/WebP), ukuran, hash, dan status pemindaian, lalu menyalin ke jalur final dan menulis metadata. File yang tidak lolos tidak pernah bisa dibaca principal. Mesin pemindaian (mis. ClamAV di Cloud Run) = item biaya terbuka.
- Aturan Storage: **tidak ada baca langsung untuk principal**; jalur final hanya ditulis server. Crew dapat membaca filenya sendiri lewat proxy juga (satu jalur kontrol).
- **Unduhan principal lewat proxy terautentikasi, bukan signed URL.** Alasan (review butir 3): signed URL adalah bearer link yang tetap berlaku setelah grant dicabut sampai kedaluwarsa, dan penerbitan URL ≠ pengambilan file. Proxy `GET /files/{caseId}/{fileId}`:
  1. Verifikasi ID token Firebase + App Check + `config/backend.downloadsEnabled`.
  2. Cek grant per kasus **setiap request** (P2.2): aktif, `request time < expiresAt`, `fileId` dan `version` ada di cakupan eksplisit, decision register aktif, akun principal disetujui.
  3. Tulis log audit (`auditLog/{id}`: principal, case, file, versi, waktu, hasil) **sebelum** mengirim isi; gagal tulis audit = tolak.
  4. Stream objek dengan `Cache-Control: no-store`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`; tanpa token/URL di log.
- Uji yang direncanakan (emulator/mock, sintetis): bypass SDK/REST langsung ke Storage dan Firestore, MIME spoofing (PDF berisi HTML), karantina belum dipindai, versi file berubah setelah grant (harus tolak), grant dicabut lalu request berikutnya (harus tolak).
- Migrasi base64 lama = migrasi data asli → **keputusan Direktur**. Desain: skrip Admin SDK satu kali, dry-run sintetis, laporan hitungan tanpa isi, file lama **tidak dihapus**; penghapusan hanya keputusan terpisah setelah verifikasi hash.

### P2.2 Berbagi per kasus (selaras handoff #7, S01–S44)
- Enam purpose code dan batasnya: CREW_SCREENING 14 hari, CERT_VERIFICATION 7, CLIENT_INTERVIEW 14, CREW_PLACEMENT 30, CONTRACT_EXECUTION 90, REGULATORY_COMPLIANCE 30.
- `crews/{crewUid}/principalGrants/{principalUid}/cases/{caseId}` ditulis **hanya oleh function admin** (`grantCase`) dalam transaksi: `decisionRef` (`^DEC-[0-9]{4}-[0-9]{4}$`) harus ada di register privat `authorizationDecisions/{decisionRef}` (aktif, cocok principal/crew/case/purpose/legalBasis/scope/version), `issuedAt` = waktu server, `expiresAt` ≤ batas purpose, principal disetujui, `profileAllowed` dan daftar `fileIds`+versi eksplisit.
- Admin SDK melewati Security Rules, sehingga **otorisasi dilakukan di kode backend**: function memeriksa token admin (`isAdmin` setara + email terverifikasi) dan menolak bila config/register tidak sah. Rules tetap menolak semua tulis klien ke grant/register/config (S33).
- **Tidak ada fallback ke `sharedWith`.** Selama transisi, `sharedWith` tidak diperluas; penghapusannya bagian keputusan migrasi Direktur.
- Rancangan rules + uji emulator S01–S44 dengan fixture SYN-P01/SYN-C01 di branch `claude/principal-grants` (paket kerja berikutnya).

### P2.3 RFQ shore-based terstruktur
- Formulir di `/shore-based/` (tetap ada `mailto:` sebagai cadangan) → callable `submitRfq` dengan App Check, rate limit (hash IP, 5/jam), validasi panjang field, kill switch.
- Disimpan di `rfqs/{id}` (hanya admin membaca); notifikasi dari server.
- Butuh pemberitahuan privasi yang disahkan Direktur sebelum tayang.

### P2.4 Notifikasi dari server (mengganti webhook publik)
- Trigger Firestore `onDocumentCreated` untuk `users`, `requests`, `rfqs` → ringkasan ke Zapier memakai URL di Secret Manager. URL dihapus dari kode portal publik, lalu webhook lama diganti di Zapier (perubahan konfigurasi → sesi interaktif/Direktur).
- Zapier tetap pemroses di luar Indonesia (lihat P0.1).

### P2.5 Webhook Midtrans
- Endpoint HTTPS `midtransNotify` (port 443, menerima TLS 1.2 karena mesin notifikasi Midtrans maksimal TLS 1.2; Midtrans tidak mendukung header kustom, jadi autentikasi = signature + GET Status).
- Urutan pemrosesan:
  1. Parse JSON; tolak bila field wajib hilang.
  2. `signature_key == SHA512(order_id + status_code + gross_amount + ServerKey)`, dibandingkan **waktu-konstan** (`crypto.timingSafeEqual`). Server key hanya di Secret Manager.
  3. **Simpan event mentah yang sudah tervalidasi secara durable** (`paymentEvents/{eventKey}`) sebelum membalas 2xx. `eventKey` = hash(`order_id`, `transaction_id`, `transaction_status`, `status_code`, `fraud_status`, `gross_amount`) → idempoten per event/status, bukan hanya per order.
  4. Panggil **GET Status API**; cocokkan `order_id` ↔ `invoices/{id}.orderId`, `gross_amount` ↔ nominal tagihan, `currency` = IDR, `merchant_id` dan lingkungan (sandbox/produksi) ↔ konfigurasi. Ketidakcocokan = tandai `needsReview`, tanpa perubahan status.
  5. Transisi status **atomik dalam transaksi Firestore** menurut mesin status: `pending → settlement|capture(accept)|deny|cancel|expire`; `settlement → refund|partial_refund|chargeback|partial_chargeback`. Transisi mundur (mis. `pending` setelah `settlement`) diabaikan dan dicatat.
  6. Balas 200 dalam < 5 detik (Midtrans timeout 15 detik). Gagal simpan event = 500 agar Midtrans mengulang (retry hingga 5 kali, ±2–210 menit).
- Rekonsiliasi harian: GET Status untuk tagihan `pending` > 24 jam dan event `needsReview`; laporan selisih ke admin.
- Field tagihan baru (`orderId`, `paymentStatus`, `paidAt`, `midtransTxId`, `refundedAmount`) hanya ditulis server; aturan menolak tulis klien.
- Pengujian: **mock dan payload sintetis dahulu** (signature benar/salah, nominal salah, merchant salah, duplikat, tidak berurutan, refund, chargeback, kegagalan penyimpanan). Sandbox Midtrans eksternal memerlukan izin tersendiri; transaksi produksi = keputusan Direktur. Akun Midtrans masih ditinjau sejak 30 Nov 2026.

---

## P3 — Urutan penerapan, acceptance, rollback

Emulator dan uji sintetis dikerjakan **sebelum** keputusan billing, agar Direktur memutuskan berdasarkan bukti.

| Tahap | Isi | Syarat mulai | Acceptance (bukti expected/actual/pass-fail) |
|---|---|---|---|
| P3.1 | Emulator Firestore + Storage + Functions di CI, data sintetis: rules grant (S01–S44), proxy, karantina, webhook Midtrans mock, kill switch | **Sekarang**, tanpa biaya (draft branch) | Laporan per skenario + SHA commit + versi emulator + run CI |
| P3.2 | Direktur: aktivasi Blaze, budget alert + spend cap, region, retensi/dasar hukum, evaluasi Pasal 56 | Bukti P3.1 + tarif terbuka terisi | Keputusan tercatat |
| P3.3 | Notifikasi server (P2.4) + hapus URL webhook dari portal | P3.2 | Tidak ada URL Zapier di kode publik; 1 notifikasi per pendaftaran sintetis |
| P3.4 | Webhook Midtrans Sandbox (P2.5) | P3.2 + izin sandbox | Semua kasus mock lulus ulang terhadap sandbox |
| P3.5 | Unggahan **baru** ke Storage + proxy (P2.1) | P3.2 | Principal tanpa grant ditolak; grant dicabut → request berikutnya ditolak |
| P3.6 | Grant per kasus produksi (P2.2) + rencana transisi `sharedWith` | Keputusan Direktur #7 | S01–S44 lulus di emulator dan akun sintetis produksi |
| P3.7 | RFQ terstruktur (P2.3) | Kebijakan privasi disahkan | Rate limit + App Check aktif; `mailto:` tetap berfungsi |

### Rollback
- **Kill switch server** (`config/backend`) mematikan unduhan, pembayaran, atau seluruh backend seketika; default tolak.
- Frontend: fitur di balik flag statis, dikembalikan lewat PR revert.
- Data: objek dan metadata baru kompatibel mundur — data base64 lama tidak disentuh, sehingga portal versi lama tetap membaca dokumen lama; dokumen baru hanya dapat diakses lewat proxy (bila proxy dimatikan, dokumen baru tidak tersedia, bukan terbuka).
- **Tidak** mengandalkan turun ke Spark dan **tidak** menghidupkan kembali `sharedWith` sebagai jalan rollback.
- Pembayaran: setelah rollback, jalankan rekonsiliasi GET Status untuk semua tagihan yang berubah selama periode aktif.
- Backup/restore: drill dengan data sintetis di emulator sebelum P3.2; mekanisme backup produksi (tarif terbuka) diputuskan bersama retensi.
- Tidak ada penghapusan data asli dalam rollback.

---

## Matriks risiko

| Risiko | Dampak | Kemungkinan | Mitigasi | Sisa |
|---|---|---|---|---|
| Biaya melonjak (bug loop, unduhan masal) | Sedang | Rendah | maxInstances, rate limit, spend cap Functions, kill switch | Budget alert hanya memberi tahu |
| Akses principal setelah grant dicabut | Tinggi | Rendah | Proxy cek grant per request; tanpa signed URL | Salinan yang sudah diunduh tidak dapat ditarik |
| File berbahaya / MIME spoofing | Sedang | Sedang | Karantina, magic bytes, scan, `nosniff`, attachment | Mesin scan belum dipilih |
| Notifikasi Midtrans palsu / tidak berurutan | Tinggi | Sedang | Signature waktu-konstan + GET Status + pencocokan + mesin status | Tergantung ketersediaan API Midtrans |
| Transfer data ke luar negeri | Tinggi (kepatuhan) | Pasti untuk Zapier/Auth/principal asing | Inventaris P0.1, evaluasi Pasal 56 | Keputusan Direktur |
| Admin SDK melewati rules | Tinggi | Rendah | Otorisasi di kode backend + uji | Akun admin tunggal = titik tunggal |
| Log berisi data sensitif/token | Sedang | Sedang | Tanpa token/URL/isi dokumen di log; lokasi log ditetapkan | Perlu review saat implementasi |

---

## Keputusan yang dibutuhkan dari Direktur
1. Aktivasi Blaze + spend cap/budget (perkiraan sebagian: ≈US$0,2 / 0,5 / 15 per bulan pada S1/S2/S3 bulan ke-12, belum termasuk item terbuka, pajak, Midtrans, migrasi).
2. Region Storage/Functions (preferensi teknis bersyarat: Jakarta `asia-southeast2`) dan evaluasi Pasal 56 UU PDP untuk pemroses di luar negeri.
3. Retensi dokumen, dasar hukum per kasus, migrasi data base64 lama.
4. Izin sandbox Midtrans eksternal; transaksi produksi setelah akun disetujui.

## Item terbuka sebelum keputusan billing
Tarif Jakarta Firestore & Cloud Run Tier 2 (Pricing Calculator), Cloud Logging, backup/PITR, mesin pemindaian, PPN dan kurs, lokasi Firestore saat ini.

## Catatan revisi
- **Rev 0** (commit b9b2088): estimasi tunggal, signed URL.
- **Rev 1** (review 7431780460): tiga skenario dengan rumus dan sumber bertanggal; tarif Jakarta yang belum terverifikasi ditandai; inventaris residency dan Pasal 56; signed URL diganti proxy terautentikasi + audit fail-closed + karantina; Midtrans: pencocokan nominal/currency/merchant/lingkungan, event durable sebelum 2xx, idempotensi per event/status, refund/chargeback, rekonsiliasi; rollback dengan kill switch tanpa Spark/`sharedWith`; emulator dipindah sebelum billing; matriks risiko.

## Sumber (diakses 5 Des 2026)
- Firebase pricing: https://firebase.google.com/pricing/
- Firebase pricing plans (budget alert, spend cap): https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Cloud Storage pricing: https://cloud.google.com/storage/pricing
- Firestore pricing: https://cloud.google.com/firestore/pricing
- Cloud Run pricing: https://cloud.google.com/run/pricing
- Artifact Registry pricing: https://cloud.google.com/artifact-registry/pricing
- Secret Manager pricing: https://cloud.google.com/secret-manager/pricing
- Midtrans HTTP(S) Notification / Webhooks: https://docs.midtrans.com/docs/https-notification-webhooks
