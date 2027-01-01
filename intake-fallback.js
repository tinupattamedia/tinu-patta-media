/* OSC-INTAKE-01 r0 — bantuan jujur untuk tombol email (progressive enhancement).
   Tanpa jaringan, tanpa penyimpanan (cookie/localStorage), tanpa pelacakan, tanpa data pribadi.
   Untuk setiap tautan mailto ke alamat resmi OSC: tambah keterangan "membuka aplikasi email, belum terkirim"
   + tombol salin alamat dan (bila ada) salin draf, untuk perangkat tanpa aplikasi email. */
(function () {
  'use strict';
  var ADDR = 'recruitment@osc-crew.com';
  var T = {
    id: { note: 'Membuka aplikasi email Anda — belum terkirim. OSC baru menerima setelah email Anda terkirim ke ' + ADDR + '. Tidak ada aplikasi email?',
          addr: 'Salin alamat', draft: 'Salin draf', ok: 'Disalin', fail: 'Salin manual: ', okMsg: 'Disalin. Tempel di email baru lalu kirim; terkirim dari email Anda belum berarti sudah diterima dan diverifikasi OSC.', failMsg: 'Tidak bisa menyalin otomatis — pilih teks di bawah lalu salin manual.' },
    en: { note: 'Opens your email app — not sent yet. OSC receives it only after your email is sent to ' + ADDR + '. No email app?',
          addr: 'Copy address', draft: 'Copy draft', ok: 'Copied', fail: 'Copy manually: ', okMsg: 'Copied. Paste into a new email and send it; sent from your email does not yet mean received and verified by OSC.', failMsg: 'Could not copy automatically — select the text below and copy it manually.' }
  };
  function lang() { return (document.documentElement.lang || 'id').toLowerCase().indexOf('en') === 0 ? 'en' : 'id'; }
  function parse(href) {
    var q = href.split('?')[1] || '', out = { subject: '', body: '' };
    q.split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      var k = kv.slice(0, i).toLowerCase(), v = kv.slice(i + 1);
      try { v = decodeURIComponent(v); } catch (e) { return; }
      if (k === 'subject' || k === 'body') out[k] = v;
    });
    return out;
  }
  function copy(text, btn, label) {
    var done = function (ok) { btn.textContent = ok ? T[lang()].ok : label(); var st = btn.parentNode.querySelector('.mh-status'); if (st) st.textContent = ok ? T[lang()].okMsg : T[lang()].failMsg; if (!ok) { var s = btn.parentNode.querySelector('.mh-manual'); if (s) { s.hidden = false; s.textContent = T[lang()].fail + text; } } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback(text)); });
    else done(fallback(text));
  }
  function fallback(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); return ok;
  }
  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; }
  function btn() { var b = mk('button', 'mh-btn'); b.type = 'button';
    b.style.cssText = 'font:inherit;font-weight:600;min-height:44px;padding:0 14px;margin:4px 4px 0 0;border:2px solid #0b1f4d;border-radius:8px;background:#fff;color:#0b1f4d;cursor:pointer';
    return b; }
  function enhance(a) {
    if (a.getAttribute('data-mh') === '1' || a.closest('[data-mh-skip]') || a.closest('noscript')) return;
    var href = a.getAttribute('href') || ''; if (href.toLowerCase().indexOf('mailto:' + ADDR) !== 0) return;
    a.setAttribute('data-mh', '1');
    var m = parse(href), draftText = (m.subject ? 'Kepada/To: ' + ADDR + '\nSubjek/Subject: ' + m.subject + '\n\n' : '') + m.body;
    var p = mk('p', 'note mailhelp'); p.style.marginTop = '8px';
    var note = mk('span', 'mh-note'); p.appendChild(note); p.appendChild(document.createTextNode(' '));
    var b1 = btn(); p.appendChild(b1);
    var b2 = null; if (m.subject || m.body) { p.appendChild(document.createTextNode(' ')); b2 = btn(); p.appendChild(b2); }
    var man = mk('span', 'mh-manual'); man.hidden = true; man.style.display = 'block'; man.style.userSelect = 'all'; man.style.whiteSpace = 'pre-wrap'; man.style.wordBreak = 'break-word'; p.appendChild(man);
    var st = mk('span', 'mh-status'); st.setAttribute('role', 'status'); st.setAttribute('aria-live', 'polite'); st.className = 'mh-status'; p.appendChild(st);
    var paint = function () { var L = T[lang()]; note.textContent = L.note; b1.textContent = L.addr; if (b2) b2.textContent = L.draft; };
    paint();
    b1.addEventListener('click', function () { copy(ADDR, b1, function () { return T[lang()].addr; }); });
    if (b2) b2.addEventListener('click', function () { copy(draftText, b2, function () { return T[lang()].draft; }); });
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    var host = a.closest('.btns') || a;
    if (host.getAttribute('data-mh-host') === '1') return;                         // satu keterangan per kelompok tombol
    host.setAttribute('data-mh-host', '1'); host.parentNode.insertBefore(p, host.nextSibling);
  }
  function run() { Array.prototype.forEach.call(document.querySelectorAll('a[href^="mailto:"]'), enhance); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
