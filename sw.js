// Service worker sederhana agar website OSC bisa dipasang sebagai aplikasi.
// SW-RESILIENCE-01 REV02: hanya navigasi; tidak ada CacheStorage. Bila jaringan gagal -> halaman offline 503, no-store, no-referrer,
// tautan coba lagi manual (GET) ke path yang sama dengan HANYA parameter publik yang diizinkan (lang, daftar); parameter lain/teks bebas/fragmen dibuang.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ROLES = ['crew', 'principal', 'darat', 'klien'];
// REV02: hasil selalu URL absolut di origin sendiri; path dengan // atau \ di depan dirapatkan; daftar hanya enum peran portal.
const safeRetry = raw => {
  const root = self.location.origin + '/';
  let u; try { u = new URL(raw); } catch (e) { return { href: root, dropped: true }; }
  if (u.origin !== self.location.origin) return { href: root, dropped: true };
  const path = '/' + u.pathname.replace(/^[\/\\]+/, '');
  const keep = new URLSearchParams(); let dropped = !!u.hash || path !== u.pathname;
  for (const [k, v] of u.searchParams) {
    if (k === 'lang' && (v === 'id' || v === 'en') && !keep.has('lang')) keep.set('lang', v);
    else if (k === 'daftar' && path === '/portal/' && ROLES.includes(v) && !keep.has('daftar')) keep.set('daftar', v);
    else dropped = true;
  }
  let f; try { const q = keep.toString(); f = new URL(path + (q ? '?' + q : ''), self.location.origin); } catch (e) { return { href: root, dropped: true }; }
  if (f.origin !== self.location.origin) return { href: root, dropped: true };
  return { href: f.href, dropped };
};
const offlinePage = raw => { const r = safeRetry(raw); return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Tidak ada koneksi / Offline — OSC</title>'
  + '<style>body{font-family:system-ui,sans-serif;margin:0;padding:32px 20px;color:#0b2545;background:#f5f7fb;line-height:1.6}main{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;box-shadow:0 6px 20px rgba(11,37,69,.12)}a.btn{display:inline-block;margin-top:12px;padding:12px 20px;border-radius:8px;background:#0b3d91;color:#fff;font-weight:700;text-decoration:none}a.btn:focus-visible{outline:3px solid #c9a227;outline-offset:2px}</style></head>'
  + '<body><main role="main"><h1>Tidak ada koneksi internet</h1><p>Halaman PT Osher Samudra Crewing belum dapat dimuat. Periksa koneksi Anda, lalu coba lagi. Tidak ada data yang dikirim ulang secara otomatis.</p>'
  + '<p lang="en"><strong>No internet connection.</strong> The page could not be loaded. Check your connection and try again. Nothing is resent automatically.</p>'
  + (r.dropped ? '<p>Filter, pencarian, atau isian pribadi tidak disertakan saat mencoba lagi. / Filters, searches or private entries are not included when retrying.</p>' : '')
  + '<a class="btn" rel="noreferrer" href="' + esc(r.href) + '">Coba lagi / Try again</a></main></body></html>'; };
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(offlinePage(e.request.url), {
      status: 503, statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
    })));
  }
});
