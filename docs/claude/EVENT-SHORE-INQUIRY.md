# Event `shore_based_inquiry_click` — implementasi di branch (issue #15)

Acuan: spesifikasi final ChatGPT, issue #15 komentar 7339535909 (2 Des 2026), dan protokol v2.0 §5.
Status: **disiapkan di branch, bertumpuk di atas PR #22**. Selama Temporary Full GTM Block (#6) tidak ada event yang terkirim.

## Perubahan

- `shore-based/index.html`: satu handler pada CTA `#mail` mengirim 4 parameter string.
  - `sector`: diambil dari `data-sector` CTA. CTA generik tidak punya atribut ini, sehingga nilainya `unknown`. Nilai cadangan: `maritime_logistics`, `oil_gas_offshore`, `mining_energy`, `healthcare`, `banking_finance`, `industrial_services`.
  - `page_language`: `document.documentElement.lang` saat diklik (`id`/`en`).
  - `cta_position`: `data-cta-position="contact_section"`.
  - `inquiry_channel`: `data-inquiry-channel="email"`.
  - Nilai yang hilang atau tidak dikenal dinormalisasi menjadi `unknown`. Tidak ada PII, `generate_lead`, atau jalur pelacakan lain. Kegagalan analitik tidak menghalangi mailto.
- `consent.js` **tidak berubah**, sehingga `?v=20261203` tetap. Karena HTML `/shore-based/` berubah, rilis ini memakai manifest baru `docs/claude/release/manifest-20261204-inq.json`. `prod-check.cjs` menerima `RELEASE_ID` (default = `EXPECT_V`, jadi perilaku PR #22 tidak berubah).
- CI: langkah baru `tests/consent/inquiry-event.test.cjs`.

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
| Validasi DebugView keempat parameter | **Belum.** Butuh inventaris container GTM dan otorisasi reaktivasi terpisah (Kelas C) |

## Keterbatasan

- Bagian B mengganti `window.gtag` dengan perekam lokal. Ini membuktikan payload yang akan diserahkan halaman, bukan perilaku GTM/GA4 asli.
- Custom dimension GA4 belum didaftarkan (perubahan konfigurasi → Direktur).
- Klik email adalah micro-conversion, bukan RFQ terverifikasi.

## Rollback

Revert PR ini lewat PR. Hanya `/shore-based/` dan berkas uji/CI yang berubah. Tidak ada efek data karena tidak ada yang terkirim selama full block.
