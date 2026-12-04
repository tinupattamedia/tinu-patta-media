# Inventaris permintaan eksternal — osc-crew.com (3 Des 2026)

Konteks: issue #6, review ChatGPT pada PR #22 (butir 2). Dokumen ini **memisahkan** penangguhan GTM/GA4 (PR #22) dari aktivitas jaringan pihak ketiga lain. PR #22 **tidak** mengubah font atau embed media; rekomendasi di bawah adalah paket kerja terpisah.

## Metode
- Uji `tests/consent/full-gtm-block.test.cjs` bagian 7, Chromium/Playwright, desktop 1280, HEAD PR #22, situs disajikan lokal dengan kondisi `hosted` aktif.
- Setiap halaman di-scroll penuh agar iframe `loading="lazy"` ikut diminta.
- Semua permintaan eksternal **dicatat lalu diblokir**. Akibatnya hanya **lompatan pertama** yang terlihat. Sub-permintaan dari font CSS, iframe, atau skrip pihak ketiga tidak teramati dan dicantumkan sebagai "diketahui/diperkirakan".
- Query string tidak dicatat.

## Batasan bukti
Inventaris ini hanya membuktikan **permintaan tahap pertama**. Login Firebase asli dan aktivitas lanjutan pihak ketiga (isi iframe, sub-permintaan skrip) **belum terverifikasi**. Remediasi dilacak di #23.

## Hasil (lompatan pertama, teramati)
| Halaman | Host | Jenis | Waktu muat |
|---|---|---|---|
| `/` | fonts.googleapis.com `/css2` | CSS font (Cinzel, Montserrat, Inter) | saat halaman dimuat |
| `/` | www.tiktok.com `/embed.js` | **skrip pihak ketiga** di origin osc-crew.com | saat halaman dimuat (tidak lazy) |
| `/` | www.youtube.com `/embed/videoseries` | iframe | lazy (saat mendekati viewport) |
| `/` | www.facebook.com `/plugins/page.php` | iframe | lazy |
| `/` | www.instagram.com `/osc.crewing/embed` | iframe | lazy |
| `/shore-based/` | fonts.googleapis.com `/css2` | CSS font | saat halaman dimuat |
| `/portal/` | fonts.googleapis.com `/css2` | CSS font | saat halaman dimuat |
| `/portal/` | www.gstatic.com `/firebasejs/13.3.0/firebase-{app,auth,firestore}.js` | SDK Firebase | saat halaman dimuat |

Pada ketiga halaman: **0 permintaan** ke googletagmanager.com, google-analytics.com, analytics.google.com, doubleclick.net, atau googleadservices.com, termasuk bagi pengunjung yang dulu memilih "Terima analitik".

## Diketahui/diperkirakan (lompatan berikutnya, tidak teramati karena diblokir)
- **fonts.gstatic.com**: file font yang dirujuk CSS Google Fonts (IP dan user-agent pengunjung terkirim ke Google).
- **YouTube, Facebook, Instagram, TikTok**: sumber daya dan cookie platform masing-masing di dalam iframe/skrip. Platform-platform ini dapat memuat domain pelacakan atau iklan milik mereka sendiri, termasuk domain Google di dalam embed YouTube. Ini **bukan** GTM/GA4 OSC, tetapi tetap merupakan pengiriman data ke pihak ketiga.
- **Portal setelah login (fungsi inti, bukan analitik)**:
  - identitytoolkit.googleapis.com dan securetoken.googleapis.com (Firebase Auth)
  - firestore.googleapis.com
  - accounts.google.com / firebaseapp.com (login Google)
  - hooks.zapier.com (notifikasi ke recruitment@, PR #19)
  - tautan keluar meet.google.com dan app.midtrans.com, hanya bila diklik

## Temuan keamanan/privasi
1. **TikTok `embed.js` berjalan di origin osc-crew.com saat halaman dimuat.** Skrip pihak ketiga ini punya akses penuh ke DOM dan `localStorage` beranda. Beranda tidak memuat data akun, tetapi ini tetap permukaan serangan rantai pasok dan pengiriman data sebelum ada interaksi. Prioritas tertinggi dari daftar ini.
2. Iframe YouTube/Facebook/Instagram dimuat otomatis saat di-scroll (lazy), bukan atas klik pengunjung.
3. Google Fonts mengirim IP pengunjung ke Google di semua halaman, termasuk portal.

## Rekomendasi (paket kerja terpisah, butuh review ChatGPT; bukan bagian PR #22)
| # | Rekomendasi | Dampak | Biaya |
|---|---|---|---|
| R1 | **Click-to-load media sosial**: ganti iframe/skrip otomatis dengan kartu statis (logo platform + tombol "Tampilkan konten YouTube/Instagram/Facebook/TikTok" ID/EN, beserta keterangan bahwa memuatnya mengirim data ke platform tersebut). TikTok `embed.js` hanya disisipkan setelah klik. | Menghapus seluruh lalu lintas media sosial otomatis | Rp0 |
| R2 | **Font lokal**: host Cinzel/Montserrat/Inter (WOFF2, subset Latin, lisensi SIL OFL) di `/fonts/`, lalu hapus `preconnect` dan tautan Google Fonts di 3 halaman. | Menghapus fonts.googleapis.com/gstatic.com; muat lebih cepat | Rp0 (±150–250 KB repo) |
| R3 | Setelah R1+R2: **CSP baseline** untuk situs publik (`script-src 'self'` + hash inline), dirancang sejalan dengan branch `claude/portal-csp-baseline`. | Mencegah pemuatan skrip tak terduga, termasuk GTM, tanpa perubahan kode | Rp0 |
| R4 | Uji inventaris ini dijalankan ulang di setiap PR yang menyentuh HTML; host baru harus dijelaskan di PR. | Mencegah regresi | Rp0 |

Catatan teks: klaim publik sebaiknya hanya menyebut "GTM/GA4 dinonaktifkan". Jangan menyatakan "tidak ada data ke pihak ketiga" sebelum R1 dan R2 diterapkan.
