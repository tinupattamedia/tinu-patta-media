# [Claude] Desain aturan grant principal per case — DRAF (Issue #7)

Status: **draf untuk uji emulator sintetis saja.** Tidak dipublikasikan ke Firebase Console, tidak menyentuh data asli, tanpa migrasi, tanpa billing.
Dasar: acceptance S01–S16 (ChatGPT, commit 5618aa1), addendum 7370347354 (S17–S30), addendum OSC-DT-ADD-007-02 / 7403493018 (S31–S44).
Revisi R2 (7 Des 2026): menindaklanjuti review awal ChatGPT 7455316521 (butir 1–6), lihat bagian "Revisi R2" di bawah.

| Berkas | Isi |
|---|---|
| `firebase/firestore.principal-grants.rules` | Salinan lengkap aturan produksi + bagian grant. Fallback `sharedWith` dihapus |
| `firebase/test/principal-grants.test.mjs` | Uji emulator, identitas `SYN-*`, project `demo-osc-grants` |
| `firebase/firestore.rules` | **Tidak berubah.** Ini tetap aturan produksi. Suite lama tetap jalan sebagai regresi |

## Model data

| Jalur | Dibaca | Ditulis |
|---|---|---|
| `admins/{uid}` `{active}` | pemilik uid | Admin SDK saja (klien: tolak) |
| `config/principalGrants` `{approved, version}` | admin | backend tepercaya saja (klien: tolak) |
| `authorizationDecisions/{DEC-YYYY-NNNN}` | admin | backend tepercaya saja (alokasi nomor unik = transaksi Admin SDK) |
| `cases/{uuid}` `{status, principalUid, crewUid, purpose, purposeVersion, needEndsAt}` | admin; principal pemilik (metadata navigasi, tanpa data keputusan) | backend tepercaya saja |
| `crews/{c}/principalGrants/{p}/cases/{k}` (grant) | admin, penerbit | **penerbit tepercaya saja**, divalidasi; wajib batch dengan `history/{decisionRef}` |
| `…/cases/{k}/history/{decisionRef}` | admin, penerbit | penerbit, create sekali; snapshot identik grant; tidak bisa diubah/dihapus |
| `…/cases/{k}/profile/current` | principal bila akses case sah **dan** `profileAllowed` | penerbit, skema minimal 7370347354 §1 |
| `…/cases/{k}/manifest/current` `{fileIds, profileAllowed}` | principal bila akses case sah | penerbit, harus sama dengan grant |
| `…/cases/{k}/files/{fileId}` | principal bila akses sah, `fileId ∈ fileIds`, `version == fileVersions[fileId]` | penerbit, tanpa nama file (ID kode saja) |

**Admin** = token login web dengan klaim terkelola `oscAdmin == true` **dan** dokumen hidup `admins/{uid}.active == true` (bukan email hardcoded). **Penerbit** = identitas layanan backend `svc-osc-grant-issuer` yang login dengan custom token (`sign_in_provider == custom`) dan klaim `oscGrantIssuer`. Admin web tidak bisa menerbitkan, mencabut, atau menulis riwayat/proyeksi.

Akses principal (`caseAccess`) memeriksa:
- token email terverifikasi, `uid == {p}`, `caseId` UUID v4;
- `users/{p}` `role == principal` dan `approved == true`;
- config `approved == true` dan `version == 1`;
- grant `active`, purpose terdaftar, `decisionRef` sah (bukan `0000`), `issuedAt < expiresAt <= issuedAt + batas purpose`, `request.time < expiresAt`;
- keputusan `active` dan cocok principal/crew/case/purpose/versi/dasar hukum/notice/cakupan profil/file/versi, belum kedaluwarsa, `grant.expiresAt <= decision.expiresAt`;
- case `open` dan cocok principal/crew/purpose, `grant.expiresAt <= needEndsAt`.

Dokumen yang dibaca per akses: 5 (users, config, grant, keputusan, case). Ini memenuhi batas ≤10. **Lima lookup dipertahankan** (R2): target ≤4 tidak dikejar dengan memindah `role/approved` ke custom claims, karena klaim bisa basi sampai token diperbarui dan akan menunda pencabutan.

Penulisan grant (`grantWriteOk`, hanya penerbit):
- `issuedAt == request.time`;
- `expiresAt <= request.time + batas`;
- keputusan dan case harus cocok;
- dokumen `history/{decisionRef}` ditulis di batch yang sama.

Revisi grant:
- Hanya otorisasi ulang dengan `decisionRef` baru. Purpose tetap; bila purpose berubah, buat case baru.
- Pencabutan hanya `status → revoked` + `revokedAt`.
- Hapus grant ditolak.

## Cakupan skenario

