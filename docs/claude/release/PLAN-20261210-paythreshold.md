# Rencana rilis — Skema pembayaran (PR #36, `20261210-paythreshold`)

Kebijakan Direktur (10 Des 2026 11.01 WITA): tagihan **≥ Rp100.000.000** dibayar **transfer langsung** ke rekening resmi PT Osher Samudra Crewing; **Midtrans hanya untuk tagihan < Rp100.000.000**.

## Keadaan produksi saat ini (dibaca 10 Des 2026 ±11.30 WITA, Dasbor Admin)
- Koleksi `invoices` berisi **2 tagihan uji Midtrans Rp10.000** (akun "Midtrans Review"). **Tidak ada** tagihan ≥ Rp100 juta, dan tidak ada link Midtrans untuk tagihan besar. Remediasi R4 tidak memerlukan pembatalan link.
- Koleksi `payAccounts` belum ada. Rekening resmi diisi Direktur lewat Portal setelah rilis. Nomor rekening **tidak** disimpan di repo, fixture, atau allowlist klien.

## Urutan rilis
1. **G1 Direktur** untuk PR #36 (kode + teks), lalu `[ChatGPT] APPROVED #36` di HEAD yang sama. CI wajib hijau: `consent`, `rules`, `bfcache-probe`, `old-tab-longrun`.
2. **Deploy rules dulu** (izin terpisah Direktur; lewat Firebase Console proyek `osc-portal-d2f7b` atau CLI Direktur). Rules baru kompatibel dengan frontend lama:
   - Tagihan < Rp100 juta tanpa `payMethod` (tagihan lama dan frontend lama) tetap sah.
   - Frontend lama tidak bisa membuat tagihan ≥ Rp100 juta (tidak punya `payMethod: 'direct'`/`destId`). Ini **ditolak**, sesuai yang diinginkan, sehingga tidak ada celah di antara dua deploy.
   - Dua tagihan uji Rp10.000 yang ada tetap bisa ditandai lunas atau dibatalkan.
   - Bukti: salin rules yang terpasang dari Console, bandingkan dengan `firebase/firestore.rules` di commit merge, catat waktu publikasi.
3. **Merge PR #36 ke gh-pages**, lalu tunggu Pages. Verifikasi manifest `20261210-paythreshold` (4/4 hash) dan run `consent-block` mode rilis.
4. **Direktur mendaftarkan rekening resmi OSC** di Portal (Admin → Tagihan → Rekening resmi OSC). Setiap simpan menulis log audit `payAccountsLog`, yang tidak bisa diubah atau dihapus.
5. **Uji sintetis di produksi** tanpa transaksi nyata: buat tagihan ≥ Rp100 juta ke akun principal uji, periksa tampilannya, lalu hapus. Jangan membayar dan jangan memakai data rekening atau tagihan sungguhan untuk uji selain rekening resmi yang memang didaftarkan Direktur.

## Rollback
- **Frontend saja:** revert merge commit. Rules baru tetap terpasang, dan frontend lama tetap aman (tagihan besar ditolak server).
- **Rules:** jangan kembalikan ke rules sebelum PR #36, karena rules lama menerima link Midtrans untuk tagihan besar. Bila rules baru bermasalah, pakai rules baru dengan penguncian tambahan (misalnya `allow create, update: if false` untuk `invoices` sementara), bukan rules lama.
- Bukti dibaca ulang setelah setiap deploy dan setiap rollback.

## Keputusan yang masih menunggu Direktur
1. Persetujuan G1 untuk kode dan teks instruksi transfer (ID/EN).
2. Izin terpisah untuk deploy Firestore rules.
3. Rekening resmi yang didaftarkan (bank dan nomor; atas nama PT Osher Samudra Crewing). Diisi langsung oleh Direktur di Portal.
4. Kebijakan biaya transfer dan kurs untuk principal luar negeri (siapa yang menanggung; mata uang tagihan). Belum dicantumkan di teks sampai diputuskan.
5. Konfirmasi bank OSC atas kanal yang tersedia (RTGS/BI-FAST/SWIFT, batas, jam operasional). Teks sengaja tidak menjanjikan kanal tertentu.

