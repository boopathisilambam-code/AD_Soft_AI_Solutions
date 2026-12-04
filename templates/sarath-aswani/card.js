/* sarath-aswani (Blush Envelope) — fills the card from INV.data (fields: register.js). Artwork in assets/ stays fixed. */
(function () {
  'use strict';
  INV.defaults = (window.INV_DEF || {}).defaults || {};
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var str = function (v) { return v == null ? '' : String(v); };
  function set(key, v) { all('[data-f="' + key + '"]').forEach(function (n) { if (n.textContent !== v) n.textContent = v; }); }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  var first = function (s) { return (str(s).trim()[0] || '').toUpperCase(); };
  var DEF = INV.defaults;
  /* image alt texts mention the couple: keep the originals so new names can be put in */
  var alts = all('img[alt]').filter(function (i) { return i.alt; }).map(function (i) { return [i, i.alt]; });

  /* ---------- photos ---------- */
  var url = function (v) { return v ? INV.asset(v) : ''; };
  function photo(key, d, fallback) {
    var u = url(d[key]) || url(fallback) || url(DEF[key]);
    all('img[data-img="' + key + '"]').forEach(function (n) { if (u && n.src !== u) n.src = u; });
    return u;
  }
  function el(tag, attrs) { var n = document.createElement(tag); Object.keys(attrs).forEach(function (k) { if (attrs[k] !== '') n.setAttribute(k, attrs[k]); }); return n; }
  var galKey = null;
  function gallery(d, hero1, hero2, ev) {
    var G = (Array.isArray(d.gallery) ? d.gallery : []).filter(function (x) { return x && str(x.image).trim(); });
    var key = JSON.stringify([G, hero1, hero2, ev]);
    if (galKey === null) { galKey = JSON.stringify([(DEF.gallery || []), url(DEF.heroImage), url(DEF.heroImage2), url(DEF.eventPhoto)]); }
    if (key === galKey) return;                       // same photos as on screen (e.g. the default ones): nothing to do
    galKey = key;
    /* collage: first 3 photos (the 3rd, or a single one, spans the full width) */
    var box = document.querySelector('.gal');
    if (box) {
      box.textContent = '';
      G.slice(0, 3).forEach(function (x, i, a) {
        box.appendChild(el('img', { src: url(x.image), alt: str(x.caption), loading: 'lazy', class: i === 2 || a.length === 1 ? 'wide' : '' }));
      });
    }
    var sec = document.getElementById('moments'); if (sec) sec.style.display = G.length ? '' : 'none';
    /* scrolling strip: the other photos mixed with the front / event / collage photos (same order as the original card) */
    var t = document.getElementById('mqt');
    if (t) {
      var S = [hero1, hero2, ev].concat(G.slice(0, 3).map(function (x) { return url(x.image); })).filter(Boolean);
      var M = G.slice(3).map(function (x) { return url(x.image); }), L = [];
      for (var i = 0; i < Math.max(S.length, M.length); i++) { if (M[i]) L.push(M[i]); if (S[i]) L.push(S[i]); }
      t.textContent = '';
      L.concat(L).forEach(function (u) { t.appendChild(el('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' })); });
    }
  }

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
      .forEach(function (k) { var v = str(d[k]); set(k, v); all('[data-f="' + k + '"]').forEach(function (n) { n.style.display = v.trim() ? '' : 'none'; }); });

    var vn = document.getElementById('vName'); if (vn) vn.innerHTML = INV.esc(d.venueName).replace(/\n/g, '<br>');

    /* phone: card number + both Call buttons */
    var ph = str(d.phone).trim(), tel = ph.replace(/[^\d+]/g, ''), vt = document.getElementById('vTel');
    if (vt) vt.textContent = ph;
    all('a[href^="tel:"]').forEach(function (a) { a.href = 'tel:' + tel; a.style.display = tel ? '' : 'none'; });

    /* map: embedded map + both Directions buttons */
    var q = str(d.mapQuery).trim() || [str(d.venueName).replace(/\s+/g, ' '), d.venueAddress].filter(Boolean).join(' ');
    all('a[href*="google.com/maps"]').forEach(function (a) { a.href = INV.mapLink({ mapQuery: q }); });
    var fr = document.querySelector('.map iframe');
    if (fr) { var cur = ''; try { cur = new URL(fr.src).searchParams.get('q'); } catch (e) { /* ignore */ }
      if (cur !== q) fr.src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed'; }

    /* photos (an empty 2nd front photo repeats the first one) */
    var h1 = photo('heroImage', d), h2 = photo('heroImage2', d, d.heroImage || DEF.heroImage), ev = photo('eventPhoto', d);
    photo('groomPhoto', d); photo('bridePhoto', d); photo('venuePhoto', d);
    gallery(d, h1, h2, ev);

    if (window.__setMusic) window.__setMusic(url(d.music));
  }

  INV.openFn = function () { if (window.__openCard) window.__openCard(); };   // editor "Next" opens the envelope
  var once = true;
  INV.on(function (d) { render(d); if (once) { once = false; if (INV.skip) INV.openFn(); } });
  INV.start();
})();
