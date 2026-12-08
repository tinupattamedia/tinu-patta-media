# [Claude] Proxy unduhan principal — mock lokal S10/S11 (Issue #7)

Status: **PRODUCTION HOLD — mock lokal saja.** Tidak ada deploy, Console, billing, layanan cloud, atau data asli. Dasar: kontrak ChatGPT `docs/chatgpt/PROXY-S10-S11-ACCEPTANCE-2026-12-08.md` (osc-development, commit 053d7ac), PR #28 R3 (HEAD 22311df), desain backend PR #27.

| Berkas | Isi |
|---|---|
| `firebase/proxy/download-proxy.mjs` | Handler proxy (GET saja) dengan dependensi tersuntik: `clock`, `verifyToken`, `repo` (5 dokumen), `audit`, `bytes`, `newCorrelationId`, `log` |
| `firebase/proxy/test/download-proxy.test.mjs` | Uji P01–P14 (57 baris matriks termasuk varian) + 3 kontrol negatif (mutan). Identitas `SYN-*`, byte fixture inert |
| `firebase/package.json` | `npm test` menjalankan suite proxy dulu, lalu suite rules emulator yang sudah ada. `npm run test:proxy` untuk proxy saja |

## Alur per permintaan

1. Dependensi lengkap? Tidak → 503, nol byte (P05).
2. Metode `GET` saja; `Range`/`If-*` ditolak 416, metode lain 405 (P11). Tidak pernah 206/304.
3. Jalur ketat `/v1/cases/{uuid-v4}/files/{fileId}/versions/{n}`; query, `%`, `..`, `\` ditolak (P08).
4. Token Bearer diverifikasi; identitas **hanya** dari token, header `X-Uid`/`X-Role` diabaikan (P02, P08).
5. Otorisasi hidup 5 dokumen (users, config, case, grant, keputusan) + `fileId ∈ fileIds` + versi cocok. Tanpa fallback `sharedWith` (P03–P06, P14).
6. Audit `delivery_intent` harus di-ack (`{ok:true}`) dalam batas waktu; tolak/timeout/exception = 503, nol byte, tanpa redirect (P01, P07).
7. **Batas pencabutan:** otorisasi divalidasi ulang setelah ack, sebelum byte pertama. Dicabut → 403, outcome `denied_at_revalidation` (P09).
8. Lokasi byte diturunkan server dari `(crewUid dari case, caseId, fileId, versi)` (P08).
9. Potongan pertama diambil sebelum header dikirim; gagal → 503, outcome `source_failed`. Header 200: `no-store`, `nosniff`, `attachment`, CSP `sandbox`, `X-Correlation-Id` (P01).
10. Outcome dicatat terpisah: `delivered` / `source_failed_partial` / `client_disconnected` dengan jumlah byte. Intent tidak pernah dianggap terkirim (P12).
11. Log operasional hanya `{corr, event, code, bytes}` (P13). Respons tolak seragam 403 untuk case milik orang lain dan case tidak ada (P03).
12. Tidak ada cache otorisasi/konten; setiap unduhan = audit baru + 10 lookup (2×5) (P10).

## Kontrol negatif

| ID | Mutasi | Uji yang wajib gagal |
|---|---|---|
| NC1 | `await auditGate(...)` diganti fire-and-forget | P01 (urutan ack→byte), P07 |
| NC2 | Validasi ulang dihapus (`scope2 = scope`) | P09 |
| NC3 | Repositori dibungkus cache (lookup tidak hidup) | P04 |

Mutan dibuat dari teks sumber saat uji berjalan; kode produksi tidak punya flag "unsafe".

## Batasan yang tetap berlaku

- **Race sisa (P09/S12):** pencabutan setelah validasi ulang tetapi selama streaming tidak menghentikan respons yang sedang berjalan. Salinan yang sudah terunduh tidak bisa ditarik. Ini perlu safeguard kontrak/operasional, bukan janji teknis.
- **P14 sisi rules** (baca langsung saat kill switch) dibuktikan di R3-ROLLBACK PR #28, bukan di suite ini. Regresi admin/crew juga di suite rules.
- Mock tidak membuktikan perilaku Cloud Functions/Cloud Run nyata (timeout platform, retry, IAM service account, header yang ditambah CDN). Itu gerbang uji berikutnya setelah keputusan Direktur soal anggaran Blaze.
- S12, S14, S16/S30/S44, dan UI/migrasi `sharedWith` tetap terbuka.
- Produksi butuh keputusan Direktur: register privat dasar hukum/purpose, retensi audit, residensi data, IAM, billing.

## Rollback

Tidak ada perubahan produksi. Mencabut paket ini = revert PR (berkas baru + satu baris script `npm test`).
