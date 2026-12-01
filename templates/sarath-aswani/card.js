/* sarath-aswani — fills the hand-made card from INV.data (fields: register.js). Photos / artwork stay as they are. */
(function () {
  'use strict';
  INV.defaults = (window.INV_DEF || {}).defaults || {};
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var str = function (v) { return v == null ? '' : String(v); };
  function set(key, v) { all('[data-f="' + key + '"]').forEach(function (n) { if (n.textContent !== v) n.textContent = v; }); }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  var first = function (s) { return (str(s).trim()[0] || '').toUpperCase(); };
  /* image alt texts mention the couple: keep the originals so new names can be put in */
  var DEF = INV.defaults, alts = all('img[alt]').filter(function (i) { return i.alt; }).map(function (i) { return [i, i.alt]; });

  function render(d) {
    var g = str(d.groom), b = str(d.bride);
    set('groom', g); set('bride', b); set('couple', g + ' & ' + b); set('initials', first(g) + '&' + first(b));
    alts.forEach(function (x) { x[0].alt = x[1].split(DEF.groom).join(g).split(DEF.bride).join(b); });
    document.title = g + ' & ' + b + ' · Wedding Invitation';

    var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(str(d.date));
    if (m) {
      var mon = MONTHS[+m[2] - 1];
      set('dots', m[3] + ' · ' + m[2] + ' · ' + m[1]); set('weekday', INV.fmt.weekday(d.date));
      set('dayMonth', ord(+m[3]) + ' ' + mon); set('year', m[1]); set('day', m[3]); set('monthYear', mon + ' ' + m[1]);
      var t = INV.dt(d.date, d.time);
      if (t && t.getTime() !== window.__cdT) { window.__cdT = t.getTime(); if (window.__cdTick) window.__cdTick(); }
    }
    ['calendarNote', 'groomParents', 'groomHome', 'brideParents', 'brideHome', 'eventName', 'eventTime', 'eventPlace', 'venueAddress', 'closing']
      .forEach(function (k) { var v = str(d[k]); set(k, v); all('[data-f="' + k + '"]').forEach(function (n) { n.hidden = !v.trim(); }); });

    var vn = document.getElementById('vName'); if (vn) vn.innerHTML = INV.esc(d.venueName).replace(/\n/g, '<br>');

    /* phone: card number + both Call buttons */
    var ph = str(d.phone).trim(), tel = ph.replace(/[^\d+]/g, ''), vt = document.getElementById('vTel');
    if (vt) { vt.textContent = ph; vt.hidden = !tel; }
    all('a[href^="tel:"]').forEach(function (a) { a.href = 'tel:' + tel; if (a !== vt) a.style.display = tel ? '' : 'none'; });

    /* map: embedded map + both Directions buttons */
    var q = str(d.mapQuery).trim() || [str(d.venueName).replace(/\s+/g, ' '), d.venueAddress].filter(Boolean).join(' ');
    all('a[href*="google.com/maps"]').forEach(function (a) { a.href = INV.mapLink({ mapQuery: q }); });
    var fr = document.querySelector('.map iframe');
    if (fr) { var cur = ''; try { cur = new URL(fr.src).searchParams.get('q'); } catch (e) { /* ignore */ }
      if (cur !== q) fr.src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed'; }
  }

  INV.openFn = function () { if (window.__openCard) window.__openCard(); };   // editor "Next" opens the envelope
  var once = true;
  INV.on(function (d) { render(d); if (once) { once = false; if (INV.skip) INV.openFn(); } });
  INV.start();
})();