Kolom "Emulator" diisi dari run CI di PR. Status **NOT TESTED** berarti skenario itu di luar kemampuan aturan Firestore.

| ID | Cara uji | Catatan |
|---|---|---|
| S01–S09 | emulator | S08 digabung dengan S33 |
| S10, S11, S12 | NOT TESTED | Log akses tepercaya dan fail-closed butuh backend (PR #27, Blaze, keputusan Direktur). S11: **signed URL diganti unduhan lewat proxy terautentikasi #27** (cek grant hidup per permintaan); perlu uji backend sintetis sebelum billing |
| S13 | emulator | `adminNote` tidak terbaca principal; skema proyeksi menolak `adminNote`/`notes` |
| S14 | NOT TESTED | Retensi/legal hold menunggu keputusan Direktur |
| S15 | emulator (sintetis) | `sharedWith` lama tidak memberi akses. Migrasi data asli butuh keputusan Direktur |
| S16, S30, S44 | NOT TESTED untuk grant | Workflow `consent-block` hanya membuktikan 0 percobaan GTM/GA4 di produksi. Itu **bukan** bukti cache/logout/proxy grant |
| S17–S28 | emulator | S19 hanya allowlist kunci (isi teks tidak bisa divalidasi semantis). S27 hanya pencocokan versi; penilaian "material" adalah proses admin |
| S29 | emulator (SDK get/list/query) | REST memakai mesin aturan yang sama dan tidak diuji terpisah. Storage tidak dipakai |
| S31–S42 | emulator | S35 "tepat batas" diuji persis pada validasi baca (±1 detik). Pada aktivasi dipakai margin 5 detik/60 detik karena `request.time` tidak bisa dikunci dari klien |
| S43 | emulator (implisit) + analisis statis | Rules error bila lebih dari 10 panggilan. Baca sah yang lulus membuktikan ≤10. Hitungan desain = 5 |
| R2-ISSUER | emulator | Admin web ditolak menerbitkan/mencabut/menulis riwayat & proyeksi; identitas tiruan (provider bukan custom, uid lain) ditolak; penerbit sah lulus |
| R2-ADMIN | emulator | Admin via klaim + dokumen hidup; email lama tanpa klaim ditolak; admin dicabut ditolak dengan token lama yang sama |
| R2-REVOKE | emulator | Lima jenis pencabutan (grant, keputusan, approval akun, case, config): allow → ubah oleh backend → deny pada **konteks/token yang sama**; token membawa klaim basi `role/approved` yang tidak dipakai rules |
| R2-EVAL | emulator | Lima dokumen hilang (keputusan, case, config, users, grant): kontrol positif allow, lalu deny dengan `code == permission-denied` |

Matriks expected/actual per skenario dihasilkan otomatis oleh suite (log job dan *Job summary* run CI; juga `firebase/test-results/grants-matrix.json` di runner). Status "Cocok" diambil dari run itu, bukan dari tulisan ini.

## Batasan yang tetap berlaku

1. **Admin SDK melewati rules.** Penulisan register keputusan, case, dan config hanya aman bila kontrol IAM/server benar. Rules tidak bisa membuktikan isi bukti dasar hukum (S28 substantif).
2. **Rules tidak mencatat baca.** Tidak ada log akses tepercaya (S10) tanpa akses termediasi (Cloud Functions).
3. **Salinan yang sudah diunduh tidak bisa ditarik** (S12). Ini perlu safeguard kontrak/operasional.
4. **Proyeksi menduplikasi data** profil/file per case. Konsistensi dan penghapusan (UU PDP) membutuhkan proses tepercaya. Di produksi tanpa Functions, ini proses admin manual.
5. **Kode `legalBasisCode`, `positionCode`, `departmentCode`, dan `lastVesselType`** baru divalidasi pola `[A-Z0-9_]`. Fixture memakai `LB_SYNTHETIC`. Daftar resmi, termasuk enam purpose dan batas harinya, harus bersumber dari register privat yang disahkan Direktur. Claude tidak mengarang dasar hukum; nilai di draf ini placeholder sintetis.
6. **Batas waktu: baca vs aktivasi.** Validasi baca diuji tepat batas (allow) dan +1 detik (deny). Aktivasi tidak bisa diuji tepat batas karena `request.time` ditentukan server saat commit; uji memakai margin 5 detik (allow) dan 60 detik (deny). Ini keterbatasan uji, bukan kelonggaran aturan.
7. **Fixture memakai waktu relatif.** Durasi 14 dan 7 hari sesuai addendum dipertahankan. Tanggal absolut addendum (berakhir 18/11 Des 2026) dihindari agar suite tidak gagal setelah tanggal itu.
8. **Draf ini menghapus fallback `sharedWith`.** Bila dipublikasikan tanpa migrasi, principal yang kini melihat crew lewat `sharedWith` akan kehilangan akses, dan UI portal juga harus diubah. Karena itu publikasi butuh keputusan Direktur + rencana transisi (S15).

## Revisi R2 (7 Des 2026) — tanggapan review 7455316521

| Butir | Tindakan |
|---|---|
| 1 Proyeksi case-scoped, tanpa `sharedWith` | Dipertahankan |
| 2 Selaras #27; admin bukan email hardcoded | Grant/riwayat/proyeksi hanya ditulis penerbit backend (custom token). Admin web hanya membaca. Admin = klaim `oscAdmin` + dokumen hidup `admins/{uid}`. Klaim diset lewat Admin SDK (skrip lokal; tidak butuh Blaze); itu perubahan konfigurasi yang perlu sesi interaktif |
| 3 Lima lookup; pencabutan segera | Lima lookup dipertahankan, approval dibaca hidup. Uji R2-REVOKE dan R2-ADMIN memakai token lama yang sama |
| 4 Margin waktu aktivasi | Dicatat di batasan 6 |
| 5 Evaluation error | R2-EVAL: kontrol positif + asersi `permission-denied`; alasan emulator tercatat di matriks |
| 6 Enum resmi | Batasan 5: placeholder sintetis sampai register privat disahkan Direktur |

Tetap: tidak ada merge, publikasi Console, perubahan konfigurasi, atau data asli. Penerapan klaim admin/penerbit dan migrasi `sharedWith` butuh keputusan Direktur.

## Revisi R3 (8 Des 2026) — tanggapan review 7477803319 (PR28-R2-SECURITY-REVIEW)

| Butir | Tindakan R3 | Bukti |
|---|---|---|
| (1) Baca langsung isi berkas vs proxy wajib | Proyeksi `files/{fileId}` kini **metadata saja** (`fileId`, `version`, `type`, `size`, `updatedAt`). Field `data`, `storagePath`, `url`, `downloadUrl`, `signedUrl`, `gsUri`, `bytes`, dll. ditolak allowlist. Isi berkas **hanya** lewat proxy backend teraudit (#27): validasi hidup 5 dokumen + `fileId ∈ grant.fileIds` + versi cocok → tulis audit → baru kirim; gagal audit = tolak, `Cache-Control: no-store`. Tidak ada jalur baca isi berkas oleh principal di rules. | R3-PROXY, R3-STATIC |
| (2) Kill switch darurat penerbit | `isIssuer()` membaca dokumen hidup `issuers/{uid}.active` (ditulis Admin SDK saja). Token penerbit lama ditolak seketika untuk tulis **dan** baca; dokumen hilang = tolak; klien tidak bisa mengaktifkan ulang. Siklus hidup identitas layanan (rotasi kunci, nonaktif) dicatat di desain #27. | R3-ISSUER-KILL |
| (3) Replay A → B → A | `grantWriteOk` mewajibkan `!exists(history/{decisionRef})` sebelum batch **dan** `existsAfter` sesudahnya. Celah R2 nyata: menulis grant dengan `decisionRef` lama tanpa history di batch lolos karena `existsAfter` membaca riwayat lama — kini ditolak. Otorisasi ulang juga mewajibkan keputusan **segar** (`approvedAt` > `issuedAt` grant berlaku). | R3-REPLAY |
| (4) Rollback deny-first | Rollback **bukan** publikasi ulang aturan lama yang memuat `sharedWith`. Urutan: (a) kill switch `config/principalGrants.approved=false` (principal ditolak, tanpa fallback), (b) bila perlu `issuers/{uid}.active=false`, (c) perbaikan maju lewat PR. Admin (klaim + dokumen hidup) dan crew tetap punya akses; tidak ada lockout. | R3-ROLLBACK, R3-STATIC |
| (5) Retarget + isi PR | Branch digabung dengan `gh-pages` 042d004; CI dijalankan ulang; deskripsi PR diperbarui ke cakupan R3. | CI PR #28 |

Tetap NOT TESTED: S10/S11 (uji backend sintetis proxy + audit fail-closed), S12, S14, S16/S30/S44, serta perilaku UI portal saat migrasi. Gerbang publikasi: uji backend sintetis, uji UI/migrasi `sharedWith`, keputusan Direktur (register privat dasar hukum/retensi, anggaran backend), sesi interaktif Console.

## Rollback

Draf ini tidak mengubah produksi. Bila suatu saat dipublikasikan, rollback bersifat **deny-first** (lihat R3 butir 4): kill switch `config/principalGrants.approved=false` lewat Admin SDK, lalu perbaikan maju. Aturan lama yang memuat `sharedWith` **tidak** dipublikasikan ulang.
