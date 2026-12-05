# Event `shore_based_inquiry_click` — implementasi di branch (issue #15)

Acuan: spesifikasi final ChatGPT, issue #15 komentar 7339535909 (2 Des 2026), dan protokol v2.0 §5.
Status: **PR #24 (draft), base `gh-pages`**. Sejak 5 Des 2026 PR #22 sudah tayang (`ba398bc`) dan branch ini sudah digabung dengan gh-pages (`0226467`), sehingga diff PR hanya berisi paket ini. **RELEASE HOLD** sampai keputusan Direktur (review ChatGPT 7433222074). Selama Temporary Full GTM Block (#6) tidak ada event yang terkirim.

## Perubahan

- `shore-based/index.html`: satu handler pada CTA `#mail` mengirim 4 parameter string.
  - `sector`: diambil dari `data-sector` CTA. CTA generik tidak punya atribut ini, sehingga nilainya `unknown`. Nilai cadangan: `maritime_logistics`, `oil_gas_offshore`, `mining_energy`, `healthcare`, `banking_finance`, `industrial_services`.
  - `page_language`: `document.documentElement.lang` saat diklik (`id`/`en`).
  - `cta_position`: `data-cta-position="contact_section"`.
  - `inquiry_channel`: `data-inquiry-channel="email"`.
  - Nilai yang hilang atau tidak dikenal dinormalisasi menjadi `unknown`. Tidak ada PII, `generate_lead`, atau jalur pelacakan lain. Kegagalan analitik tidak menghalangi mailto.
- `consent.js` **tidak berubah**, sehingga `?v=20261203` tetap. Karena HTML `/shore-based/` berubah, rilis ini memakai manifest baru `docs/claude/release/manifest-20261204-inq.json`. `prod-check.cjs` menerima `RELEASE_ID` (default = `EXPECT_V`, jadi perilaku PR #22 tidak berubah).
- CI: langkah baru `tests/consent/inquiry-event.test.cjs`.
- Kontrol negatif `prod-check.negative.test.cjs` (+8 skenario, total 32):
  - kontrol positif: RELEASE_ID dengan manifest repo, dan dengan manifest sintetis;
  - wajib gagal: RELEASE_ID salah (manifest tidak ada); RELEASE_ID ≠ versi manifest;
  - wajib gagal, checksum tidak cocok di dua arah: manifest PR #22 vs situs PR #24, dan manifest PR #24 vs situs PR #22;
  - wajib gagal: EXPECT_V salah; fail-closed tanpa Playwright.

## Manifest rilis `20261204-inq`

| Berkas | SHA-256 | Dibanding rilis PR #22 (`20261203`) |
|---|---|---|
| `index.html` | `3865f494f007e535c46978966e652faa578e440f3ef149baea1a0c0a5559f6e4` | sama |
| `shore-based/index.html` | `dea8dbc31ea0f54bb1c6f37cacf0aa1a3505bfb2b53088798f7f74bfa96b48f7` | **berubah** |
| `portal/index.html` | `7ad97e79bf9297b63fd72146d9c93dfd0fb7e0eb49e7e5f0c8ce972e007b142b` | sama |
| `consent.js` | `df504885dccd83b4b2e23e091428cbda36d4ae6c7fdee3fbcd499dd23f184cbd` | sama |

CI memastikan manifest ini cocok dengan file di HEAD (langkah "Manifest rilis cocok").

## Verifikasi rilis (rencana, bukan perintah deploy)

Setelah ada keputusan rilis, jalankan pemicu darurat workflow dengan `expect_release=20261203`, `release_id=20261204-inq`. Ini setara dengan `EXPECT=release EXPECT_V=20261203 RELEASE_ID=20261204-inq node tests/consent/prod-check.cjs`. Hasilnya harus lulus. Kegagalan bukan izin otomatis untuk rollback.

## Acceptance criteria → bukti

| Kriteria (spesifikasi #15) | Bukti sintetis |
|---|---|
| 0 event selama full block, juga dengan persetujuan lama | Bagian A: dataLayer tidak bertambah, 0 permintaan analitik (pengunjung baru + granted lama) |
| 0 event sebelum persetujuan / setelah penolakan / setelah penarikan | Dicakup suite PR #22: `gtag()` tidak mengantrekan apa pun |
| 1 event per klik atau aktivasi keyboard | B1/B2 (desktop + ponsel 390 px) |
| Bahasa ID/EN benar saat klik | B3 |
| `sector` tetap `unknown` meski kartu dilihat atau di-scroll | B4 |
| Nilai tidak valid atau hilang → `unknown` | B6 (6 kasus) |
| Tanpa replay | B1: 0 event sebelum klik |
| mailto tetap berfungsi saat analitik gagal | A + B7 |
| Tanpa PII | B5: hanya 4 kunci, nilai dari daftar yang diizinkan, tanpa `@`/mailto |
| Validasi DebugView keempat parameter | **Di luar PR ini** (Kelas C, lihat di bawah) |

## Keterbatasan

- Bagian B mengganti `window.gtag` dengan perekam lokal. Ini membuktikan payload yang akan diserahkan halaman, bukan perilaku GTM/GA4 asli.
- Custom dimension GA4 belum didaftarkan.
- Klik email adalah micro-conversion, bukan RFQ terverifikasi.

## Pekerjaan Kelas C — terpisah, tanpa aktivasi

Ketiga pekerjaan ini bukan bagian PR #24. Masing-masing memerlukan keputusan Direktur dan tidak dilakukan oleh PR ini:
1. Inventaris container GTM-T5CCMBXD (butuh akses admin);
2. Validasi DebugView keempat parameter (butuh reaktivasi resmi GTM/GA4);
3. Pendaftaran GA4 Custom Dimension untuk `sector`, `page_language`, `cta_position`, `inquiry_channel` (perubahan konfigurasi).

## Rollback

Rollback **terbatas pada PR #24**: revert commit merge PR #24 lewat PR. PR #22 (Temporary Full GTM Block) **tidak** dibatalkan. Setelah revert, `/shore-based/` kembali ke manifest `20261203`. `consent.js` dan `?v` tidak berubah, jadi tidak perlu cache-busting. Tidak ada efek data karena tidak ada yang terkirim selama full block. Fungsi mailto tetap ada di kedua versi.
