# [Claude] Proxy unduhan principal — mock lokal S10/S11 (Issue #7)

Status: **PRODUCTION HOLD — mock lokal saja.** Tidak ada deploy, Console, billing, layanan cloud, atau data asli. Dasar: kontrak ChatGPT `docs/chatgpt/PROXY-S10-S11-ACCEPTANCE-2026-12-08.md` (osc-development, commit 053d7ac), PR #28 R3 (HEAD 22311df), desain backend PR #27.

| Berkas | Isi |
|---|---|
| `firebase/proxy/download-proxy.mjs` | Handler proxy (GET saja) dengan dependensi tersuntik: `clock`, `verifyToken`, `repo` (5 dokumen), `audit`, `bytes`, `newCorrelationId`, `log` |
| `firebase/proxy/test/download-proxy.test.mjs` | Uji P01–P14 + R1/R2/R4/R5 (revisi review ChatGPT 7542855582) + F01/F02 (closure review 7574287782) + F03 lifecycle (checkpoint 7609833926) + F04 klarifikasi terfokus + HTTP loopback (closure review 7646351724) + 11 kontrol negatif (mutan). Jumlah baris matriks dihitung otomatis di job summary CI. Identitas `SYN-*`, byte fixture inert |
| `firebase/package.json` | `npm test` menjalankan suite proxy dulu, lalu suite rules emulator yang sudah ada. `npm run test:proxy` untuk proxy saja |

## Alur per permintaan (revisi R1–R7 10 Des 2026; F01/F02 11 Des 2026; F03 12 Des 2026; F04 13 Des 2026)

