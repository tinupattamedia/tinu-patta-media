# Audit keamanan Portal OSC — 30 November 2026

Disusun oleh: Claude (OSC Technical Development Agent)
Cakupan: `portal/index.html` (Portal OSC), aturan Firestore proyek `osc-portal-d2f7b`, website `osc-crew.com`.
Metode: tinjauan kode dan aturan, ditambah uji otomatis aturan Firestore (`firebase/test/rules.test.mjs`) yang dijalankan di GitHub Actions. Tidak ada data pribadi asli yang dipakai dalam pengujian.

Status per temuan memakai empat kategori protokol: **Berhasil** (ada bukti uji), **Dikembangkan**, **Belum diuji**, **Kendala**.

## Ringkasan arsitektur saat ini

| Komponen | Implementasi | Catatan |
|---|---|---|
| Hosting | GitHub Pages, branch `gh-pages`, domain osc-crew.com, HTTPS wajib | Situs statis, tidak bisa mengatur header HTTP sendiri |
| Autentikasi | Firebase Authentication (email/password, Google) | Admin = `tinupatta@gmail.com` dengan email terverifikasi |
| Database | Cloud Firestore, region asia-southeast2 (Jakarta), paket Spark | Semua otorisasi ditegakkan oleh aturan Firestore di server Google |
| Dokumen crew | Data URL base64 di sub-koleksi `crews/{uid}/files`, maks. 650 KB | Firebase Storage butuh paket Blaze |
| Pembayaran | Payment Link Midtrans ditempel admin pada tagihan | Belum ada webhook; status lunas diisi manual oleh admin |
| Konfigurasi Firebase | `apiKey` dan `appId` ada di kode publik | Normal untuk Firebase Web; keamanan bergantung pada aturan, bukan kerahasiaan key |

## Temuan dan tindakan

