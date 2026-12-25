/* =========================================================
   INVITATION PLATFORM  (inv-platform.js)
   - Template registry (plug-in system)
   - Template settings (show/hide, order, category, featured) from Firestore
   - Popup editor: auto-generated form + live preview (customer + admin mode)
   - Cloudinary uploads (images + audio)
   - Firebase: publish, update, RSVP storage
   Public API: window.InvitationPlatform
   ========================================================= */
(function () {
  'use strict';

  const CFG = window.INV_CONFIG || {};
  const COL = CFG.collection || 'premiumInvitations';
  const LEADS = CFG.leadsCollection || 'invitationLeads';
  const SETTINGS = CFG.settingsCollection || 'templateSettings';
  const SITE = new URL(CFG.siteRoot || '.', document.baseURI).href;

  /* ---------------- helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  const setPath = (o, p, v) => {
    const ks = p.split('.'); const last = ks.pop();
    const t = ks.reduce((x, k) => (x[k] == null || typeof x[k] !== 'object' ? (x[k] = {}) : x[k]), o);
    t[last] = v;
  };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const mergeData = (base, over) => {
    const out = clone(base || {});
    (function walk(t, s) {
      for (const k of Object.keys(s || {})) {
        if (isObj(s[k]) && isObj(t[k])) walk(t[k], s[k]); else t[k] = clone(s[k]);
      }
    })(out, over || {});
    /* invitations saved before the rename still store the old heading "RSVP" */
    (function fix(o) { for (const k of Object.keys(o || {})) { if (isObj(o[k])) fix(o[k]); else if (/^rsvpTitle$/.test(k) && /^\s*rsvp\s*$/i.test(o[k])) o[k] = 'Join Us?'; } })(out);
    return out;
  };
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === false || v == null) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
    return n;
  };
  /* Sections the creator switched off (data._off = list of section selectors, e.g. ['#story']).
     Works for every template: the selectors are hidden inside the (same-origin) invitation frame. */
  /* A wrapper left with only its heading (e.g. "Wedding Details" after Ceremony and Reception are off) is hidden too. */
  const isHeading = (n) => /^(H[1-6]|P|HR|BR|HEADER|STYLE|SCRIPT)$/i.test(n.tagName) || n.tagName.toLowerCase() === 'svg'
    || /eyebrow|title|head|ornament|divider|kicker|sprig/i.test(n.getAttribute('class') || '');
  const hideEmptyWraps = (doc, off) => {
    doc.querySelectorAll('[data-inv-empty]').forEach((n) => n.removeAttribute('data-inv-empty'));
    const gone = new Set();
    off.forEach((t) => doc.querySelectorAll(t).forEach((n) => gone.add(n)));
    for (const n of gone) {   /* a Set also visits wrappers added during the loop */
      const p = n.parentElement;
      if (!p || /^(HTML|BODY|MAIN)$/.test(p.tagName) || gone.has(p)) continue;
      if (Array.from(p.children).every((c) => gone.has(c) || c.hidden || isHeading(c))) { p.setAttribute('data-inv-empty', ''); gone.add(p); }
    }
  };
  /* ---------------- common colours (every template) ----------------
     Saved in data._style. An empty value keeps the template's own colour. */
  const HEX = /^#[0-9a-f]{6}$/i;
  const BANNER = ':is(#hero,#s-hero,#cover,#s-cover,.hero,.cover,.banner,[class*="hero" i],[class*="banner" i],body>header,main>header)';
  const HEAD = ':is(h1,h2,h3,h4,h5,h6,[class*="title" i],[class*="heading" i])';
  const styleCss = (st) => {
    const c = (k) => (HEX.test((st || {})[k] || '') ? st[k] : '');
    const ink = (v) => `{color:${v}!important;-webkit-text-fill-color:${v}!important}`;
    const out = [];
    const a = c('bg1') || c('bg2'), b = c('bg2') || a;
    if (a) {
      const dir = ['180deg', '135deg', '90deg', '45deg'].includes(st.bgDir) ? st.bgDir : '180deg';
      out.push(`body,body [data-inv-bg]{background:linear-gradient(${dir},${a},${b})!important}`);
      out.push('body [data-inv-pbg="before"]::before,body [data-inv-pbg="after"]::after{background:transparent!important}');
    }
    if (c('text')) out.push(`body,body :is(p,li,span,div,label,small,strong,em,time,address,blockquote,td):not(button,button *,[data-inv-btn],[data-inv-btn] *)${ink(c('text'))}`);
    if (c('heading')) out.push(`:root body ${HEAD},:root body ${HEAD} *${ink(c('heading'))}`);
    if (c('banner')) out.push(`:root body ${BANNER},:root body ${BANNER} :not(button,button *,[data-inv-btn],[data-inv-btn] *)${ink(c('banner'))}`);
    /* buttons: normal and hover */
    const B = ':root body [data-inv-btn]', H = `${B}:is(:hover,:focus-visible)`;
    const fill = (v) => `{background:${v}!important;border-color:${v}!important}`;
    if (c('btnBg')) out.push(B + fill(c('btnBg')));
    if (c('btnText')) out.push(`${B},${B} *${ink(c('btnText'))}`);
    if (c('btnHoverBg')) out.push(H + fill(c('btnHoverBg')));
    else if (c('btnBg')) out.push(`${H}{filter:brightness(.9)}`);
    if (c('btnHoverText')) out.push(`${H},${H} *${ink(c('btnHoverText'))}`);
    return out.join('\n');
  };
  /* mark what takes the new colours: every block that paints its own background, and every button.
     Banner / envelope photos and fixed overlays stay as they are. */
  const KEEP_PHOTO = `${BANNER},[id*="intro" i],[class*="intro" i],[id*="envelope" i],[class*="envelope" i],[class*="gallery" i] *`;
  const painted = (cs) => cs.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(cs.backgroundColor);
  const BTN = 'button,input[type="submit"],input[type="button"],[role="button"],a';
  const tagColours = (doc, st) => {
    const has = (...k) => k.some((x) => HEX.test((st || {})[x] || ''));
    const view = doc.defaultView;
    if (has('btnBg', 'btnText', 'btnHoverBg', 'btnHoverText', 'text', 'banner')) {
      doc.querySelectorAll(BTN).forEach((n) => {
        if (n.hasAttribute('data-inv-btn') || n.querySelector('img,video') || n.offsetHeight > 120) return;
        const cs = view.getComputedStyle(n);
        if (cs.backgroundImage.includes('url(')) return;
        /* a plain text link is not a button */
        if (n.tagName === 'A' && !/btn|button/i.test(n.getAttribute('class') || '') && !painted(cs) && !parseFloat(cs.borderTopWidth)) return;
        n.setAttribute('data-inv-btn', '');
      });
    }
    if (!has('bg1', 'bg2')) {
      doc.querySelectorAll('[data-inv-bg],[data-inv-pbg]').forEach((n) => { n.removeAttribute('data-inv-bg'); n.removeAttribute('data-inv-pbg'); });
      return;
    }
    const wide = doc.documentElement.clientWidth * 0.85;
    doc.body.querySelectorAll('section,footer,header,main,article,div').forEach((n) => {
      const block = /^(SECTION|FOOTER|MAIN)$/.test(n.tagName);
      if (!block && (n.offsetWidth < wide || n.offsetHeight < 60)) return;
      const cs = view.getComputedStyle(n);
      if (cs.position === 'fixed') return;
      if (!n.hasAttribute('data-inv-bg') && painted(cs) && !(cs.backgroundImage.includes('url(') && n.matches(KEEP_PHOTO))) n.setAttribute('data-inv-bg', '');
      /* some templates paint the section on a ::before / ::after layer */
      ['before', 'after'].forEach((side) => {
        const ps = view.getComputedStyle(n, '::' + side);
        if (ps.content === 'none' || ps.position !== 'absolute' || !painted(ps) || ps.backgroundImage.includes('url(')) return;
        if (parseFloat(ps.width) >= n.offsetWidth * 0.9 && parseFloat(ps.height) >= n.offsetHeight * 0.9) n.setAttribute('data-inv-pbg', side);
      });
    });
  };
  /* sections that open or render later (after the envelope, on scroll) get tagged too */
  const watchColours = (doc) => {
    const W = doc.defaultView;
    if (doc.__invColourWatch || !doc.body || !W.MutationObserver) return;
    doc.__invColourWatch = true;
    let wait = 0;
    const run = () => { if (!wait) wait = setTimeout(() => { wait = 0; tagColours(doc, (doc.__invData || {})._style); }, 200); };
    new W.MutationObserver(run).observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  };
  const applySkips = (frame, data) => {
    try {
      const doc = frame && frame.contentDocument; if (!doc || !doc.head) return;
      doc.__invData = data || {};   /* always the latest, also for the watcher below */
      const put = () => {
        const d = doc.__invData;
        const off = (Array.isArray(d._off) ? d._off : []).filter((t) => /^[#.][\w-]+$/.test(t));
        const css = off.concat('[data-inv-empty]').map((t) => `${t}{display:none!important}`).join('\n') + '\n' + styleCss(d._style);
        let st = doc.getElementById('inv-skip-style');
        if (!st) { st = doc.createElement('style'); st.id = 'inv-skip-style'; doc.head.append(st); }
        if (st.textContent !== css) st.textContent = css;
        hideEmptyWraps(doc, off);
        tagColours(doc, d._style);
        watchColours(doc);
      };
      put();
      /* the template may re-render and drop our style tag: put it back */
      if (!doc.__invSkipWatch && frame.contentWindow && frame.contentWindow.MutationObserver) {
        doc.__invSkipWatch = true;
        const W = frame.contentWindow;
        let t = 0;
        new W.MutationObserver(() => { if (!doc.getElementById('inv-skip-style')) { clearTimeout(t); t = setTimeout(put, 30); } }).observe(doc.head, { childList: true });
      }
    } catch (e) { /* ignore */ }
  };
  /* keep applying for a few seconds: slow networks / late renders must not bring a hidden section back */
  const applySkipsRetry = (frame, data) => { [0, 300, 900, 2000, 4000].forEach((ms) => setTimeout(() => applySkips(frame, data), ms)); };
  /* "91 98765 43210" / "098765 43210" / "9876543210" -> digits with country code (10-digit numbers get 91) */
  const waDigits = (v) => { let d = String(v || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length === 10) d = '91' + d; return d; };
  const waLink = (number, text) => { const d = waDigits(number); return d.length >= 11 ? `https://wa.me/${d}?text=${encodeURIComponent(text || '')}` : ''; };
  const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  /* After an RSVP is saved: e-mail the host (EmailJS). WhatsApp needs the guest to tap Send, so templates show a button using waLink. */
  async function notifyHost(data, p, id) {
    const to = String((data && data.rsvpEmail) || '').trim();
    const E = CFG.emailjs || {};
    if (!EMAIL_OK.test(to)) { console.warn('[RSVP e-mail] skipped: the invitation owner has no valid email.'); return false; }
    if (!E.serviceId || !E.rsvpTemplateId || !E.publicKey || /YOUR_/.test(E.publicKey)) { console.warn('[RSVP e-mail] skipped: set emailjs.rsvpTemplateId in js/inv-config.js.'); return false; }
    const names = data.groom && data.bride ? `${data.groom} & ${data.bride}` : (data.celebrant || data.title || 'your invitation');
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service_id: E.serviceId, template_id: E.rsvpTemplateId, user_id: E.publicKey, template_params: {
        to_email: to, from_name: 'Digital Invitation', invitation_title: names, guest_name: clip(p.name, 120), guest_attendance: clip(p.attendance, 40),
        guest_count: String(Number(p.guests) || 0), guest_phone: clip(p.phone, 40), guest_email: clip(p.email, 160),
        reply_to: clip(p.email, 160) || to, guest_message: clip(p.message, 600) || '-', invitation_link: shareUrl(id),
      } }),
    });
    if (!res.ok) { let t = ''; try { t = await res.text(); } catch (e) { /* ignore */ } console.warn('[RSVP e-mail] EmailJS refused it:', res.status, t); }
    return res.ok;
  }
  /* After an RSVP is saved: open WhatsApp with the reply pre-filled for the host (guest only taps Send).
     Shared by invitation.html and invitation-viewer.html (the page Hostinger serves for share links). */
  function openRsvpWhatsApp(data, p) {
    try {
      p = p || {};
      const declined = /declin|regret|sorry|can.?t|cannot|unable|not attending|^no\b/i.test(p.attendance || '');
      const names = data && data.groom && data.bride ? `${data.groom} & ${data.bride}`
  : (data && (data.celebrant || data.title)) || 'your celebration';
const lines = [
  'Dear Hosts,',
  '',
  `Thank you for the kind invitation to *${names}*.`,
  '',
  '*RSVP Details*',
  `Name: ${p.name || 'Guest'}`,
];
if (p.attendance) lines.push(`Response: ${p.attendance}`);
if (p.guests && !declined) lines.push(`Number of guests: ${p.guests}`);
if (p.dietary) lines.push(`Dietary preference: ${p.dietary}`);
if (p.phone) lines.push(`Contact: ${p.phone}`);
if (p.message) lines.push('', `Message: ${p.message}`);
lines.push('', declined
  ? 'We regret that we will be unable to attend. Wishing you a wonderful celebration.'
  : 'We look forward to celebrating with you.');
lines.push('', 'Warm regards,', p.name || 'Guest');
 const url = waLink((data && (data.rsvpWhatsapp || data.whatsapp)) || '', lines.join('\n'));
      if (!url) return;
      const w = window.open(url, '_blank');
      if (w) return;
      /* popup blocked: show a one-tap button instead */
      const old = document.getElementById('wa-fallback'); if (old) old.remove();
      const a = document.createElement('a');
      a.id = 'wa-fallback'; a.href = url; a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Send your reply on WhatsApp';
      a.style.cssText = 'position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:99999;background:#25d366;color:#fff;font:600 15px system-ui,sans-serif;padding:13px 22px;border-radius:999px;text-decoration:none;box-shadow:0 8px 24px rgba(0,0,0,.3)';
      a.addEventListener('click', () => setTimeout(() => a.remove(), 300));
      document.body.append(a);
      setTimeout(() => a.remove(), 20000);
    } catch (e) { console.warn('WhatsApp open failed', e); }
  }

  const preparePreviewFrame = (frame) => {
    const doc = frame.contentDocument;
    if (!doc || !doc.head) return;
    const style = doc.createElement('style');
    style.textContent = 'html,body{overflow-x:hidden!important;scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}';
    doc.head.append(style);
    const mediaPrototype = frame.contentWindow && frame.contentWindow.HTMLMediaElement && frame.contentWindow.HTMLMediaElement.prototype;
    if (mediaPrototype && !mediaPrototype.play.__ipSilent) {
      const play = mediaPrototype.play;
      const silentPlay = function (...args) {
        this.muted = true;
        this.volume = 0;
        return play.apply(this, args);
      };
      silentPlay.__ipSilent = true;
      mediaPrototype.play = silentPlay;
    }
    doc.querySelectorAll('audio,video').forEach((media) => { media.muted = true; media.volume = 0; });
  };
  const randId = (n = 6) => {
    const a = new Uint8Array(n); crypto.getRandomValues(a);
    return Array.from(a, (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  };
  const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  let ASSET_DIR = SITE; /* set while an editor is open: bare file names (e.g. "boat.jpg") live inside the template folder */
  const assetUrl = (v) => {
    if (!v) return '';
    if (/^(https?:|data:|blob:|\/\/)/i.test(v)) return v;
    if (/^(templates|images|videos|assets)\//.test(v) || v.startsWith('/')) return new URL(v, SITE).href;
    return new URL(v, ASSET_DIR).href;
  };
  const thumb = (v, w = 400) => {
    const u = assetUrl(v);
    return /res\.cloudinary\.com\/.+\/image\/upload\//.test(u) && !/\/upload\/(f_|q_|w_|c_)/.test(u)
      ? u.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${w}/`) : u;
  };
  const shareUrl = (id) => `${CFG.viewerUrl ? new URL(CFG.viewerUrl, SITE).href : SITE + 'invitation.html'}?id=${encodeURIComponent(id)}`;

  /* ---------------- template registry ---------------- */
  const registry = new Map();
  function register(def) {
    def.entry = def.entry || `templates/${def.id}/index.html`;
    def.thumb = def.thumb || `templates/${def.id}/thumb.svg`;
    def._base = { categories: def.categories, occasion: def.occasion };   /* the template's own category, before admin settings */
    registry.set(def.id, def);
  }
  const entryUrl = (def) => new URL(def.entry, SITE).href;
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src));
      document.head.append(s);
    });
  }
  /* ---------------- auto-discovery ----------------
     Every folder in /templates/ that has a register.js appears in the gallery by itself (templates.php on Hostinger,
     templates/manifest.json on hosts without PHP). CFG.templates is only the preferred ORDER + the fallback if both fail.
     Folder removed -> card disappears. Template edited -> ?v=<mtime> makes browsers load the new register.js / card.jpg.
     Admin settings (templateSettings/{id}) then decide visibility, order, category and "featured". */
  const tplVer = {};
  async function fetchList(url) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(url, { cache: 'no-cache', signal: ctl.signal });
      if (!r.ok) return null;
      const j = await r.json();
      const list = Array.isArray(j) ? j : j && j.templates;
      return Array.isArray(list) ? list : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }

  const SETTINGS_CACHE = 'inv:tplSettings';
  let lastSettings = {};

  /* templateSettings/{id} = { visible, order, categories[], featured }
     Public gallery: 3.5 s timeout, falls back to the last copy it saw, so the page never waits on Firestore.
     Admin (strict = true): real errors are thrown. */
  async function loadSettings(strict) {
    const read = async () => {
      await ensureFirebase();
      const s = await db().collection(SETTINGS).get();
      const o = {};
      s.forEach((d) => {
        const x = d.data();
        o[d.id] = { visible: x.visible, order: Number.isFinite(x.order) ? x.order : null, featured: !!x.featured, categories: Array.isArray(x.categories) ? x.categories : null };
      });
      return o;
    };
    try {
      const o = strict ? await read() : await Promise.race([read(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3500))]);
      try { localStorage.setItem(SETTINGS_CACHE, JSON.stringify(o)); } catch (e) { /* ignore */ }
      return o;
    } catch (e) {
      if (strict) throw e;
      try { return JSON.parse(localStorage.getItem(SETTINGS_CACHE) || '{}'); } catch (x) { return {}; }
    }
  }
  /* a template with a settings doc follows it; without one, the old CFG.hiddenTemplates list still applies */
  const isVisible = (id) => {
    const s = lastSettings[id];
    return s && s.visible !== undefined ? s.visible !== false : !(CFG.hiddenTemplates || []).includes(id);
  };
  function applySettings(def) {
    const s = lastSettings[def.id] || {}, b = def._base || {};
    const cats = s.categories && s.categories.length ? s.categories : null;
    def.featured = !!s.featured;
    def.categories = cats || b.categories;
    def.occasion = cats ? cats[0] : b.occasion;
  }

  /* templates uploaded in the admin panel (Firestore templates/{id}, published only).
     Same 3.5 s limit and cached fallback as the settings. */
  const UPLOADS_CACHE = 'inv:tplUploads';
  async function fetchUploaded(strict) {
    const read = async () => {
      await ensureFirebase();
      const s = await db().collection('templates').where('status', '==', 'published').get();
      return s.docs.map((d) => {
        const x = d.data();
        return { id: d.id, v: 'u' + x.version, t: (x.publishedAt && x.publishedAt.seconds) || 0 };
      });
    };
    try {
      const list = await Promise.race([read(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), strict ? 10000 : 3500))]);
      try { localStorage.setItem(UPLOADS_CACHE, JSON.stringify(list)); } catch (e) { /* ignore */ }
      return list;
    } catch (e) {
      console.warn('[InvitationPlatform] uploaded templates not loaded:', e.message);
      try { return JSON.parse(localStorage.getItem(UPLOADS_CACHE) || '[]'); } catch (x) { return []; }
    }
  }

  async function discoverTemplates(all) {
    const [local, settings, uploaded] = await Promise.all([
      (async () => (await fetchList(new URL('templates.php', SITE).href))
        || (await fetchList(new URL('templates/manifest.json', SITE).href)) || [])(),
      loadSettings(!!all),
      fetchUploaded(!!all),
    ]);
    /* a folder on the server wins over an upload with the same id */
    const found = local.concat(uploaded.filter((u) => !local.some((f) => f && f.id === u.id)));
    lastSettings = settings;
    const ids = [], seen = new Set();
    const add = (id) => { if (id && !seen.has(id) && /^[A-Za-z0-9-]+$/.test(id) && (all || isVisible(id))) { seen.add(id); ids.push(id); } };
    found.forEach((f) => { if (f && f.id) tplVer[f.id] = f.v || ''; });
    (CFG.templates || []).forEach((id) => { if (!local.length || id in tplVer) add(id); });   /* your order first */
    found.slice().sort((a, b) => (b.t || 0) - (a.t || 0)).forEach((f) => add(f && f.id));    /* new folders next, newest first */
    /* admin order wins; templates without an order keep their old position after the ordered ones */
    const pos = new Map(ids.map((id, i) => [id, i]));
    const rank = (id) => (settings[id] && settings[id].order != null ? settings[id].order : 1e6);
    ids.sort((a, b) => rank(a) - rank(b) || pos.get(a) - pos.get(b));
    return ids;
  }

  /* for the admin Templates page: every template, hidden or not, with its current settings */
  async function listAllTemplates() {
    const ids = await discoverTemplates(true);
    const defs = (await Promise.all(ids.map(loadTemplate))).filter(Boolean);
    return defs.map((d) => {
      const s = lastSettings[d.id] || {}, b = d._base || {};
      return {
        id: d.id, name: d.name || d.id, card: cardImg(d),
        baseCategories: (b.categories || [b.occasion]).filter(Boolean),
        categories: s.categories || null,
        visible: isVisible(d.id), featured: !!s.featured, hasSetting: !!lastSettings[d.id],
      };
    });
  }

  async function loadTemplate(id) {
    if (!/^[A-Za-z0-9-]+$/.test(id || '')) return null;
    if (!registry.has(id)) { try { await loadScript(`${SITE}templates/${id}/register.js${tplVer[id] ? '?v=' + tplVer[id] : ''}`); } catch (e) { return null; } }
    return registry.get(id) || null;
  }

  /* ---------------- Firebase ---------------- */
  let _db = null;
  const FB_VER = '10.12.2';
  let _fbLoad = null;
  /* Firebase SDK is loaded on demand (never blocks the first paint) */
  function ensureFirebase(withAuth) {
    const need = ['app', 'firestore'].concat(withAuth ? ['auth'] : []);
    const have = (n) => (n === 'app' ? !!window.firebase : !!(window.firebase && firebase[n]));
    _fbLoad = _fbLoad || {};
    return need.reduce((chain, n) => chain.then(() => {
      if (have(n)) return;
      _fbLoad[n] = _fbLoad[n] || loadScript(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${n}-compat.js`);
      return _fbLoad[n];
    }), Promise.resolve());
  }
  /* admin.html passes its own signed-in Firebase app so the editor runs with the admin's login */
  let APP_OVERRIDE = null;
  function useApp(a) { APP_OVERRIDE = a; _db = null; }

  function app() {
    if (APP_OVERRIDE) return APP_OVERRIDE;
    if (!window.firebase) throw new Error('Firebase SDK is not loaded on this page.');
    const f = CFG.firebase || {};
    if (!f.projectId || /YOUR_/.test(f.apiKey || '')) throw new Error('Firebase is not configured yet (js/inv-config.js).');
    return firebase.apps.find((a) => a.name === 'inv-platform') || firebase.initializeApp(f, 'inv-platform');
  }
  const db = () => _db || (_db = app().firestore());
  async function currentUser() {
    await ensureFirebase(true);
    const a = app();
    if (!firebase.auth) throw new Error('Add firebase-auth-compat.js to this page.');
    const auth = a.auth();
    let u = auth.currentUser;
    if (!u) u = await new Promise((r) => { const off = auth.onAuthStateChanged((x) => { off(); r(x); }); });
    if (!u) u = (await auth.signInAnonymously()).user;
    return u;
  }
  async function getInvitation(id) {
    await ensureFirebase();
    const s = await db().collection(COL).doc(id).get();
    return s.exists ? { id: s.id, ...s.data() } : null;
  }
  const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
  async function saveRsvp(id, p) {
    await ensureFirebase();
    const doc = {
      name: clip(p.name, 120), email: clip(p.email, 160), phone: clip(p.phone, 40),
      attendance: clip(p.attendance, 40), guests: Math.max(0, Math.min(50, Number(p.guests) || 0)),
      dietary: clip(p.dietary, 60), message: clip(p.message, 600),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    await db().collection(COL).doc(id).collection('rsvps').add(doc);
  }
  async function listRsvps(id) {
    await ensureFirebase();
    const s = await db().collection(COL).doc(id).collection('rsvps').orderBy('createdAt', 'desc').limit(500).get();
    return s.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  /* ---------------- Cloudinary ---------------- */
  const cloudReady = () => { const c = CFG.cloudinary || {}; return !!(c.cloudName && c.uploadPreset && !/YOUR_/.test(c.cloudName)); };
  async function shrinkImage(file, maxDim = 2200) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !window.createImageBitmap) return file;
    try {
      const bmp = await createImageBitmap(file);
      const s = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      if (s === 1 && file.size < 2.5e6) return file;
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
      const blob = await new Promise((r) => c.toBlob(r, type, 0.88));
      return blob && blob.size < file.size ? blob : file;
    } catch (e) { return file; }
  }
  async function upload(file, { kind = 'image', onProgress } = {}) {
    if (!cloudReady()) throw new Error('Cloudinary is not configured yet (js/inv-config.js).');
    const isAudio = kind === 'audio';
    if (isAudio ? !/^audio\//.test(file.type) : !/^image\//.test(file.type)) throw new Error(isAudio ? 'Please choose an audio file (mp3, m4a, wav).' : 'Please choose an image file.');
    const maxMB = isAudio ? (CFG.maxAudioMB || 12) : (CFG.maxImageMB || 10);
    if (file.size > maxMB * 1048576) throw new Error(`File is too large (max ${maxMB} MB).`);
    const blob = isAudio ? file : await shrinkImage(file);
    const c = CFG.cloudinary;
    return new Promise((res, rej) => {
      const fd = new FormData();
      fd.append('file', blob); fd.append('upload_preset', c.uploadPreset);
      if (c.folder) fd.append('folder', c.folder);
      const x = new XMLHttpRequest();
      x.open('POST', `https://api.cloudinary.com/v1_1/${c.cloudName}/${isAudio ? 'video' : 'image'}/upload`);
      x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => {
        let j = {}; try { j = JSON.parse(x.responseText); } catch (e) { /* ignore */ }
        if (x.status >= 200 && x.status < 300 && j.secure_url) res(j.secure_url);
        else rej(new Error((j.error && j.error.message) || 'Upload failed'));
      };
      x.onerror = () => rej(new Error('Network error while uploading.'));
      x.send(fd);
    });
  }

  /* ---------------- "my invitations" (this browser) ---------------- */
  const MINE = 'inv:mine';
  const readMine = () => { try { return JSON.parse(localStorage.getItem(MINE) || '[]'); } catch (e) { return []; } };
  const addMine = (x) => { try { const l = readMine().filter((i) => i.id !== x.id); l.unshift(x); localStorage.setItem(MINE, JSON.stringify(l.slice(0, 20))); } catch (e) { /* ignore */ } };

  /* ---------------- icons ---------------- */
  const SVG = (d, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    heart: '<path d="M12 20s-7-4.4-9-9.2C1.6 7 4 4 7 4c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3 0 5.4 3 4 6.8-2 4.8-9 9.2-9 9.2z"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    pin: '<path d="M12 21s7-5.6 7-11.2A7 7 0 0 0 5 9.8C5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.5"/>',
    img: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.5 8 6 8-6"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.5-2.2-.6-1.3.2-2.6 1.7-2.6H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7 16.8 3.5 12 3.5z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.8" r="1"/><circle cx="15.2" cy="8.6" r="1"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M12 9v11M3.5 13h17"/><path d="M12 9c-2.5 0-4-1-4-2.5S9 4 10.5 4C12 4 12 9 12 9zm0 0c2.5 0 4-1 4-2.5S15 4 13.5 4C12 4 12 9 12 9z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    full: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
    exit: '<path d="M9 4v3.5A1.5 1.5 0 0 1 7.5 9H4M20 9h-3.5A1.5 1.5 0 0 1 15 7.5V4M15 20v-3.5a1.5 1.5 0 0 1 1.5-1.5H20M4 15h3.5A1.5 1.5 0 0 1 9 16.5V20"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M11 18.5h2"/>',
    desk: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    replay: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5"/>',
    skip: '<path d="M5 5l9 7-9 7zM18 5v14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    undo: '<path d="M4 9h11a5 5 0 0 1 0 10H8"/><path d="M8 5 4 9l4 4"/>',
    edit: '<path d="M4 20l4.2-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/>',
  };
  const iconFor = (t) => {
    t = String(t || '').toLowerCase();
    if (/colou?r|style|theme/.test(t)) return IC.palette;
    if (/photo|gallery|picture/.test(t)) return /music/.test(t) ? IC.img : IC.img;
    if (/music|song|audio/.test(t)) return IC.music;
    if (/venue|map|location|ceremony|reception/.test(t)) return IC.pin;
    if (/timeline|schedule|celebration|event/.test(t)) return IC.clock;
    if (/date|calendar/.test(t)) return IC.cal;
    if (/story|journey/.test(t)) return IC.book;
    if (/rsvp|join us|gift|invitation message|message/.test(t)) return /gift|rsvp|join us/.test(t) ? IC.gift : IC.mail;
    if (/couple|envelope|bride|groom/.test(t)) return IC.heart;
    if (/closing|thank/.test(t)) return IC.sparkle;
    return IC.sparkle;
  };
  const cleanTitle = (t) => String(t || '').replace(/^[\s\p{Extended_Pictographic}️‍]+/u, '').trim();

  /* ---------------- gallery card image ----------------
     Cards are plain images (templates/<id>/card.jpg) – they paint instantly, nothing is loaded
     in the background and there is no loading state. The real live preview lives in the editor. */
  const cardImg = (def) => assetUrl(def.card || `templates/${def.id}/card.jpg`) + (!def.card && tplVer[def.id] ? `?v=${tplVer[def.id]}` : '');
  const splitName = (def) => {
    const [t, ...r] = String(def.name || def.id).split(/\s+[—–-]\s+/);
    return { title: t, sub: r.join(' — ') };
  };

  /* =========================================================
     POPUP EDITOR
     openEditor(templateId, { doc, admin, onClose })
       admin = true  -> may edit ANY invitation, no customer drafts, no "Your invitations" entry,
                        shows the real link when saved (used by admin.html)
       onClose(published) is called when the editor closes
     ========================================================= */
  let uidc = 0;
  let openModal = null;

  async function openEditor(templateId, { doc, admin = false, onClose } = {}) {
    if (openModal) openModal.close();
    const def = await loadTemplate(templateId);
    if (!def) { alert('Template not found.'); return; }

    ASSET_DIR = new URL(`templates/${def.id}/`, SITE).href;
    /* every template with an RSVP step gets "where should replies go?" settings */
    (def.schema || []).forEach((g) => {
      if (!(/rsvp|join us/i.test(g.title) || g.target === '#rsvp' || g.target === '#s-rsvp') || g.fields.some((f) => f.path === 'rsvpWhatsapp')) return;
      g.fields = g.fields.filter((f) => f.path !== 'whatsapp');
      g.fields.push(
        { type: 'text', path: 'rsvpWhatsapp', required: true, label: 'Your WhatsApp number', placeholder: '98765 43210', max: 18, inputmode: 'tel', hint: 'When a guest replies, WhatsApp opens with their reply ready to send to this number. 10-digit Indian numbers get +91 automatically.', disclaimer: 'Disclaimer: this must be a number that is active on WhatsApp. Guests are taken to a WhatsApp chat with this number when they reply, so they will be able to see it.' },
        { type: 'text', path: 'rsvpEmail', required: true, label: 'Your email', placeholder: 'you@gmail.com', max: 120, inputmode: 'email', hint: 'Every guest reply is also emailed here. All replies are saved under “View guest replies” after you publish.' });
    });
    /* every template gets the same colour step */
    def.schema = def.schema || [];
    if (!def.schema.some((g) => g.common === 'colours')) {
      def.schema.push({ common: 'colours', title: 'Colours', help: 'Change any colour. “Use default” brings back the template’s own colour.', fields: [
        { type: 'colour', path: '_style.bg1', label: 'Background colour 1 (start)' },
        { type: 'colour', path: '_style.bg2', label: 'Background colour 2 (end)', hint: 'Pick two different colours for a gradient.' },
        { type: 'select', path: '_style.bgDir', label: 'Gradient direction', options: [['180deg', 'Top to bottom'], ['135deg', 'Diagonal, from top left'], ['90deg', 'Left to right'], ['45deg', 'Diagonal, from bottom left']] },
        { type: 'colour', path: '_style.text', label: 'Text colour' },
        { type: 'colour', path: '_style.heading', label: 'Heading colour' },
        { type: 'colour', path: '_style.banner', label: 'Banner text colour' },
        { type: 'colour', path: '_style.btnBg', label: 'Button colour' },
        { type: 'colour', path: '_style.btnText', label: 'Button text colour' },
        { type: 'colour', path: '_style.btnHoverBg', label: 'Button hover colour' },
        { type: 'colour', path: '_style.btnHoverText', label: 'Button hover text colour' },
      ] });
    }
    const draftKey = `inv:draft:${def.id}`;
    let state; let editingId = null; let notice = '';
    if (doc) {
      state = mergeData(def.defaults, doc.data);
      editingId = doc.id;
      if (!admin) {   /* admin may edit ANY invitation; customers only their own */
        try { const u = await currentUser(); if (doc.ownerUid !== u.uid) { editingId = null; notice = 'This invitation was created in another browser, so it opened as a new copy.'; } } catch (e) { editingId = null; }
      }
    } else {
      let draft = null;
      if (!admin) { try { draft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch (e) { /* ignore */ } }
      state = mergeData(def.defaults, draft || {});
    }
    let skipIntro = false;
    let published = false;

    /* ----- shell ----- */
    const modal = el('div', { class: 'ip-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Customize invitation', 'data-tab': 'edit' });
    modal.innerHTML = `
      <header class="ip-bar">
        <button type="button" class="ip-iconbtn" data-act="close" aria-label="Close">${SVG(IC.close)}</button>
        <div class="ip-bar__title"><b></b><small>Customize &amp; preview</small></div>
        <button type="button" class="ip-btn ip-btn--ghost" data-act="reset">${SVG(IC.undo)}Reset</button>
        <button type="button" class="ip-btn ip-btn--primary" data-act="publish">Publish &amp; get link</button>
      </header>
      <div class="ip-body">
        <nav class="ip-rail" aria-label="Sections"></nav>
        <aside class="ip-edit">
          <div class="ip-edit__head"><div class="ip-edit__step"></div><h3></h3><div class="ip-edit__bar"><i></i></div></div>
          <div class="ip-edit__scroll"></div>
          <div class="ip-edit__foot">
            <button type="button" class="ip-btn ip-btn--ghost" data-act="prev">${SVG(IC.left)}Back</button>
            <button type="button" class="ip-btn ip-btn--primary" data-act="next">Next${SVG(IC.arrow)}</button>
          </div>
        </aside>
        <div class="ip-stage">
          <button type="button" class="ip-exit" data-act="full">${SVG(IC.exit)}Exit full screen</button>
          <div class="ip-tools" role="toolbar" aria-label="Preview controls">
            <button type="button" class="ip-tool on" data-dev="phone" data-tip="Phone view" aria-label="Phone view">${SVG(IC.phone)}</button>
            <button type="button" class="ip-tool" data-dev="desktop" data-tip="Desktop view" aria-label="Desktop view">${SVG(IC.desk)}</button>
            <hr class="d">
            <button type="button" class="ip-tool" data-act="replay" data-tip="Replay envelope" aria-label="Replay envelope">${SVG(IC.replay)}</button>
            <button type="button" class="ip-tool m-hide" data-act="skip" data-tip="Skip envelope" aria-pressed="false" aria-label="Skip envelope">${SVG(IC.skip)}</button>
            <hr>
            <button type="button" class="ip-tool" data-act="full" data-tip="Full screen" aria-label="Full screen preview"><span class="i-in">${SVG(IC.full)}</span><span class="i-out">${SVG(IC.exit)}</span></button>
          </div>
          <div class="ip-phone" data-dev="phone"><div class="ip-device"><iframe class="ip-frame" title="Live preview" allow="autoplay; fullscreen"></iframe></div></div>
        </div>
      </div>
      <div class="ip-tabs" role="tablist">
        <button type="button" role="tab" data-tab="edit" class="on">${SVG(IC.edit)}Edit</button>
        <button type="button" role="tab" data-tab="preview">${SVG(IC.eye)}Preview</button>
      </div>
      <div class="ip-toast" role="status" aria-live="polite"></div>`;
    $('.ip-bar__title b', modal).textContent = def.name;
    const scroller = $('.ip-edit__scroll', modal);
    const frame = $('.ip-frame', modal);
    const phone = $('.ip-phone', modal);
    const toastEl = $('.ip-toast', modal);
    let toastT;
    const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 3800); };

    /* ----- live preview wiring ----- */
    const post = (msg) => { try { frame.contentWindow.postMessage(msg, location.origin); } catch (e) { /* ignore */ } };
    const sendData = () => { post({ type: 'inv:data', data: state, base: SITE }); applySkips(frame, state); applySkipsRetry(frame, state); };
    const queueSend = debounce(sendData, 120);
    /* customer drafts only: admin work is never stored as a draft */
    const saveDraft = debounce(() => { if (!editingId && !admin) { try { localStorage.setItem(draftKey, JSON.stringify(state)); } catch (e) { /* ignore */ } } }, 400);
    const changed = () => { queueSend(); saveDraft(); };
    const loadFrame = () => { frame.src = `${entryUrl(def)}?embed=preview${skipIntro ? '&skip=1' : ''}&t=${Date.now()}`; };
    /* Auto-open the card in the preview (same as the guest tapping the seal) and then scroll to the section being edited.
       Templates that understand `inv:open` open themselves; for any other template we tap its visible opener button. */
    const OPENERS = ['#open', '#seal', '#openBtn', '#skip', '[data-open]'];
    const isShown = (n) => {
      if (!n) return false;
      const cs = n.ownerDocument.defaultView.getComputedStyle(n), r = n.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0' && r.width > 0 && r.height > 0 && !n.closest('[hidden]');
    };
    const tapOpener = () => {
      try {
        const doc = frame.contentDocument; if (!doc) return false;
        for (const s of OPENERS) { const n = doc.querySelector(s); if (isShown(n)) { n.click(); return true; } }
      } catch (e) { /* ignore */ }
      return false;
    };
    let goTimer = null, goToken = 0;
    /* true while the template still shows its envelope / gift / seal screen */
    const isLocked = () => {
      try {
        const d = frame.contentDocument; if (!d || !d.body) return true;
        const h = d.documentElement.classList, b = d.body.classList;
        return h.contains('locked') || b.contains('locked') || b.contains('lock');
      } catch (e) { return false; }
    };
    const goToTarget = (selector) => {
      clearTimeout(goTimer);                       /* only the latest step wins if the user clicks Next quickly */
      const token = ++goToken;
      let tries = 0, tapped = false;
      post({ type: 'inv:open' });                  /* templates that understand it open themselves */
      const step = () => {
        if (token !== goToken) return;
        tries++;
        if (isLocked()) {
          if (tries === 4 && !tapped) tapped = tapOpener();   /* old templates: tap the visible opener once */
          if (tries === 8) post({ type: 'inv:open' });
          if (tries < 60) { goTimer = setTimeout(step, 250); return; }   /* give up after ~15 s */
        }
        /* card is open now -> let the layout settle, then go to the section */
        goTimer = setTimeout(() => { if (token === goToken && selector) post({ type: 'inv:scrollTo', selector }); }, tries > 1 ? 350 : 0);
      };
      goTimer = setTimeout(step, 150);
    };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow) return;
      const m = e.data || {};
      if (m.type === 'inv:ready') { preparePreviewFrame(frame); sendData(); }
      if (m.type === 'inv:rsvp') post({ type: 'inv:rsvp:result', id: m.id, ok: true });
    };
    window.addEventListener('message', onMsg);

    /* ----- field builders ----- */
    const wrap = (f, control, id) => el('div', { class: 'ip-field' + (f.type === 'toggle' ? ' ip-field--toggle' : '') },
      f.type === 'toggle' ? null : el('label', { for: id, text: f.label + (f.required ? ' *' : '') }), control,
      f.hint ? el('p', { class: 'ip-hint', text: f.hint }) : null,
      f.disclaimer ? el('p', { class: 'ip-hint', style: 'background:#fff7e0;border:1px solid #ecd48a;border-radius:10px;padding:8px 10px;color:#6b5314;margin-top:6px', text: f.disclaimer }) : null);

    function fInput(f) {
      const id = 'ipf' + (++uidc);
      let c;
      if (f.type === 'textarea') c = el('textarea', { id, rows: f.rows || 3, maxlength: f.max || false, placeholder: f.placeholder || false });
      else if (f.type === 'select') c = el('select', { id }, (f.options || []).map(([v, l]) => el('option', { value: v, text: l })));
      else if (f.type === 'toggle') {
        c = el('label', { class: 'ip-toggle' }, el('input', { type: 'checkbox', id }), el('span', { text: f.label }));
        const i = $('input', c); i.checked = !!getPath(state, f.path);
        i.addEventListener('change', () => { setPath(state, f.path, i.checked); changed(); });
        return wrap(f, c, id);
      } else c = el('input', { id, type: f.type || 'text', maxlength: f.max || false, min: f.min != null ? f.min : false, max: f.maxValue != null ? f.maxValue : false, placeholder: f.placeholder || false, inputmode: f.inputmode || false });
      const v = getPath(state, f.path);
      c.value = v == null ? '' : v;
      const ev = f.type === 'select' || f.type === 'date' || f.type === 'time' || f.type === 'color' ? 'change' : 'input';
      const handler = () => { setPath(state, f.path, f.type === 'number' ? Number(c.value) : c.value); changed(); };
      c.addEventListener(ev, handler);
      if (ev === 'change') c.addEventListener('input', handler);
      return wrap(f, c, id);
    }

    function uploader({ kind, accept, multiple, onDone, label }) {
      const file = el('input', { type: 'file', accept, multiple: !!multiple, hidden: true });
      const btn = el('button', { type: 'button', class: 'ip-btn ip-btn--sm', text: label });
      const prog = el('div', { class: 'ip-prog', hidden: true }, el('i'));
      const msg = el('p', { class: 'ip-err', hidden: true });
      btn.addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        const files = Array.from(file.files || []); file.value = '';
        if (!files.length) return;
        msg.hidden = true; btn.disabled = true; prog.hidden = false;
        let n = 0;
        for (const fl of files) {
          n++;
          btn.textContent = files.length > 1 ? `Uploading ${n}/${files.length}…` : 'Uploading…';
          try {
            const url = await upload(fl, { kind, onProgress: (p) => { $('i', prog).style.width = Math.round(p * 100) + '%'; } });
            onDone(url, fl);
          } catch (e) { msg.textContent = e.message; msg.hidden = false; break; }
        }
        btn.disabled = false; btn.textContent = label; prog.hidden = true; $('i', prog).style.width = '0';
      });
      return { nodes: [btn, file, prog, msg] };
    }

    function fImage(f) {
      const id = 'ipf' + (++uidc);
      const prev = el('div', { class: 'ip-img__prev' });
      const url = el('input', { id, type: 'text', placeholder: '…or paste an image URL' });
      const paint = () => {
        const v = getPath(state, f.path) || '';
        url.value = v;
        prev.style.backgroundImage = v ? `url("${thumb(v, 400)}")` : 'none';
        prev.classList.toggle('empty', !v);
      };
      const up = uploader({ kind: 'image', accept: 'image/*', label: 'Upload photo', onDone: (u) => { setPath(state, f.path, u); paint(); changed(); } });
      url.addEventListener('change', () => { setPath(state, f.path, url.value.trim()); paint(); changed(); });
      paint();
      return wrap(f, el('div', { class: 'ip-img' }, prev, el('div', { class: 'ip-img__side' }, up.nodes, url)), id);
    }

    function fAudio(f) {
      const id = 'ipf' + (++uidc);
      const url = el('input', { id, type: 'text', placeholder: 'Upload below or paste an mp3 URL' });
      const player = el('audio', { controls: true, preload: 'none' });
      const clear = el('button', { type: 'button', class: 'ip-btn ip-btn--sm ip-btn--ghost', text: 'Remove music' });
      /* f.defaultSrc (optional): the template's own song, playable here while the field is empty */
      const note = el('p', { class: 'ip-hint', text: 'Default song (press play to listen):' });
      const paint = () => {
        const v = getPath(state, f.path) || '', src = v || f.defaultSrc || '';
        url.value = v; player.hidden = !src; clear.hidden = !v; note.hidden = !!v || !f.defaultSrc;
        if (src) { const u = assetUrl(src); if (player.src !== u) player.src = u; } else player.removeAttribute('src');
      };
      const up = uploader({ kind: 'audio', accept: 'audio/*', label: 'Upload music', onDone: (u) => { setPath(state, f.path, u); paint(); changed(); } });
      url.addEventListener('change', () => { setPath(state, f.path, url.value.trim()); paint(); changed(); });
      clear.addEventListener('click', () => { setPath(state, f.path, ''); paint(); changed(); });
      paint();
      return wrap(f, el('div', { class: 'ip-audio' }, el('div', { class: 'ip-row' }, up.nodes.slice(0, 1), clear), up.nodes.slice(1), url, note, player), id);
    }

    function fGallery(f) {
      const list = el('div', { class: 'ip-gal' });
      const arr = () => { let a = getPath(state, f.path); if (!Array.isArray(a)) { a = []; setPath(state, f.path, a); } return a; };
      const move = (i, d) => { const a = arr(); const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; paint(); changed(); };
      const paint = () => {
        list.innerHTML = '';
        arr().forEach((g, i) => {
          const alt = el('input', { type: 'text', value: g.alt || '', placeholder: 'Caption (optional)', 'aria-label': 'Photo caption' });
          alt.addEventListener('input', () => { g.alt = alt.value; changed(); });
          list.append(el('div', { class: 'ip-gal__item' },
            el('div', { class: 'ip-gal__img', style: `background-image:url("${thumb(g.src, 240)}")` }), alt,
            el('div', { class: 'ip-mini' },
              el('button', { type: 'button', 'aria-label': 'Move up', text: '↑', onclick: () => move(i, -1) }),
              el('button', { type: 'button', 'aria-label': 'Move down', text: '↓', onclick: () => move(i, 1) }),
              el('button', { type: 'button', 'aria-label': 'Remove photo', text: '×', onclick: () => { arr().splice(i, 1); paint(); changed(); } }))));
        });
        count.textContent = `${arr().length}/${f.max || 12} photos`;
      };
      const count = el('span', { class: 'ip-hint' });
      const up = uploader({
        kind: 'image', accept: 'image/*', multiple: true, label: 'Add photos',
        onDone: (u) => { if (arr().length >= (f.max || 12)) return; arr().push({ src: u, alt: '' }); paint(); changed(); },
      });
      paint();
      return wrap(f, el('div', {}, list, el('div', { class: 'ip-row' }, up.nodes.slice(0, 1), count), up.nodes.slice(1)), 'x');
    }

    function fList(f) {
      const list = el('div', { class: 'ip-list' });
      const arr = () => { let a = getPath(state, f.path); if (!Array.isArray(a)) { a = []; setPath(state, f.path, a); } return a; };
      const move = (i, d) => { const a = arr(); const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; paint(); changed(); };
      const paint = () => {
        list.innerHTML = '';
        arr().forEach((item, i) => {
          const box = el('details', { class: 'ip-list__item' });
          const sum = el('summary', {}, el('span', { text: item[f.itemTitle] || `Item ${i + 1}` }));
          const tools = el('span', { class: 'ip-mini' },
            el('button', { type: 'button', 'aria-label': 'Move up', text: '↑', onclick: (e) => { e.preventDefault(); move(i, -1); } }),
            el('button', { type: 'button', 'aria-label': 'Move down', text: '↓', onclick: (e) => { e.preventDefault(); move(i, 1); } }),
            el('button', { type: 'button', 'aria-label': 'Remove', text: '×', onclick: (e) => { e.preventDefault(); arr().splice(i, 1); paint(); changed(); } }));
          sum.append(tools); box.append(sum);
          const inner = el('div', { class: 'ip-list__fields' });
          f.fields.forEach((sf) => {
            const id = 'ipf' + (++uidc);
            if (sf.type === 'image') {
              const prev = el('div', { class: 'ip-img__prev' });
              const url = el('input', { id, type: 'text', placeholder: '…or paste an image URL' });
              const paint = () => { const v = item[sf.key] || ''; url.value = v; prev.style.backgroundImage = v ? `url("${thumb(v, 300)}")` : 'none'; prev.classList.toggle('empty', !v); };
              const up = uploader({ kind: 'image', accept: 'image/*', label: 'Upload photo', onDone: (u) => { item[sf.key] = u; paint(); changed(); } });
              url.addEventListener('change', () => { item[sf.key] = url.value.trim(); paint(); changed(); });
              paint();
              inner.append(el('div', { class: 'ip-field' }, el('label', { for: id, text: sf.label }), el('div', { class: 'ip-img' }, prev, el('div', { class: 'ip-img__side' }, up.nodes, url))));
              return;
            }
            const c = sf.type === 'select' ? el('select', { id }, sf.options.map(([v, l]) => el('option', { value: v, text: l })))
              : sf.type === 'textarea' ? el('textarea', { id, rows: 2 }) : el('input', { id, type: /^(date|time|url)$/.test(sf.type || '') ? sf.type : 'text' });
            c.value = item[sf.key] || '';
            c.addEventListener('input', () => { item[sf.key] = c.value; if (sf.key === f.itemTitle) $('summary span', box).textContent = c.value || `Item ${i + 1}`; changed(); });
            inner.append(el('div', { class: 'ip-field' }, el('label', { for: id, text: sf.label }), c));
          });
          box.append(inner); list.append(box);
        });
      };
      const add = el('button', { type: 'button', class: 'ip-btn ip-btn--sm', text: '+ Add ' + (f.itemName || 'item'), onclick: () => { if (arr().length >= (f.max || 20)) return; arr().push(clone(f.itemDefaults || {})); paint(); const last = list.lastElementChild; if (last) last.open = true; changed(); } });
      paint();
      return wrap(f, el('div', {}, list, add), 'x');
    }

    function fColour(f) {
      const id = 'ipf' + (++uidc);
      const input = el('input', { id, type: 'color' });
      const status = el('span', { class: 'ip-hint' });
      const clear = el('button', { type: 'button', class: 'ip-btn ip-btn--sm', text: 'Use default' });
      const paint = () => {
        const v = getPath(state, f.path) || '';
        input.value = v || '#ffffff';
        status.textContent = v ? v : 'Template default';
        clear.hidden = !v;
      };
      const pick = () => { setPath(state, f.path, input.value); paint(); changed(); };
      input.addEventListener('input', pick);
      input.addEventListener('change', pick);
      clear.addEventListener('click', () => { setPath(state, f.path, ''); paint(); changed(); });
      paint();
      return wrap(f, el('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, input, status, clear), id);
    }

    const builders = { colour: fColour, image: fImage, audio: fAudio, gallery: fGallery, list: fList };
    const buildField = (f) => (builders[f.type] || fInput)(f);

    const rail = $('.ip-rail', modal);
    const stepEl = $('.ip-edit__step', modal), headTitle = $('.ip-edit__head h3', modal), barFill = $('.ip-edit__bar i', modal);
    const prevBtn = $('[data-act="prev"]', modal), nextBtn = $('[data-act="next"]', modal);
    let cur = 0;
    /* ----- optional sections: every step can be switched off (except the essential ones) ----- */
    const groupsAll = def.schema;
    const switchField = (g) => (g.fields[0] && g.fields[0].type === 'toggle' ? g.fields[0] : null);   /* template's own "Show … section" toggle */
    const lockedStep = (g) => g === groupsAll[0] || g.target === 'footer' || g.target === '#hero' || g.locked === true
      || (!g.target && !switchField(g))   /* nothing on the page to hide, so no switch */
      || (def.required || []).some((p) => g.fields.some((f) => f.path === p));
    const offList = () => (state._off = Array.isArray(state._off) ? state._off : []);
    const isOn = (g) => { if (lockedStep(g)) return true; const t = switchField(g); return t ? !!getPath(state, t.path) : !offList().includes(g.target); };
    const setOn = (g, on) => {
      const t = switchField(g);
      if (t) setPath(state, t.path, on);
      else state._off = offList().filter((x) => x !== g.target).concat(on ? [] : [g.target]);
      changed(); applySkips(frame, state);
    };
    const activeIdx = () => groupsAll.map((g, i) => i).filter((i) => isOn(groupsAll[i]));
    const stepFrom = (i, dir) => { const a = activeIdx(); const nxt = dir > 0 ? a.find((k) => k > i) : [...a].reverse().find((k) => k < i); return nxt == null ? i : nxt; };
    const headEl = $('.ip-edit__head', modal);
    function paintChrome() {
      const g = groupsAll[cur], act = activeIdx(), on = isOn(g);
      const pos = act.indexOf(cur) + 1;
      stepEl.textContent = on ? `Step ${pos} of ${act.length}` : `Section hidden · ${act.length} steps in your invitation`;
      headTitle.textContent = cleanTitle(g.title);
      barFill.style.width = `${(Math.max(pos, 0) / act.length) * 100}%`;
      rail.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === cur); b.classList.toggle('off', !isOn(groupsAll[k])); if (k === cur) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      const first = act[0] === cur || (!on && !act.some((k) => k < cur)), last = act[act.length - 1] === cur || (!on && !act.some((k) => k > cur));
      prevBtn.disabled = first; prevBtn.style.display = first ? 'none' : '';
      nextBtn.innerHTML = last ? 'Publish &amp; get link' : `Next${SVG(IC.arrow)}`;
      nextBtn.dataset.last = last ? '1' : '';
      const old = $('.ip-sw', headEl); if (old) old.remove();
      if (!lockedStep(g)) {
        const sw = el('label', { class: 'ip-sw', title: 'Show or hide this section in your invitation' }, el('input', { type: 'checkbox', 'aria-label': 'Include this section' }), el('i'), el('span', { text: on ? 'Included' : 'Hidden' }));
        const cb = $('input', sw); cb.checked = on;
        cb.addEventListener('change', () => {
          setOn(g, cb.checked);
          const pane = $('.ip-pane', scroller); if (pane) pane.classList.toggle('is-off', !cb.checked);
          if (cb.checked) goToTarget(g.target);
          paintChrome();
        });
        headEl.append(sw);
      }
    }
    function showStep(i, { scroll = true } = {}) {
      cur = Math.max(0, Math.min(groupsAll.length - 1, i));
      const g = groupsAll[cur], own = switchField(g);
      scroller.innerHTML = '';
      if (notice) scroller.append(el('div', { class: 'ip-note', text: notice }));
      const pane = el('div', { class: 'ip-pane ip-fields' + (isOn(g) ? '' : ' is-off') });
      if (!isOn(g)) pane.append(el('p', { class: 'ip-offnote', text: 'This section is hidden, so guests will not see it. Switch it on (top right) to edit it again. Your text is kept.' }));
      if (g.help) pane.append(el('p', { class: 'ip-hint', text: g.help }));
      g.fields.forEach((f) => { if (f !== own || lockedStep(g)) pane.append(buildField(f)); });
      scroller.append(pane); scroller.scrollTop = 0;
      paintChrome();
      if (scroll && isOn(g)) goToTarget(g.target);
    }
    function renderForm(keep) {
      rail.innerHTML = '';
      def.schema.forEach((g, i) => {
        const b = el('button', { type: 'button', 'aria-label': cleanTitle(g.title), html: `${SVG(iconFor(g.title))}<span></span>` });
        $('span', b).textContent = cleanTitle(g.title).replace(/\s*&\s*/g, ' & ');
        b.addEventListener('click', () => showStep(i));
        rail.append(b);
      });
      showStep(keep ? cur : 0, { scroll: false });
    }
    prevBtn.addEventListener('click', () => showStep(stepFrom(cur, -1)));
    nextBtn.addEventListener('click', () => { if (nextBtn.dataset.last) openSheet(); else showStep(stepFrom(cur, 1)); });

    /* ----- publish sheet ----- */
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const maskEmail = (m) => m.replace(/^(.).*(@.*)$/, (x, f, d) => f + '•••' + d);
    let lastSend = 0;
    const SENT_KEY = (id) => 'inv:sent:' + id;
    const sentList = (id) => { try { return JSON.parse(localStorage.getItem(SENT_KEY(id)) || '[]'); } catch (e) { return []; } };
    const markSent = (id, email) => { try { const l = sentList(id); if (!l.includes(email)) l.push(email); localStorage.setItem(SENT_KEY(id), JSON.stringify(l.slice(-10))); } catch (e) { /* ignore */ } };

    /* Saves the email in Firebase (private collection) and sends the link by EmailJS. The link never appears on screen. */
    async function emailLink(id, email) {
      const E = CFG.emailjs || {};
      if (!E.serviceId || !E.templateId || !E.publicKey || /YOUR_/.test(E.publicKey)) throw new Error('Email service is not configured yet (js/inv-config.js → emailjs).');
      const user = await currentUser();
      const names = state.groom && state.bride ? `${state.groom} & ${state.bride}` : (state.celebrant || def.name);
      const link = shareUrl(id);
      const lead = db().collection(LEADS).doc(id);
      const ts = firebase.firestore.FieldValue.serverTimestamp();
      try {
        await lead.set({ email, emails: firebase.firestore.FieldValue.arrayUnion(email), invitationId: id, ownerUid: user.uid, templateId: def.id, title: names, status: 'pending', updatedAt: ts }, { merge: true });
      } catch (e) {
        if (e.code === 'permission-denied') throw new Error('Permission denied for ' + LEADS + '. Add the Firestore rule from SETUP-EMAIL.md.');
        throw e;
      }
      const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: E.serviceId, template_id: E.templateId, user_id: E.publicKey,
          template_params: {
            to_email: email, invitation_title: names, invitation_link: link, site_name: 'AD Soft Technologies',
            whatsapp_share_url: `https://wa.me/?text=${encodeURIComponent(`You are invited! ${names}\n${link}`)}`,
            facebook_share_url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`,
            twitter_share_url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`You are invited! ${names}`)}&url=${encodeURIComponent(link)}`,
          },
        }),
      });
      if (!res.ok) {
        try { await lead.set({ status: 'send-failed', updatedAt: ts }, { merge: true }); } catch (e) { /* ignore */ }
        throw new Error('Could not send the email right now. Your address is saved - please try again in a minute.');
      }
      try { await lead.set({ status: 'sent', sentAt: ts }, { merge: true }); } catch (e) { /* ignore */ }
      try { localStorage.setItem('inv:email', email); } catch (e) { /* ignore */ }
      markSent(id, email);
    }

    /* popup: "Enter your Gmail ID" */
    function askEmail(id, onSent) {
      const pop = el('div', { class: 'ip-sheet ip-sheet--pop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Send invitation link to email' });
      const box = el('div', { class: 'ip-sheet__box' });
      pop.append(box); modal.append(pop);
      let finished = false, timer = 0;
      const close = () => { clearInterval(timer); pop.remove(); if (finished) returnHome(); };
      const finish = (title, text) => {
        finished = true; box.innerHTML = '';
        let left = 4;
        const home = el('button', { type: 'button', class: 'ip-btn ip-btn--primary ip-btn--block', text: 'Back to Create Invitations', onclick: close });
        const cd = el('p', { class: 'ip-hint ip-count', text: `Returning to Create Invitations in ${left}s…` });
        box.append(el('button', { type: 'button', class: 'ip-iconbtn ip-sheet__x', 'aria-label': 'Close', text: '×', onclick: close }),
          el('h3', { text: title }), el('p', { class: 'ip-hint', text }), cd, home);
        home.focus({ preventScroll: true });
        timer = setInterval(() => { left -= 1; if (left <= 0) close(); else cd.textContent = `Returning to Create Invitations in ${left}s…`; }, 1000);
      };
      pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
      let saved = ''; try { saved = localStorage.getItem('inv:email') || ''; } catch (e) { /* ignore */ }
      const input = el('input', { type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'yourname@gmail.com', value: saved, 'aria-label': 'Your Gmail ID', maxlength: 120 });
      const err = el('p', { class: 'ip-err', hidden: true });
      const send = el('button', { type: 'button', class: 'ip-btn ip-btn--primary ip-btn--block', text: 'Send link to my email' });
      box.append(
        el('button', { type: 'button', class: 'ip-iconbtn ip-sheet__x', 'aria-label': 'Close', text: '×', onclick: close }),
        el('h3', { text: 'Enter your Gmail ID' }),
        el('p', { class: 'ip-hint', text: 'Your invitation link will be sent to this email address.' }),
        el('div', { class: 'ip-emailbox' }, input), err, send);
      const go = async () => {
        err.hidden = true;
        const email = input.value.trim().toLowerCase();
        if (!EMAIL_RE.test(email)) { err.textContent = 'Please enter a valid email address.'; err.hidden = false; input.focus(); return; }
        if (sentList(id).includes(email)) {
          finish('Already sent ✓', `The invitation link was already sent to ${maskEmail(email)}. Please check your inbox (and the Spam / Promotions folder).`);
          return;
        }
        if (Date.now() - lastSend < 20000) { err.textContent = 'Please wait a few seconds before sending again.'; err.hidden = false; return; }
        send.disabled = true; send.textContent = 'Sending…';
        try {
          await emailLink(id, email);
          lastSend = Date.now();
          finish('Link sent ✓', `We sent your invitation link to ${maskEmail(email)}. Check your inbox (and the Spam / Promotions folder).`);
          if (onSent) onSent(email);
        } catch (e) { console.error('[InvitationPlatform] email send failed:', e); err.textContent = e.message || String(e); err.hidden = false; send.disabled = false; send.textContent = 'Send link to my email'; }
      };
      send.addEventListener('click', go);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      setTimeout(() => input.focus({ preventScroll: true }), 50);
    }

    function openSheet() {
      const sheet = el('div', { class: 'ip-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Publish invitation' });
      const box = el('div', { class: 'ip-sheet__box' });
      sheet.append(box); modal.append(sheet);
      const close = () => { sheet.remove(); if (published) returnHome(); };
      sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });

      const showForm = () => {
        const g = slugify(state.groom || state.couple?.groom || state.celebrant || '') || 'our';
        const b = slugify(state.bride || state.couple?.bride || '') || 'invitation';
        const err = el('p', { class: 'ip-err', hidden: true });
        const go = el('button', { type: 'button', class: 'ip-btn ip-btn--primary ip-btn--block', text: editingId ? 'Update invitation' : 'Publish invitation' });
        box.innerHTML = '';
        box.append(
          el('button', { type: 'button', class: 'ip-iconbtn ip-sheet__x', 'aria-label': 'Close', text: '×', onclick: close }),
          el('h3', { text: editingId ? 'Update your invitation' : 'Publish your invitation' }),
          el('p', { class: 'ip-hint', text: editingId ? 'Your link stays the same. Guests will see the new version.' : (admin ? 'A private link is created. You will get it on the next screen.' : 'A private link is created for you and sent to your email.') }),
          err, go);
        go.addEventListener('click', async () => {
          err.hidden = true; go.disabled = true; go.textContent = 'Publishing…';
          try {
            let id = null;
            if (editingId) id = await publish(null);
            else {
              /* link name is generated automatically (never shown) - retry if it is already taken */
              for (let n = 0; n < 4 && !id; n++) {
                try { id = await publish(slugify(`${g}-${b}-${randId(6)}`).slice(0, 40).replace(/-+$/, '')); }
                catch (e) { if (!/already taken/.test(e.message) || n === 3) throw e; }
              }
            }
            showDone(id);
          } catch (e) { err.textContent = e.message; err.hidden = false; go.disabled = false; go.textContent = editingId ? 'Update invitation' : 'Publish invitation'; }
        });
      };

      const showDone = (id) => {
        published = true;
        /* admin: show the real link (copy / open) - no email step */
        if (admin) {
          const link = shareUrl(id);
          const inp = el('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Invitation link' });
          inp.addEventListener('focus', () => inp.select());
          const copy = el('button', { type: 'button', class: 'ip-btn ip-btn--primary', text: 'Copy link' });
          copy.addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied ✓'; } catch (e) { inp.select(); toast('Press Ctrl/Cmd + C to copy'); }
          });
          box.innerHTML = '';
          box.append(
            el('button', { type: 'button', class: 'ip-iconbtn ip-sheet__x', 'aria-label': 'Close', text: '×', onclick: close }),
            el('h3', { text: 'Saved ✓' }),
            el('p', { class: 'ip-hint', text: 'The invitation is live at this link. Send it to your client.' }),
            el('div', { class: 'ip-linkbox' }, inp, copy),
            el('div', { class: 'ip-row ip-row--wrap' },
              el('a', { class: 'ip-btn ip-btn--ghost', href: link, target: '_blank', rel: 'noopener', text: 'Open' }),
              el('button', { type: 'button', class: 'ip-btn ip-btn--ghost', text: 'Back to admin', onclick: returnHome })));
          return;
        }
        /* the real link is never put in the DOM - only a masked placeholder */
        const masked = shareUrl('').replace(/^https?:\/\//, '') + '••••••••••';
        const lock = el('div', { class: 'ip-lockurl', 'aria-label': 'Link hidden until you receive it by email' }, el('span', { text: '🔒 ' + masked }));
        const copy = el('button', { type: 'button', class: 'ip-btn ip-btn--primary', text: 'Copy link' });
        const note = el('p', { class: 'ip-hint', hidden: true });
        copy.addEventListener('click', () => askEmail(id, (email) => { note.textContent = `Link sent to ${maskEmail(email)}.`; note.hidden = false; }));
        const rsvpBox = el('div', { class: 'ip-rsvps', hidden: true });
        const rsvpBtn = el('button', { type: 'button', class: 'ip-btn ip-btn--ghost', text: 'View guest replies' });
        rsvpBtn.addEventListener('click', async () => {
          rsvpBtn.disabled = true; rsvpBtn.textContent = 'Loading…';
          try { showRsvps(rsvpBox, await listRsvps(id), id); rsvpBox.hidden = false; } catch (e) { toast(e.message); }
          rsvpBtn.disabled = false; rsvpBtn.textContent = 'Refresh replies';
        });
        const keepEditing = el('button', { type: 'button', class: 'ip-btn ip-btn--ghost', text: 'Back to home', onclick: returnHome });
        box.innerHTML = '';
        box.append(
          el('button', { type: 'button', class: 'ip-iconbtn ip-sheet__x', 'aria-label': 'Close', text: '×', onclick: close }),
          el('h3', { text: 'Your invitation is live 🎉' }),
          el('p', { class: 'ip-hint', text: 'Tap “Copy link” and enter your Gmail ID. We will email the invitation link to you, then bring you back to Create Invitations.' }),
          el('div', { class: 'ip-linkbox' }, lock, copy),
          note,
          el('div', { class: 'ip-row ip-row--wrap' }, rsvpBtn, keepEditing),
          rsvpBox);
      };
      showForm();
    }

    function showRsvps(box, rows, id) {
      box.innerHTML = '';
      if (!rows.length) { box.append(el('p', { class: 'ip-hint', text: 'No responses yet.' })); return; }
      const yes = rows.filter((r) => /Accepts/.test(r.attendance));
      box.append(el('p', { class: 'ip-hint', text: `${rows.length} responses · ${yes.length} attending · ${yes.reduce((s, r) => s + (r.guests || 0), 0)} guests` }));
      const t = el('table', { class: 'ip-table' }, el('thead', {}, el('tr', {}, ['Name', 'Reply', 'Guests', 'Phone', 'Diet', 'Message'].map((h) => el('th', { text: h })))));
      const tb = el('tbody');
      rows.forEach((r) => tb.append(el('tr', {}, [r.name, /Accepts/.test(r.attendance) ? 'Yes' : 'No', r.guests, r.phone, r.dietary, r.message].map((c) => el('td', { text: c == null ? '' : String(c) })))));
      t.append(tb);
      const csvBtn = el('button', { type: 'button', class: 'ip-btn ip-btn--sm', text: 'Download CSV' });
      csvBtn.addEventListener('click', () => {
        const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
        const head = ['name', 'email', 'phone', 'attendance', 'guests', 'dietary', 'message', 'date'];
        const lines = [head.join(',')].concat(rows.map((r) => head.map((h) => q(h === 'date' && r.createdAt ? r.createdAt.toDate().toISOString() : r[h])).join(',')));
        const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: `rsvps-${id}.csv` });
        document.body.append(a); a.click(); a.remove();
      });
      box.append(el('div', { class: 'ip-table-wrap' }, t), csvBtn);
    }

    async function publish(slug) {
      const missing = (def.required || []).filter((p) => !String(getPath(state, p) || '').trim());
      if (missing.length) throw new Error('Please fill in: ' + missing.map((p) => (def.requiredLabels || {})[p] || p).join(', '));
      const wa = String(state.rsvpWhatsapp || '').trim(), em = String(state.rsvpEmail || '').trim();
      const replyStep = groupsAll.find((g) => g.fields.some((f) => f.path === 'rsvpWhatsapp'));
      const needContact = !!replyStep && isOn(replyStep);
      if (needContact && !wa) throw new Error('Please enter your WhatsApp number in the "Join Us?" step. Guest replies are sent to it.');
      if (wa && waDigits(wa).length < 11) throw new Error('Your WhatsApp number looks incomplete. Use country code + number, e.g. 98765 43210.');
      if (needContact && !em) throw new Error('Please enter your email in the "Join Us?" step.');
      if (em && !EMAIL_OK.test(em)) throw new Error('Your email address is not valid.');
      const user = await currentUser();
      const payload = clone(state);
      const title = def.title ? def.title(payload) : def.name;
      const ref = (id) => db().collection(COL).doc(id);
      try {
        if (editingId) {
          await ref(editingId).update({ data: payload, title, templateId: def.id, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        } else {
          if (!slug || !/^[a-z0-9][a-z0-9-]{2,38}[a-z0-9]$/.test(slug)) throw new Error('Link name must be 4–40 characters: letters, numbers and dashes.');
          if ((await ref(slug).get()).exists) throw new Error('That link name is already taken. Try another.');
          const ts = firebase.firestore.FieldValue.serverTimestamp();
          await ref(slug).set({ templateId: def.id, title, data: payload, ownerUid: user.uid, status: 'published', schemaVersion: 1, createdAt: ts, updatedAt: ts });
          editingId = slug;
          try { localStorage.removeItem(draftKey); } catch (e) { /* ignore */ }
        }
      } catch (e) {
        if (e.code === 'permission-denied') throw new Error('Permission denied. Check the Firestore rules (see firestore.rules).');
        throw e;
      }
      /* admin work must not appear in the browser's "Your invitations" strip */
      if (!admin) addMine({ id: editingId, templateId: def.id, title, at: Date.now() });
      return editingId;
    }

    /* ----- chrome interactions ----- */
    const setTab = (t) => { modal.dataset.tab = t; modal.querySelectorAll('.ip-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); };
    modal.querySelectorAll('.ip-tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    modal.querySelectorAll('[data-dev]').forEach((b) => b.addEventListener('click', () => {
      modal.querySelectorAll('[data-dev]').forEach((x) => x.classList.toggle('on', x === b));
      phone.dataset.dev = b.dataset.dev;
    }));
    const skipBtn = $('.ip-tool[data-act="skip"]', modal);
    $('.ip-tool[data-act="replay"]', modal).addEventListener('click', loadFrame);
    skipBtn.addEventListener('click', () => { skipIntro = !skipIntro; skipBtn.classList.toggle('on', skipIntro); skipBtn.setAttribute('aria-pressed', String(skipIntro)); loadFrame(); });
    /* full-screen mobile preview */
    const setFull = (on) => {
      modal.classList.toggle('is-full', on);
      if (on) {
        setTab('preview'); phone.dataset.dev = 'phone';
        modal.querySelectorAll('[data-dev]').forEach((x) => x.classList.toggle('on', x.dataset.dev === 'phone'));
        try { if (modal.requestFullscreen && matchMedia('(max-width:900px)').matches) modal.requestFullscreen().catch(() => {}); } catch (e) { /* ignore */ }
      } else if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) { /* ignore */ } }
    };
    modal.querySelectorAll('[data-act="full"]').forEach((b) => b.addEventListener('click', () => setFull(!modal.classList.contains('is-full'))));
    $('[data-act="reset"]', modal).addEventListener('click', () => {
      if (!confirm('Reset everything back to the demo content?')) return;
      state = clone(def.defaults); try { localStorage.removeItem(draftKey); } catch (e) { /* ignore */ }
      renderForm(true); sendData();
    });
    $('[data-act="publish"]', modal).addEventListener('click', openSheet);
    const onKey = (e) => { if (e.key !== 'Escape' || modal.querySelector('.ip-sheet')) return; if (modal.classList.contains('is-full')) setFull(false); else close(); };
    document.addEventListener('keydown', onKey);
    /* after publishing + sending the link: leave the editor and show the Create Invitations landing page
       (admin: just close the editor - close() calls onClose so admin.html can refresh its list) */
    function returnHome() {
      close();
      if (admin) return;
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
      if (gridHost) { renderMine(gridHost); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else location.href = 'create-invitation.html';
    }
    function close() {
      if (document.fullscreenElement) { try { document.exitFullscreen().catch(() => {}); } catch (e) { /* ignore */ } }
      window.removeEventListener('message', onMsg); document.removeEventListener('keydown', onKey);
      modal.remove(); document.documentElement.classList.remove('ip-lock'); openModal = null;
      if (onClose) { try { onClose(published); } catch (e) { /* ignore */ } }
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && modal.classList.contains('is-full') && matchMedia('(max-width:900px)').matches) modal.classList.remove('is-full'); });
    $('[data-act="close"]', modal).addEventListener('click', close);

    renderForm();
    document.documentElement.classList.add('ip-lock');
    document.body.append(modal);
    openModal = { close };
    loadFrame();
    $('[data-act="close"]', modal).focus({ preventScroll: true });
  }

  /* =========================================================
     TEMPLATE GALLERY (cards that open the popup)
     ========================================================= */
  let gridHost = null;
  /* "Your invitations" strip - rebuilt whenever the landing page is shown again */
  function renderMine(host) {
    const old = document.querySelector('.ip-mine'); if (old) old.remove();
    const mine = readMine();
    if (!mine.length) return;
    host.before(el('div', { class: 'ip-mine' }, el('b', { text: 'Your invitations: ' }),
      mine.map((m) => {
        const chip = el('button', { type: 'button', class: 'ip-chip', text: m.title || 'My invitation' });
        chip.addEventListener('click', async () => {
          try { const doc = await getInvitation(m.id); if (doc) openEditor(doc.templateId, { doc }); } catch (e) { console.warn('[InvitationPlatform]', e.message); }
        });
        return chip;
      })));
  }

  async function renderGrid(host) {
    host.classList.add('ip-grid');
    const ids = await discoverTemplates();
    const defs = (await Promise.all(ids.map(loadTemplate))).filter(Boolean);
    defs.forEach(applySettings);
    host.innerHTML = '';
    const categories = ['All', 'Wedding', 'Engagement', 'Save the date', 'Reception', 'Birthday', 'Baby shower'];
    /* a template with a brand-new category (e.g. "Housewarming") gets its filter chip automatically */
    defs.forEach((d) => (d.categories || [d.occasion]).forEach((c) => {
      c = String(c || '').trim();
      if (c && !categories.some((x) => x.toLowerCase() === c.toLowerCase())) categories.push(c);
    }));
    if (defs.some((d) => d.featured)) categories.splice(1, 0, 'Featured');
    const filters = el('nav', { class: 'ip-filters', 'aria-label': 'Filter invitation templates' });
    const cards = [];
    let activeCategory = 'All';
    const filterCards = () => {
      let visible = 0;
      cards.forEach(({ card, values }) => {
        const show = activeCategory === 'All' || values.includes(activeCategory.toLowerCase());
        card.hidden = !show;
        if (show) visible++;
      });
      empty.hidden = visible > 0;
      /* keep the admin's order (no random shuffle), still animated */
      const visibleCards = cards.filter(({ card }) => !card.hidden).sort((a, b) => a.rank - b.rank);
      visibleCards.forEach(({ card }, i) => {
        card.style.setProperty('--ip-shuffle-delay', `${i * 45}ms`);
        card.classList.remove('ip-card--shuffling');
        void card.offsetWidth;
        card.classList.add('ip-card--shuffling');
        host.append(card);
        const clearShuffle = (event) => {
          if (event.target !== card || event.animationName !== 'ipCardShuffle') return;
          card.classList.remove('ip-card--shuffling');
          card.removeEventListener('animationend', clearShuffle);
        };
        card.addEventListener('animationend', clearShuffle);
      });
    };
    categories.forEach((category, i) => {
      const button = el('button', { type: 'button', text: category, 'aria-pressed': i === 0 ? 'true' : 'false' });
      button.addEventListener('click', () => {
        activeCategory = category;
        filters.querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        filterCards();
      });
      filters.append(button);
    });
    host.before(filters);
    const empty = el('p', { class: 'ip-empty', text: 'No templates in this category yet.', hidden: true });
    host.after(empty);
    gridHost = host;
    renderMine(host);
    defs.forEach((def, i) => {
      const values = (def.categories || [def.occasion || '']).map((value) => String(value).toLowerCase());
      if (def.featured) values.push('featured');
      const { title, sub } = splitName(def);
      const tagLine = String(def.tag || '').split('·').slice(1).join('·').trim() || sub;
      const img = el('img', { class: 'ip-card__img', src: cardImg(def), alt: `${def.name} invitation template`, width: 390, height: 540, decoding: 'async', loading: i < 3 ? 'eager' : 'lazy' });
      if (i < 3) img.setAttribute('fetchpriority', 'high');
      const card = el('button', { type: 'button', class: 'ip-card', 'aria-label': `Customize ${def.name}` },
        el('span', { class: 'ip-card__stage' },
          img,
          el('span', { class: 'ip-card__occ', text: def.occasion || 'Invitation' }),
          def.featured ? el('span', { class: 'ip-card__feat', text: '★ Featured' }) : null,
          el('span', { class: 'ip-card__anim' }, el('i'), 'Animated')),
        el('span', { class: 'ip-card__body' },
          el('span', { class: 'ip-card__info' }, el('b', { text: title }), tagLine ? el('small', { text: tagLine }) : null),
          el('span', { class: 'ip-card__go', 'aria-hidden': 'true', html: SVG(IC.arrow) })));
      card.addEventListener('click', () => openEditor(def.id));
      host.append(card);
      cards.push({ card, values, rank: i });
    });
    if (!defs.length) host.append(el('p', { text: 'No templates found.' }));
    /* "15+ Premium Designs": keep the number in step with the gallery */
    if (defs.length) document.querySelectorAll('[data-ip-count]').forEach((n) => { n.textContent = defs.length + '+'; });
  }

  async function init() {
    const host = $('#ipGrid');
    const q = new URLSearchParams(location.search);
    if (host) await renderGrid(host);
    if (!host && !q.get('edit')) return;
    if (q.get('edit')) {
      try {
        const doc = await getInvitation(q.get('edit'));
        if (doc) return openEditor(doc.templateId, { doc });
      } catch (e) { console.warn('[InvitationPlatform]', e.message); }
    }
    if (q.get('template')) openEditor(q.get('template'));
  }

  window.InvitationPlatform = {
    register, loadTemplate, entryUrl, mergeData, getInvitation, saveRsvp, listRsvps, upload,
    applySkips, applySkipsRetry, notifyHost, openRsvpWhatsApp, waLink, waDigits,
    openEditor, renderGrid, shareUrl, config: CFG,
    useApp, listAllTemplates, loadSettings,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  if (document.getElementById('ipGrid') || /[?&](edit|template)=/.test(location.search)) {
    const warm = () => ensureFirebase(true).catch(() => {});
    window.addEventListener('load', () => (window.requestIdleCallback ? requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500)));
  }
})();