1. Tujuh dependensi wajib ada **dan bertipe benar** (`clock`, `verifyToken`, `newCorrelationId`, `log` = fungsi; `repo` = 5 fungsi; `audit.record`; `bytes.open`). Tidak → 503, nol byte (P05, R5). Jam yang menghasilkan nilai bukan angka hingga atau melempar → 503.
2. Metode selain `GET` → **405 + `Allow: GET`**. `Range` dan seluruh header kondisional (`If-Range`, `If-Match`, `If-None-Match`, `If-Modified-Since`, `If-Unmodified-Since`) → **403** berdasarkan kebijakan OSC (bukan 416). Tidak pernah 206/304 (P11, R3).
3. Jalur ketat `/v1/cases/{uuid-v4}/files/{fileId}/versions/{n}`; query, `%`, `..`, `\` ditolak (P08).
4. Token Bearer diverifikasi; identitas **hanya** dari token. Gagal → **401 + `WWW-Authenticate: Bearer`** (P02, R3).
5. **Validasi #1**: otorisasi hidup 5 dokumen + `fileId ∈ fileIds` + versi cocok. Tanpa fallback `sharedWith`. **F01:** jam tepercaya dibaca **setelah** lookup terakhir (`getDecision`), lalu semua batas waktu case/grant/decision dievaluasi ulang terhadap cap itu; jam rusak → 503, nol byte. Berlaku sama untuk validasi #2 dan #3. Cap waktu wajib angka hingga; `issuedAt` di masa depan ditolak; `issuedAt < expiresAt ≤ needEndsAt` dan `≤ decision.expiresAt` (P03–P06, R5).
6. Audit `delivery_intent` harus di-ack `{ok:true}` dalam batas waktu; selain itu 503, nol byte (P01, P07).
7. **Validasi #2** setelah ack intent, sebelum membuka sumber byte. Scope wajib identik dengan intent. Gagal → outcome `denied_at_revalidation` (P09).
8. Lokasi byte diturunkan server dari scope (P08). Potongan pertama disiapkan; gagal → 503, outcome `source_failed`, iterator ditutup.
9. **Validasi #3 (final, R2)** setelah potongan pertama siap, sebelum `writeHead` dan byte pertama. Scope final wajib identik dengan audit intent **dan** referensi sumber byte. Gagal/berubah → 403, nol byte, tidak ada 200, outcome `denied_at_final_check`, iterator ditutup.
10. Klien sudah putus sebelum byte pertama → tanpa header/byte, respons di-destroy. **F04:** outcome dibedakan menurut penyebab: `transport_error_before_first_byte` (event `error`, termasuk `error` lalu `close`) vs `client_disconnected_before_first_byte` (`close`/`destroyed`/socket tertutup) (R4).
11. Header 200: `no-store`, `nosniff`, `attachment`, CSP `sandbox`, **`Accept-Ranges: none`**, `X-Correlation-Id`.
12. Streaming menghormati backpressure (`write()` false → tunggu `drain`; `close` → putus; batas waktu → `transport_stalled`). Kegagalan `write`/`end` → `transport_write_failed`/`transport_end_failed`. Iterator selalu ditutup pada jalur tidak selesai (R4).
13. Outcome mencatat hal terpisah: `bytesHandedToTransport` (byte diserahkan ke transport), `endRequested` (`res.end()` dipanggil), `serverCompleted` (**F02:** hanya setelah event `finish` atau `writableFinished === true`, bukan sekadar `end()`), dan `clientReceipt: 'unconfirmed'`. Listener `finish`/`close`/`error` dipasang sebelum `end()`, hasil diputuskan tepat sekali, listener dibersihkan, dan batas waktu `finishTimeoutMs`. Hasil non-sukses: `client_disconnected_before_finish`, `transport_error_before_finish`, `transport_finish_timeout`, `transport_end_failed` (respons di-destroy, iterator ditutup). **Proxy tidak pernah mengklaim penerimaan klien**; outcome sukses bernama `server_completed`, bukan `delivered` (R4).
14. **Outcome tercatat hanya bila ack `ok === true`** (R1). `false`/`null`/`undefined`/ACK rusak/exception/timeout = `outcome_unrecorded` di log operasional, pada semua jalur (`server_completed`, `denied_at_revalidation`, `source_failed`, `denied_at_final_check`, putus/gagal transport). Kegagalan pencatatan outcome **tidak** memicu pengiriman ulang dan tidak mengubah status respons.
15. Log operasional hanya `{corr, event, code, bytes}` (P13). Tolak seragam 403 untuk case milik orang lain dan case tidak ada (P03).
16. **F03 — satu lifecycle finalizer idempoten** setelah intent di-ack. Pengamatan transport milik proxy (`error`, `close`) dipasang **sebelum** validasi #2, `writeHead`, dan `write`. Setiap penantian (`iter.next()`, `drain`, `finish`) berbatas waktu (`sourceTimeoutMs`, `drainTimeoutMs`, `finishTimeoutMs`) dan dibangunkan oleh `error`/`close` asinkron, sehingga tidak ada `error` tanpa listener yang melempar di luar promise. `writeHead` melempar → `transport_head_failed` (0 byte, tanpa 200). Potongan bukan `Buffer`/`Uint8Array`/`string` → `source_invalid_chunk` (sebelum `writeHead` untuk potongan pertama). `iter.next()` tidak kunjung selesai → `source_stalled`. Error/close selama streaming → `transport_error` / `client_disconnected`. Exception tak terduga → `exception_before_first_byte` / `exception_partial`. Finalizer menghentikan byte baru, menutup iterator dengan batas `cleanupTimeoutMs` (`sourceCleanup`: `closed`/`failed`/`timeout`/`not_needed`), men-destroy respons yang belum selesai, lalu mengirim audit outcome **tepat sekali** (atau `outcome_unrecorded`). Tidak ada 200 baru atau pengiriman ulang.
17. **Kepemilikan listener (F03):** setelah finalisasi, listener `drain`/`finish`/`close` milik proxy = 0. **Tepat satu** listener `error` milik proxy (ditandai `LIFECYCLE_OWNED`) sengaja tetap terpasang sebagai sink agar `error` susulan tidak menjatuhkan proses. Ini residual yang dinyatakan, bukan "semua listener bersih". Listener platform tidak pernah dilepas (uji F03 (h)).
18. **F04 (13 Des 2026, closure review 7646351724):**
    - Validasi #1 berbatas `repoTimeoutMs` (bawaan 5 dtk) → 503 `repo_timeout`, tanpa audit (intent belum ada).
    - Validasi #2/#3 berjalan lewat penantian lifecycle: `error`/`close` selama repositori tertunda langsung membangunkan penantian → outcome `*_before_first_byte`; repositori macet → `revalidation_stalled` / `final_check_stalled`, 503, nol byte, iterator ditutup bila sudah dibuka.
    - Pemasangan listener lifecycle gagal setelah intent di-ack → outcome `lifecycle_attach_failed` tepat sekali, 503, nol byte, sumber tidak dibuka. Listener `error` dipasang lebih dulu; bila hanya `close` yang gagal, sink `error` tetap ada. Bila `res.on('error')` sendiri gagal, sink tidak bisa dipasang dan `error` susulan tetap unhandled (residual, diuji eksplisit pada 3a).
    - Tipe potongan: diterima `string`, `Uint8Array` (termasuk `Buffer`), `ArrayBuffer`; ditolak `source_invalid_chunk`: typed array lain (mis. `Uint16Array`), `DataView`, `SharedArrayBuffer`.
    - Penolakan terlambat (setelah timeout) dari `iter.next()`, `iter.return()`, repositori, dan ACK outcome: tidak ada unhandled rejection (dipantau `process.on('unhandledRejection')`), outcome tetap tepat sekali.
    - **HTTP loopback** (`http.createServer` + `http.request`, 127.0.0.1, port acak, socket TCP nyata): L1 sukses `finish` nyata; L2–L5 klien memutus koneksi saat potongan pertama/validasi #2/validasi #3 tertunda atau setelah potongan pertama; L6 repositori macet → klien menerima 503 kosong; L7 penolakan sumber terlambat. Pada socket nyata, pemutusan klien muncul sebagai `close` (bukan `error`), sehingga cabang `transport_error_before_first_byte` hanya dibuktikan di mock.
19. Tanpa cache: setiap unduhan = audit intent baru + **15 lookup (3×5)** (P01, P10).

## Kontrol negatif

| ID | Mutasi | Uji yang wajib gagal |
|---|---|---|
| NC1 | `await auditGate(...)` diganti fire-and-forget | P01 (urutan ack→byte), P07 |
| NC2 | Validasi #2 dihapus (`scope2 = scope`) | P09 |
| NC3 | Repositori dibungkus cache (lookup tidak hidup) | P04 |
| NC4 | ACK outcome diabaikan (`recorded = true`) | R1 |
| NC5 | Validasi final #3 dihapus (`scope3 = intent`) | R2 |
| NC6 | Cap waktu lama: jam dibaca sekali sebelum lookup (`clock: now` → nilai beku) | F01 (batas tepat saat lookup final) |
| NC7 | `res.end()` dianggap `finish` | F02 (`close` sebelum `finish`) |
| NC8 | Pengamatan `error` lifecycle dihapus (`res.on('error', onError)`) | F03 (a): `error` saat backpressure menjadi unhandled dan penantian tidak terbangun → outcome `transport_stalled`, `unhandled=2` |
| NC9 | Penyebab putus sebelum byte pertama disamakan (selalu `client_disconnected_before_first_byte`) | F04 1a |
| NC10 | Event transport saat validasi #2 diabaikan | F04 2a (menjadi `denied_at_revalidation` 403) |
| NC11 | Kegagalan pasang listener tanpa outcome | F04 3a (outcome tidak terkirim) |

Mutan dibuat dari teks sumber saat uji berjalan; kode produksi tidak punya flag "unsafe". Setiap mutan wajib membuat uji terkait **gagal pada assertion keamanan**: titik mutasi diverifikasi ada sebelum impor, dan penolakan hanya diterima bila berupa `AssertionError` (error setup/sintaks membuat kontrol negatif gagal). `SHOW_NC=1` mencetak assertion yang gagal per mutan.

## Batasan yang tetap berlaku

- **Sumber yang tidak kunjung selesai (F03 (g), residual terukur):** proxy berhenti menunggu setelah `sourceTimeoutMs` (bawaan 30 dtk) dan cleanup setelah `cleanupTimeoutMs` (bawaan 5 dtk). Untuk async generator yang sedang tertunda, `return()` mengantre di belakang `next()` yang macet, jadi cleanup dapat berakhir `timeout` dan sumber tetap menggantung di luar kendali proxy. Hasil itu dicatat di `sourceCleanup`, bukan disembunyikan.
- **Sink `error` milik proxy** tetap terpasang selama objek respons hidup (satu per respons).
- Mock EventEmitter menghitung `error` tanpa listener sebagai `unhandled` (di Node nyata akan melempar). **F04:** perilaku HTTP/TCP nyata kini diuji lewat loopback lokal (L1–L7), tetapi bukan Cloud Functions/Cloud Run, load balancer, CDN, HTTP/2, atau jaringan antarmesin.

- **Race sisa (P09/R2/S12) — dinyatakan eksplisit:** validasi final memperkecil jendela hingga antara selesainya validasi #3 dan `writeHead`, tetapi **tidak** membuat pencabutan atomik. Pencabutan yang terjadi setelah validasi #3 (termasuk selama streaming) tidak menghentikan respons yang sedang berjalan. Salinan yang sudah diterima klien **tidak bisa ditarik kembali**. Ini perlu safeguard kontrak/operasional, bukan janji teknis.
- **Race lookup nonatomik (F01):** lima lookup tidak dibaca dalam satu transaksi; dokumen bisa berubah di antara lookup. Jam dibaca setelah lookup terakhir sehingga kedaluwarsa tidak terlewati, tetapi pencabutan di antara lookup hanya dibatasi oleh validasi #2/#3, tidak dihilangkan.
- **Penerimaan klien tidak dapat dibuktikan** dari sisi server: `end()` = diminta; `finish` = server menyerahkan seluruh respons ke OS/transport; keduanya bukan bukti klien menerima. Mock juga tidak membuktikan perilaku buffer TCP/CDN nyata.
- **P14 sisi rules** (baca langsung saat kill switch) dibuktikan di R3-ROLLBACK PR #28, bukan di suite ini. Regresi admin/crew juga di suite rules.
- Mock tidak membuktikan perilaku Cloud Functions/Cloud Run nyata (timeout platform, retry, IAM service account, header yang ditambah CDN). Itu gerbang uji berikutnya setelah keputusan Direktur soal anggaran Blaze.
- S12, S14, S16/S30/S44, dan UI/migrasi `sharedWith` tetap terbuka.
- Produksi butuh keputusan Direktur: register privat dasar hukum/purpose, retensi audit, residensi data, IAM, billing.

## Rollback

Tidak ada perubahan produksi. Mencabut paket ini = revert PR (berkas baru + satu baris script `npm test`).