| # | Temuan | Risiko | Tindakan | Status |
|---|---|---|---|---|
| 1 | Pengguna bisa menambah field bebas pada dokumen `users`, `crews`, `requests` (tidak ada daftar field yang diizinkan) | Sedang — data sampah, penyamaran field seperti `approved` | Aturan usulan memakai `keys().hasOnly([...])` dan batas panjang teks | Berhasil — aktif di produksi, lulus uji CI dan uji langsung |
| 2 | Email pada profil tidak dicocokkan dengan email akun | Sedang — principal bisa menampilkan email perusahaan lain | Aturan usulan mewajibkan `email == request.auth.token.email` | Berhasil — aktif di produksi, lulus uji CI dan uji langsung |
| 3 | Principal dengan email belum terverifikasi bisa mengirim permintaan crew | Sedang — spam/permintaan palsu | Aturan usulan mewajibkan email terverifikasi untuk membuat `requests` | Berhasil — aktif di produksi, lulus uji CI dan uji langsung |
| 4 | Unggahan dokumen hanya dibatasi ukuran, tidak dibatasi jenis | Sedang — file HTML/skrip bisa disimpan lalu dibuka orang lain | Aturan usulan hanya menerima PDF/JPEG/PNG/WebP, dicek dari `type` dan awalan data URL | Berhasil — aktif di produksi, lulus uji CI dan uji langsung |
| 5 | Pengguna tidak bisa menghapus profilnya sendiri | Kepatuhan UU PDP No. 27/2022 (hak penghapusan) | Aturan usulan mengizinkan pemilik menghapus `users/{uid}` dan `crews/{uid}`; tombol "Hapus akun saya" tersedia di portal (PR #9) | Berhasil — diuji di UI dengan akun sintetis |
| 6 | Link pembayaran tagihan tidak dibatasi domain di server | Rendah (hanya admin yang menulis) — mencegah phishing bila akun admin disalahgunakan | Aturan usulan hanya menerima `https://app.midtrans.com/` dan `https://app.sandbox.midtrans.com/` | Berhasil — aktif di produksi, lulus uji CI dan uji langsung |
| 7 | Satu akun admin tunggal berbasis email | Sedang — bila akun Google admin diretas, seluruh data terbuka | Wajibkan verifikasi 2 langkah di akun Google admin; ke depan pindah ke custom claims dan peran staf terpisah | Belum diuji (perlu tindakan Direktur) |
| 8 | API key Firebase belum dibatasi referrer | Rendah–sedang — key bisa dipakai dari domain lain untuk membuat akun palsu | Key dibatasi ke `osc-crew.com/*`, `www.osc-crew.com/*`, `osc-portal-d2f7b.firebaseapp.com/*`, `osc-portal-d2f7b.web.app/*` (30 Nov 2026). Google mendeteksi pemakaian key untuk Geocoding, Places, Pub/Sub, dan Static Maps API yang tidak dipakai OSC — kemungkinan penyalahgunaan pihak luar; kini terblokir. App Check menyusul | Dikembangkan — pembatasan tersimpan, uji login dari osc-crew.com dan uji penolakan dari domain lain belum dilakukan; App Check belum |
| 9 | Tidak ada Content-Security-Policy | Sedang — memperkecil dampak XSS | GitHub Pages tidak mendukung header; rencana: `<meta http-equiv="Content-Security-Policy">` untuk portal (tanpa embed pihak ketiga) setelah daftar domain diuji | Dikembangkan |
| 10 | Status lunas diisi manual | Rendah — risiko salah tandai | Sudah ada keterangan lunas dan tombol "Batalkan lunas"; otomatisasi butuh webhook Midtrans di server (Cloud Functions/Blaze atau Cloudflare Worker) | Berhasil (fitur manual diuji di produksi 30 Nov 2026) |
| 11 | Dokumen identitas kandidat (paspor, buku pelaut) bisa dilihat principal setelah dibagikan | Kebijakan — perlu dasar persetujuan kandidat | Tambahkan persetujuan eksplisit kandidat per pembagian dan log akses; tinjau dengan Direktur | Belum diuji |
| 12 | Analitik GA4 aktif tanpa banner persetujuan | Kepatuhan PDP | Koordinasi dengan ChatGPT (pemilik domain GA4) untuk consent mode | Belum diuji |

## Cara aturan baru diterapkan

1. Uji otomatis di GitHub Actions harus lulus (workflow `Firestore rules tests`).
2. Direktur OSC memberi persetujuan pada pull request.
3. Claude menyalin `firebase/firestore.rules` ke Firebase Console → Firestore → Rules → Publikasikan, lalu menguji alur nyata dengan akun uji (daftar crew, unggah dokumen, permintaan principal, tagihan).
4. Bila ada gangguan, aturan baseline ada di commit pertama berkas ini dan bisa dipulihkan dalam satu menit.

## Hal yang tidak boleh masuk repository

Repository ini publik. Jangan menyimpan: data kandidat, password akun uji, kunci server Midtrans, token API, atau bukti pengujian berisi data pribadi. Konfigurasi Firebase Web (apiKey, appId) memang publik dan boleh ada di kode.

## Catatan kompatibilitas sebelum publikasi

- Portal menerima `accept=".pdf,image/*"`; foto HEIC/GIF dari ponsel akan ditolak aturan baru. Portal perlu menampilkan pesan yang jelas atau mengonversi ke JPEG sebelum unggah.
- Akun uji Midtrans (email belum diverifikasi) tetap bisa login dan membayar tagihan, tetapi tidak bisa mengirim permintaan crew baru.

## Uji langsung di produksi — 30 Nov 2026, 19.30 WITA

Dilakukan setelah publikasi aturan, dengan akun crew sintetis yang dibuat lalu dihapus kembali (profil, dokumen, dan akun Auth). Tidak ada data kandidat asli yang disentuh.

| Skenario | Hasil yang diharapkan | Hasil |
|---|---|---|
| Baca tagihan/profil crew tanpa login | Ditolak | 403 ✔ |
| Daftar dengan peran `admin` | Ditolak | 403 ✔ |
| Daftar dengan email yang beda dari akun | Ditolak | 403 ✔ |
| Daftar sebagai crew dengan data benar | Diizinkan | 200 ✔ |
| Crew membuat profil dengan status `diterima` | Ditolak | 403 ✔ |
| Crew membuat profil normal | Diizinkan | 200 ✔ |
| Crew menaikkan status sendiri | Ditolak | 403 ✔ |
| Unggah PDF | Diizinkan | 200 ✔ |
| Unggah file HTML | Ditolak | 403 ✔ |
| Crew membaca tagihan principal | Ditolak | 403 ✔ |
| Crew membuat permintaan crew (peran principal) | Ditolak | 403 ✔ |
| Crew menghapus profil & akunnya sendiri | Diizinkan | 200 ✔ |
| Admin membuka semua tab dasbor | Berhasil | ✔ |
| Admin batalkan lunas lalu tandai lunas dengan keterangan | Berhasil | ✔ |
| Pratinjau tampilan principal (tagihan + tombol Bayar) | Berhasil | ✔ |
