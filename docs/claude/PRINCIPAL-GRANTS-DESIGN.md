# [Claude] Desain aturan grant principal per case — DRAF (Issue #7)

Status: **draf untuk uji emulator sintetis saja.** Tidak dipublikasikan ke Firebase Console, tidak menyentuh data asli, tanpa migrasi, tanpa billing.
Dasar: acceptance S01–S16 (ChatGPT, commit 5618aa1), addendum 7370347354 (S17–S30), addendum OSC-DT-ADD-007-02 / 7403493018 (S31–S44).

| Berkas | Isi |
|---|---|
| `firebase/firestore.principal-grants.rules` | Salinan lengkap aturan produksi + bagian grant. Fallback `sharedWith` dihapus |
| `firebase/test/principal-grants.test.mjs` | Uji emulator, identitas `SYN-*`, project `demo-osc-grants` |
| `firebase/firestore.rules` | **Tidak berubah.** Ini tetap aturan produksi. Suite lama tetap jalan sebagai regresi |

## Model data

| Jalur | Dibaca | Ditulis |
|---|---|---|
| `config/principalGrants` `{approved, version}` | admin | backend tepercaya saja (klien: tolak) |
| `authorizationDecisions/{DEC-YYYY-NNNN}` | admin | backend tepercaya saja (alokasi nomor unik = transaksi Admin SDK) |
| `cases/{uuid}` `{status, principalUid, crewUid, purpose, purposeVersion, needEndsAt}` | admin; principal pemilik (metadata navigasi, tanpa data keputusan) | backend tepercaya saja |
| `crews/{c}/principalGrants/{p}/cases/{k}` (grant) | admin | admin, divalidasi; wajib batch dengan `history/{decisionRef}` |
| `…/cases/{k}/history/{decisionRef}` | admin | admin, create sekali; snapshot identik grant; tidak bisa diubah/dihapus |
| `…/cases/{k}/profile/current` | principal bila akses case sah **dan** `profileAllowed` | admin, skema minimal 7370347354 §1 |
| `…/cases/{k}/manifest/current` `{fileIds, profileAllowed}` | principal bila akses case sah | admin, harus sama dengan grant |
| `…/cases/{k}/files/{fileId}` | principal bila akses sah, `fileId ∈ fileIds`, `version == fileVersions[fileId]` | admin, tanpa nama file (ID kode saja) |

Akses principal (`caseAccess`) memeriksa:
- token email terverifikasi, `uid == {p}`, `caseId` UUID v4;
- `users/{p}` `role == principal` dan `approved == true`;
- config `approved == true` dan `version == 1`;
- grant `active`, purpose terdaftar, `decisionRef` sah (bukan `0000`), `issuedAt < expiresAt <= issuedAt + batas purpose`, `request.time < expiresAt`;
- keputusan `active` dan cocok principal/crew/case/purpose/versi/dasar hukum/notice/cakupan profil/file/versi, belum kedaluwarsa, `grant.expiresAt <= decision.expiresAt`;
- case `open` dan cocok principal/crew/purpose, `grant.expiresAt <= needEndsAt`.

Dokumen yang dibaca per akses: 5 (users, config, grant, keputusan, case). Ini memenuhi batas ≤10, tetapi belum mencapai target ≤4. Opsinya, `role/approved` dipindah ke custom claims (Admin SDK, tanpa Blaze) → 4.

Penulisan grant (`grantWriteOk`):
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
| S10, S11, S12 | NOT TESTED | Log akses tepercaya, fail-closed, dan signed URL butuh backend (PR #27, Blaze, keputusan Direktur) |
| S13 | emulator | `adminNote` tidak terbaca principal; skema proyeksi menolak `adminNote`/`notes` |
| S14 | NOT TESTED | Retensi/legal hold menunggu keputusan Direktur |
| S15 | emulator (sintetis) | `sharedWith` lama tidak memberi akses. Migrasi data asli butuh keputusan Direktur |
| S16, S30, S44 | NOT TESTED di suite ini | Portal tanpa analitik dan Full GTM Block dibuktikan workflow `consent-block` di produksi (0 percobaan GTM/GA4). Cache/logout/salinan offline: lihat batasan |
| S17–S28 | emulator | S19 hanya allowlist kunci (isi teks tidak bisa divalidasi semantis). S27 hanya pencocokan versi; penilaian "material" adalah proses admin |
| S29 | emulator (SDK get/list/query) | REST memakai mesin aturan yang sama dan tidak diuji terpisah. Storage tidak dipakai |
| S31–S42 | emulator | S35 "tepat batas" diuji persis pada validasi baca (±1 detik). Pada aktivasi dipakai margin 5 detik/60 detik karena `request.time` tidak bisa dikunci dari klien |
| S43 | emulator (implisit) + analisis statis | Rules error bila lebih dari 10 panggilan. Baca sah yang lulus membuktikan ≤10. Hitungan desain = 5 |

## Batasan yang tetap berlaku

1. **Admin SDK melewati rules.** Penulisan register keputusan, case, dan config hanya aman bila kontrol IAM/server benar. Rules tidak bisa membuktikan isi bukti dasar hukum (S28 substantif).
2. **Rules tidak mencatat baca.** Tidak ada log akses tepercaya (S10) tanpa akses termediasi (Cloud Functions).
3. **Salinan yang sudah diunduh tidak bisa ditarik** (S12). Ini perlu safeguard kontrak/operasional.
4. **Proyeksi menduplikasi data** profil/file per case. Konsistensi dan penghapusan (UU PDP) membutuhkan proses tepercaya. Di produksi tanpa Functions, ini proses admin manual.
5. **Kode `legalBasisCode`, `positionCode`, `departmentCode`, dan `lastVesselType`** baru divalidasi pola `[A-Z0-9_]`. Daftar resmi menunggu keputusan Direktur/ChatGPT.
6. **Fixture memakai waktu relatif.** Durasi 14 dan 7 hari sesuai addendum dipertahankan. Tanggal absolut addendum (berakhir 18/11 Des 2026) dihindari agar suite tidak gagal setelah tanggal itu.
7. **Draf ini menghapus fallback `sharedWith`.** Bila dipublikasikan tanpa migrasi, principal yang kini melihat crew lewat `sharedWith` akan kehilangan akses, dan UI portal juga harus diubah. Karena itu publikasi butuh keputusan Direktur + rencana transisi (S15).

## Rollback

Draf ini tidak mengubah produksi. Bila suatu saat dipublikasikan, rollback = publikasi ulang `firebase/firestore.rules` saat ini di Firebase Console (sesi interaktif Direktur), tanpa mengembalikan akses `sharedWith` yang lebih luas di luar yang memang berlaku sebelum publikasi.
