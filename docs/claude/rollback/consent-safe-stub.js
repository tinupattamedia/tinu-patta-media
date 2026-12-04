/* OSC — STUB ROLLBACK AMAN untuk /consent.js (issue #6, PR #22).
 * Dipakai HANYA bila consent.js PR #22 menyebabkan gangguan fungsi situs.
 * Prosedur: salin file ini menjadi /consent.js lewat PR baru (jangan revert PR #22,
 * karena revert memulihkan pemuatan GTM berbasis persetujuan).
 * Perilaku: tidak memuat GTM/GA4 dalam kondisi apa pun, tanpa UI/banner,
 * gtag() no-op, cookie analitik sisa dibersihkan. Tidak ada kode pemuat GTM di file ini. */
(function () {
  'use strict';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {};
  var me = document.currentScript;
  var onPortal = !!(me && me.getAttribute('data-analytics') === 'off');
  window.OSCConsent = { open: function () {}, state: function () { return null; }, version: 'stub', suspended: true };
  if (onPortal) return;
  try {
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return /^(_ga|_ga_.+|_gid|_gat.*|_gcl_.+)$/.test(n); });
    var host = location.hostname, parts = host.split('.');
    var domains = ['', host, '.' + host];
    if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
    names.forEach(function (n) {
      domains.forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (d ? '; domain=' + d : '');
      });
    });
  } catch (e) {}
})();