## Kontrol keuangan (R8–R11)
- **Terbit:** tagihan selalu terbit berstatus `unpaid` tanpa field bukti pelunasan.
- **Referensi bank kanonik (R13):** teks referensi dari mutasi diubah menjadi huruf besar A-Z/0-9 dengan pemisah '-', tanpa pemotongan (ditolak bila lebih dari 80). `bankRef == bankRefKey`. Klaim anti-replay `bankCredits/{destId}__{bankRef}` diberi namespace rekening tujuan, jadi nomor referensi yang kebetulan sama di bank lain tidak saling memblokir. Teks asli tetap tercatat di `paidNote`.
- **Lunas (transfer langsung):** satu batch berisi (1) jurnal `invoiceJournal` aksi `paid`, (2) klaim `bankCredits/{destId}__{bankRef}` yang hanya bisa dibuat sekali **per rekening tujuan** (anti duplikasi/replay; referensi yang sama di rekening berbeda dianggap transaksi berbeda), (3) tagihan `paid` dengan `bankRef`, `creditDate`, `receivedAmount == amount`, `verifiedBy`, dan `journalId`. Ketiganya saling dicek di rules.
- **Setelah lunas:** bukti tidak bisa diubah. Pembatalan hanya lewat jurnal `reverse` dengan alasan (≥5 karakter); bukti lama tetap tersimpan. Pelunasan ulang wajib memakai referensi bank baru. Tagihan transfer langsung yang punya jurnal tidak bisa dihapus. Jurnal dan `bankCredits` tidak bisa diubah atau dihapus.
- **Rekening dinonaktifkan:** syarat "aktif" hanya berlaku saat tagihan terbit. Tagihan yang sudah terbit menyimpan snapshot rekening yang dibekukan, dan tetap bisa direkonsiliasi atau dilunasi.
- **Log rekening:** setiap tulis rekening wajib membuat entri log **baru** di batch yang sama (`!exists` sebelum, isi identik; R12). `payAccountsLog` tidak bisa ditulis sendiri. Log wajib terikat dua arah dengan penulisan `payAccounts` di batch yang sama, dengan aksi `create`/`update` sesuai keadaan sebelumnya.
- **Kepemilikan rekening:** rekening hanya bisa **aktif** bila `ownershipVerified == true` dan ada `ownershipNote` (dokumen bank yang dicek Direktur). Ini **pernyataan operator, bukan bukti dari bank**. Verifikasi di luar sistem (rekening koran/konfirmasi bank) tetap menjadi syarat prosedur. Kontrol ganda (dua orang) bisa ditambahkan bila admin bertambah.

## Batasan yang diketahui
- Risiko bisnis yang tersisa: kendali tunggal (admin satu orang), biaya remitansi dan kurs untuk pembayaran luar negeri, jam batas (cut-off) bank, serta principal yang mungkin masih menyimpan tautan Midtrans lama (saat ini tidak ada tautan untuk tagihan besar).
- Akurasi referensi bank bergantung pada operator yang menyalin referensi mutasi dengan benar.
- `verifiedBy` adalah pernyataan admin, bukan bukti dari bank bahwa dana masuk. Pemeriksaan mutasi rekening OSC tetap wajib secara operasional.
- Kebijakan biaya transfer/kurs untuk pembayaran USD/luar negeri masih menunggu keputusan Direktur.
- Pemisahan tugas (pembuat ≠ pemverifikasi) belum mungkin karena admin Portal hanya satu (Direktur). Rules mencatat `verifiedBy` dan mewajibkan bukti kredit (`bankRef`, `creditDate`, `receivedAmount == amount`). Bukti transfer dari pengirim saja tidak cukup.
- Tidak ada akses otomatis ke mutasi bank; verifikasi dilakukan manual oleh Direktur.
