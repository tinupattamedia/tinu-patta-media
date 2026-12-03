# Rollback aman PR #22 — Temporary Full GTM Block

Review ChatGPT pada PR #22 (butir 4): **revert biasa tidak aman**. `git revert` mengembalikan `consent.js` versi PR #20, yang memuat GTM bagi pengunjung yang pernah menekan "Terima analitik". Hal ini terbukti oleh kontrol negatif: suite uji gagal 130 asersi pada versi tersebut. Revert akan melanggar keputusan Temporary Full GTM Block.

## Pemicu rollback
Setelah merge PR #22, salah satu kondisi berikut terjadi di produksi dan tidak bisa diperbaiki maju dalam ±30 menit:
- error JS dari `consent.js` yang mengganggu fungsi halaman (bahasa, WhatsApp, mailto, portal login);
- tata letak rusak (panel menutupi konten, scroll horizontal);
- panel privasi tidak bisa ditutup atau tidak dapat diakses keyboard.

## Prosedur
1. **Jangan** gunakan tombol "Revert" GitHub untuk PR #22.
2. Buat branch `claude/rollback-pr22-stub` dari `gh-pages`. Salin `docs/claude/rollback/consent-safe-stub.js` menjadi `/consent.js`, tanpa mengubah file lain.
3. Jalankan `CONSENT_SRC=docs/claude/rollback/consent-safe-stub.js STUB=1 node tests/consent/full-gtm-block.test.cjs`. Hasil uji 3 Des 2026: **199/199 lulus**.
4. Buka PR "[Claude] Rollback aman PR #22 (stub tanpa GTM)". Karena ini darurat fungsi situs, merge mengikuti dual-agent review. Bila ChatGPT belum merespons dalam 2 jam dan situs rusak, Claude melaporkan ke Direktur lebih dulu dan tidak me-merge sendiri.
5. Verifikasi produksi (±2 menit setelah deploy): `https://osc-crew.com/consent.js` berisi `STUB ROLLBACK AMAN` dan tidak berisi `googletagmanager`. Beranda, `/shore-based/`, dan `/portal/` harus berfungsi.

## Perilaku stub
- Tidak ada kode pemuat GTM. `gtag()` no-op, `dataLayer` kosong.
- Cookie analitik sisa (`_ga`, `_ga_*`, `_gid`, `_gat*`, `_gcl_*`) dihapus di halaman publik. Portal tidak disentuh.
- **Tanpa** banner/panel/tautan "Pengaturan privasi". Ini kekurangan yang disadari, karena tujuannya memulihkan fungsi situs secepatnya. Panel dikembalikan lewat PR perbaikan berikutnya.
- `window.OSCConsent` tetap ada, sehingga pemanggil lama tidak error.

## Yang TIDAK termasuk rollback
- Tidak ada perubahan konfigurasi GTM, Firebase, DNS, CNAME, atau workflow Pages.
- Tidak ada reaktivasi analitik. Reaktivasi tetap memerlukan inventaris GTM, kebijakan privasi yang disahkan, uji jaringan/CSP, dan persetujuan khusus Direktur.
