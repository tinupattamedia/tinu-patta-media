/* OSC — Persetujuan analitik (Basic Consent Mode v2), issue #6.
 * - Sebelum ada pilihan "Terima analitik": GTM/GA4 TIDAK dimuat, tidak ada event yang diantrekan.
 * - Terima: consent default (semua ditolak) → update analytics_storage granted (iklan tetap denied) → muat GTM sekali.
 * - Tolak / tarik persetujuan: simpan "denied", hapus cookie analitik (_ga, _gid, _gat*), muat ulang halaman tanpa GTM.
 * - Halaman dengan <script src="/consent.js" data-analytics="off"> (portal) tidak pernah memuat analitik.
 * Tidak menyimpan pengenal apa pun di catatan persetujuan. */
(function () {
  'use strict';
  var GTM_ID = 'GTM-T5CCMBXD';
  var KEY = 'osc-consent';
  var NOTICE_VERSION = '2026-12-01';
  var MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
  var me = document.currentScript;
  var analyticsAllowedHere = !(me && me.getAttribute('data-analytics') === 'off');

  var TXT = {
    id: {
      title: 'Privasi Anda',
      body: 'Kami menggunakan penyimpanan yang diperlukan untuk fungsi situs dan keamanan akun. Dengan izin Anda, kami menggunakan Google Analytics untuk memahami penggunaan situs dan memperbaiki layanan. Analitik bersifat opsional. Menolak tidak menghalangi layanan atau portal. Anda dapat mengubah pilihan kapan saja melalui Pengaturan privasi.',
      accept: 'Terima analitik', reject: 'Tolak analitik', settings: 'Pengaturan privasi',
      on: 'Analitik diizinkan', off: 'Analitik nonaktif', label: 'Pilihan privasi'
    },
    en: {
      title: 'Your privacy',
      body: 'We use essential storage for website functionality and account security. With your permission, we use Google Analytics to understand website usage and improve our services. Analytics is optional. Declining does not prevent access to our services or portal. Change your choice at any time in Privacy settings.',
      accept: 'Accept analytics', reject: 'Reject analytics', settings: 'Privacy settings',
      on: 'Analytics allowed', off: 'Analytics off', label: 'Privacy choices'
    }
  };

  var memoryChoice = null; // dipakai bila localStorage tidak tersedia (pilihan hanya berlaku di halaman ini)
  var storageOk = true;

  function readChoice() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { storageOk = false; return memoryChoice; }
    if (!raw) return memoryChoice;
    try {
      var c = JSON.parse(raw);
      if (!c || (c.decision !== 'granted' && c.decision !== 'denied')) return null;
      if (c.notice !== NOTICE_VERSION) return null;
      if (typeof c.ts !== 'number' || Date.now() - c.ts > MAX_AGE_MS || c.ts > Date.now() + 60000) return null;
      return c.decision;
    } catch (e) { return null; }
  }

  function saveChoice(decision) {
    memoryChoice = decision;
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, decision: decision, ts: Date.now(), notice: NOTICE_VERSION })); }
    catch (e) { storageOk = false; }
  }

  // gtag aman: tidak mengantrekan apa pun sebelum analitik diizinkan (tidak ada replay event pra-persetujuan).
  var loaded = false;
  window.dataLayer = window.dataLayer || [];
  function realGtag() { window.dataLayer.push(arguments); }
  window.gtag = function () {
    if (!loaded || !analyticsAllowedHere || readChoice() !== 'granted') return;
    realGtag.apply(null, arguments);
  };

  function loadAnalytics() {
    if (loaded || !analyticsAllowedHere) return;
    loaded = true;
    realGtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      wait_for_update: 500
    });
    realGtag('set', 'ads_data_redaction', true);
    realGtag('consent', 'update', { analytics_storage: 'granted' });
    realGtag('js', new Date());
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
    (document.head || document.documentElement).appendChild(s);
  }

  function clearAnalyticsCookies() {
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return /^(_ga|_ga_.+|_gid|_gat.*|_gcl_.+)$/.test(n); });
    var host = location.hostname;
    var domains = ['', host, '.' + host];
    var parts = host.split('.');
    if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
    names.forEach(function (n) {
      domains.forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : '');
      });
    });
  }

  function lang() { return (document.documentElement.lang || 'id').slice(0, 2) === 'en' ? 'en' : 'id'; }

  // ---------- Tampilan ----------
  var css = '' +
    '.osc-cc{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:720px;margin:0 auto;background:#fff;color:#0b1630;border:1px solid #dfe5f1;border-top:4px solid #c99a2e;border-radius:12px;box-shadow:0 10px 30px rgba(11,36,102,.25);padding:16px;font:14px/1.5 Inter,system-ui,sans-serif}' +
    '.osc-cc h2{margin:0 0 6px;font:700 16px Montserrat,Inter,sans-serif;color:#0b2466}' +
    '.osc-cc p{margin:0 0 12px}' +
    '.osc-cc .osc-cc-b{display:flex;gap:8px;flex-wrap:wrap}' +
    '.osc-cc button{flex:1 1 160px;min-height:44px;border-radius:8px;font:700 14px Montserrat,Inter,sans-serif;cursor:pointer;border:2px solid #0b2466;background:#0b2466;color:#fff}' +
    '.osc-cc button:focus-visible,.osc-cc-link:focus-visible{outline:3px solid #c99a2e;outline-offset:2px}' +
    '.osc-cc .osc-cc-st{margin:10px 0 0;font-size:13px;color:#4a5672}' +
    '.osc-cc-link{background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}' +
    '.osc-cc-float{position:fixed;left:12px;bottom:12px;z-index:2147482999;background:#fff;color:#0b2466;border:1px solid #dfe5f1;border-radius:8px;padding:6px 10px;font-size:12px}' +
    '@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .osc-cc{background:#0b1630;color:#eaf0fb;border-color:#24345e}:root:not([data-theme=light]) .osc-cc h2{color:#e8c164}:root:not([data-theme=light]) .osc-cc .osc-cc-st{color:#b8c3dc}}' +
    ':root[data-theme=dark] .osc-cc{background:#0b1630;color:#eaf0fb;border-color:#24345e}:root[data-theme=dark] .osc-cc h2{color:#e8c164}';

  var banner = null, footLink = null, lastFocus = null;

  function render() {
    var t = TXT[lang()];
    if (footLink) { footLink.textContent = t.settings; }
    if (!banner) return;
    banner.setAttribute('aria-label', t.label);
    banner.querySelector('h2').textContent = t.title;
    banner.querySelector('p').textContent = t.body;
    banner.querySelector('[data-c=granted]').textContent = t.accept;
    banner.querySelector('[data-c=denied]').textContent = t.reject;
    var st = banner.querySelector('.osc-cc-st'), c = readChoice();
    st.textContent = c ? (c === 'granted' ? t.on : t.off) : '';
    st.hidden = !c;
  }

  function closeBanner() {
    if (banner) { banner.remove(); banner = null; }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function openBanner() {
    if (banner) { banner.querySelector('button').focus(); return; }
    lastFocus = document.activeElement;
    banner = document.createElement('section');
    banner.className = 'osc-cc';
    banner.setAttribute('role', 'region');
    banner.setAttribute('lang', lang());
    banner.innerHTML = '<h2></h2><p></p><div class="osc-cc-b"><button type="button" data-c="granted"></button><button type="button" data-c="denied"></button></div><p class="osc-cc-st" aria-live="polite" hidden></p>';
    banner.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { choose(b.getAttribute('data-c')); });
    });
    banner.addEventListener('keydown', function (e) { if (e.key === 'Escape' && readChoice()) closeBanner(); });
    document.body.appendChild(banner);
    render();
  }

  function choose(decision) {
    var before = readChoice();
    saveChoice(decision);
    closeBanner();
    if (decision === 'granted') { loadAnalytics(); return; }
    clearAnalyticsCookies();
    if (loaded || before === 'granted') { location.reload(); }
  }

  function mountUi() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    footLink = document.createElement('button');
    footLink.type = 'button';
    footLink.className = 'osc-cc-link';
    footLink.addEventListener('click', openBanner);
    var footer = document.querySelector('footer');
    if (footer) { footer.appendChild(document.createTextNode(' · ')); footer.appendChild(footLink); }
    else { footLink.className += ' osc-cc-float'; document.body.appendChild(footLink); }
    render();
    if (!readChoice()) openBanner();
    new MutationObserver(function () { if (banner) banner.setAttribute('lang', lang()); render(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  // Sinkron antar-tab
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    var c = readChoice();
    if (c === 'granted') { closeBanner(); loadAnalytics(); }
    else if (loaded) { clearAnalyticsCookies(); location.reload(); }
    else { render(); }
  });

  window.OSCConsent = { open: function () { if (document.body) openBanner(); }, state: readChoice, version: NOTICE_VERSION };

  if (!analyticsAllowedHere) return; // portal: analitik mati, tidak perlu banner
  if (readChoice() === 'granted') loadAnalytics();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUi);
  else mountUi();
})();
