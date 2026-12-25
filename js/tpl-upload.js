/* =========================================================
   TEMPLATE UPLOAD (admin panel): zip -> checks -> Firestore (free Spark plan, no Storage needed):
   file bytes are saved in 700 KB chunks at templates/{id}/blobs/v<n>_<fileIndex>_<chunk>,
   details at templates/{id} as a draft -> preview -> publish.
   ========================================================= */
(function () {
  'use strict';

  const LIMITS = { zipMB: 50, totalMB: 60, fileMB: 25, files: 200 };
  const TYPES = {
    html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', txt: 'text/plain',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon',
    mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  };
  const MB = 1048576;
  const CHUNK = 700000; /* a Firestore document is limited to 1 MiB */
  const ext = (p) => (p.includes('.') ? p.split('.').pop().toLowerCase() : '');
  const JUNK = /(^|\/)(__MACOSX(\/|$)|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i;

  /* Opens the zip in the browser and returns { files:[{path,data,type}], size }. Throws one Error listing every problem. */
  async function readZip(file, JSZip) {
    if (file.size > LIMITS.zipMB * MB) throw new Error(`The zip is larger than ${LIMITS.zipMB} MB.`);
    let zip;
    try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Error('This file could not be opened as a zip.'); }
    let entries = Object.values(zip.files).filter((f) => !f.dir && !JUNK.test(f.name));
    if (!entries.length) throw new Error('The zip is empty.');
    if (entries.length > LIMITS.files) throw new Error(`Too many files (${entries.length}). The limit is ${LIMITS.files}.`);
    /* "Compress folder" wraps everything in one folder: strip it */
    const top = entries[0].name.split('/')[0] + '/';
    const cut = entries.every((f) => f.name.startsWith(top)) ? top.length : 0;

    const bad = [];
    let declared = 0;
    for (const f of entries) {
      /* JSZip cleans "../" out of names; the original is kept in unsafeOriginalName */
      const raw = f.unsafeOriginalName || f.name, path = f.name.slice(cut);
      if (/(^|\/)\.\.(\/|$)|^\/|\\/.test(raw) || !path.split('/').every((s) => /^[A-Za-z0-9_][A-Za-z0-9_ ().-]*$/.test(s))) bad.push(`${raw}: rename it (use letters, numbers, space, - _ . only; no hidden files)`);
      else if (/\.(php\d*|phtml|phar)(\.|$)/i.test(path)) bad.push(`${path}: PHP files are not allowed`);
      else if (!TYPES[ext(path)]) bad.push(`${path}: this file type is not allowed`);
      const n = (f._data && f._data.uncompressedSize) || 0;
      declared += n;
      if (n > LIMITS.fileMB * MB) bad.push(`${path}: larger than ${LIMITS.fileMB} MB`);
    }
    /* checked before unpacking, so a "zip bomb" never fills the memory */
    if (declared > LIMITS.totalMB * MB) bad.push(`Unpacked size is over ${LIMITS.totalMB} MB`);
    if (bad.length) throw new Error(bad.slice(0, 8).join('\n') + (bad.length > 8 ? `\n…and ${bad.length - 8} more` : ''));

    const files = [];
    let size = 0;
    for (const f of entries) {
      const path = f.name.slice(cut), data = await f.async('uint8array');
      size += data.length;
      if (data.length > LIMITS.fileMB * MB || size > LIMITS.totalMB * MB) throw new Error('The unpacked files are larger than allowed.');
      if (/^(html|css|js|json|txt|svg)$/.test(ext(path)) && /<\?php/i.test(new TextDecoder().decode(data))) throw new Error(`${path}: contains PHP code`);
      const low = path.toLowerCase();
      files.push({ path: ['register.js', 'index.html', 'card.jpg'].includes(low) ? low : path, data, type: TYPES[ext(path)] });
    }
    for (const need of ['register.js', 'index.html']) {
      if (!files.some((f) => f.path === need)) throw new Error(`${need} is missing. It must be at the top level of the zip.`);
    }
    return { files, size };
  }

  /* images/, videos/, assets/ paths mentioned in the code */
  const REF = /["'`(]\s*(?:\.\/)?((?:images|videos|assets)\/[^"'`()?#<>\n]+?\.(?:jpe?g|png|webp|gif|avif|svg|mp4|webm|mp3|m4a|wav|ogg))(?=["'`)?#])/gi;

  /* Files the code asks for but the zip does not have. Names are case-sensitive on the server. */
  function missingRefs(files) {
    const have = new Set(files.map((f) => f.path)), miss = new Set();
    for (const f of files) {
      if (!/^(html|css|js|json)$/.test(ext(f.path))) continue;
      for (const m of new TextDecoder().decode(f.data).matchAll(REF)) if (!have.has(m[1])) miss.add(m[1]);
    }
    return [...miss];
  }

  /* The editor reads "images/…" in register.js as the WEBSITE's images folder.
     Point the ones that are inside this zip at templates/{id}/ instead. */
  function localizePaths(files, def, root) {
    const have = new Set(files.map((f) => f.path));
    const reg = files.find((f) => f.path === 'register.js');
    const full = (p) => `${root}templates/${def.id}/${p}`;
    const code = new TextDecoder().decode(reg.data).replace(/(["'`])(?:\.\/)?((?:images|videos|assets)\/[^"'`\n]+?)\1/g,
      (all, q, p) => (have.has(p) ? q + full(p) + q : all));
    reg.data = new TextEncoder().encode(code);
    const card = def.card.replace(/^\.\//, '');
    if (have.has(card)) def.card = full(card);
  }

  function summary(files) {
    const count = (re) => files.filter((f) => re.test(ext(f.path))).length;
    return `${count(/^(jpe?g|png|webp|gif|avif|svg|ico)$/)} images, ${count(/^(mp4|webm)$/)} videos, ${count(/^(mp3|m4a|wav|ogg)$/)} audio`;
  }

  /* Runs register.js in a sandboxed frame (no access to this page or the login) to read the template's details. */
  function probe(code) {
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts'); frame.hidden = true;
      const done = (fn, v) => { clearTimeout(timer); removeEventListener('message', onMsg); frame.remove(); fn(v); };
      const onMsg = (e) => {
        if (e.source !== frame.contentWindow || !e.data || !e.data.tplProbe) return;
        if (e.data.def) done(resolve, e.data.def); else done(reject, new Error('register.js has an error: ' + e.data.error));
      };
      const timer = setTimeout(() => done(reject, new Error('register.js did not call InvitationPlatform.register(…).')), 5000);
      addEventListener('message', onMsg);
      const safe = JSON.stringify(code).replace(/</g, '\\u003c');
      frame.srcdoc = `<script>
        const send = (m) => parent.postMessage(Object.assign({ tplProbe: true }, m), '*');
        window.InvitationPlatform = { config: {}, register(d) {
          send({ def: { id: String(d.id || ''), name: String(d.name || ''), occasion: String(d.occasion || ''), card: String(d.card || ''), entry: String(d.entry || '') } });
        } };
        addEventListener('error', (e) => send({ error: e.message }));
        const s = document.createElement('script'); s.textContent = ${safe}; document.head.append(s);
      <\/script>`;
      document.body.append(frame);
    });
  }

  function checkDef(def, files) {
    const has = (p) => files.some((f) => f.path === p);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/i.test(def.id) || def.id.length > 60) throw new Error('register.js needs an id made of letters, numbers and hyphens, e.g. "royal-ivory".');
    if (!def.name) throw new Error('register.js needs a name.');
    if (def.entry && def.entry !== `templates/${def.id}/index.html`) throw new Error(`register.js: remove "entry" or set it to templates/${def.id}/index.html.`);
    if (!def.card && !has('card.jpg')) throw new Error('card.jpg is missing (the gallery card image).');
  }

  const blobId = (version, fi, ci) => `v${version}_${fi}_${ci}`;
  function blobIds(version, chunks) {
    const ids = [];
    (chunks || []).forEach((n, fi) => { for (let ci = 0; ci < n; ci++) ids.push(blobId(version, fi, ci)); });
    return ids;
  }
  async function removeBlobs(db, id, ids) {
    const col = db.collection('templates').doc(id).collection('blobs');
    for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map((b) => col.doc(b).delete().catch(() => {})));
  }

  /* ---------------- admin UI ---------------- */
  function howToFix(msg) {
    const tips = [
      [/is missing/, 'Select the files themselves (or their one folder), compress them, and choose the new zip.'],
      [/did not call/, 'register.js must contain InvitationPlatform.register({ id: "my-birthday", name: "My Birthday", … }). A plain web page script will not work.'],
      [/has an error/, 'Open register.js and correct the line with the error, then zip again.'],
      [/already (published|used)/, 'Change the id in register.js, then zip again.'],
      [/not allowed/, 'Videos must be .mp4 or .webm, pictures .jpg .png .webp .gif .avif or .svg. Convert .mov and .heic files first.'],
      [/larger than/, 'Compress the video (720p mp4 is enough for phones) and zip again.'],
      [/could not be opened/, 'Use a normal .zip file (not .rar or .7z).'],
    ];
    const hit = tips.find(([re]) => re.test(msg));
    return hit ? '\n\nHow to fix: ' + hit[1] : '';
  }

  /* ctx = { db, user, esc, toast, niceError, openModal, confirmBox, takenIds:Set, refresh() } */
  function openUpload(ctx) {
    let ready = null;
    const m = ctx.openModal('Upload a template',
      '<div class="f"><label for="tplZip" id="tplDrop" style="display:block;border:2px dashed var(--muted);border-radius:12px;padding:24px;text-align:center;cursor:pointer">' +
      '<b>Drag your zip here, or choose a file</b><br><input type="file" id="tplZip" accept=".zip" style="margin-top:10px"></label>' +
      `<div class="hint">Zip the whole template folder. It must have:<br>index.html: the invitation page<br>register.js: the template's id and name<br>card.jpg: the gallery picture<br>It can also have folders such as images/ and videos/, plus CSS, music and fonts.<br>Limits: zip ${LIMITS.zipMB} MB, unpacked ${LIMITS.totalMB} MB, one file ${LIMITS.fileMB} MB, ${LIMITS.files} files.</div></div>` +
      '<img id="tplThumb" alt="Gallery card preview" hidden style="display:block;max-height:180px;max-width:100%;margin:0 auto 10px;border-radius:8px">' +
      '<div id="tplReport" role="status" style="white-space:pre-line"></div><div class="bar-progress" id="tplProg" hidden><i></i></div>', 'Upload as draft', async () => {
      if (!ready) { ctx.toast('Choose a zip that passes the checks first.', true); return false; }
      const { def, files, size, version, old } = ready;
      const prog = m.form.querySelector('#tplProg'); prog.hidden = false;
      let sent = 0;
      const done = [], chunks = [];
      const col = ctx.db.collection('templates').doc(def.id).collection('blobs');
      try {
        for (let fi = 0; fi < files.length; fi++) {
          const f = files[fi], n = Math.max(1, Math.ceil(f.data.length / CHUNK));
          for (let ci = 0; ci < n; ci++) {
            const part = f.data.subarray(ci * CHUNK, (ci + 1) * CHUNK);
            await col.doc(blobId(version, fi, ci)).set({ data: firebase.firestore.Blob.fromUint8Array(part), path: f.path });
            done.push(blobId(version, fi, ci)); sent += part.length;
            const pct = Math.round((sent / Math.max(size, 1)) * 100);
            prog.firstElementChild.style.width = pct + '%';
            m.form.querySelector('#tplReport').textContent = `Uploading… ${pct}%. Keep this window open.`;
          }
          chunks.push(n);
        }
        await ctx.db.collection('templates').doc(def.id).set({
          name: def.name, occasion: def.occasion, card: def.card, version, status: 'draft',
          files: files.map((f) => f.path), chunks, size, uploadedBy: ctx.user.email || ctx.user.uid,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
      } catch (e) { await removeBlobs(ctx.db, def.id, done); throw e; }
      if (old) await removeBlobs(ctx.db, def.id, blobIds(old.version, old.chunks));
      ctx.toast('Uploaded as a draft. Preview it, then publish.');
      ctx.refresh();
    });

    const report = m.form.querySelector('#tplReport');
    let run = 0;
    const input = m.form.querySelector('#tplZip'), drop = m.form.querySelector('#tplDrop'), thumb = m.form.querySelector('#tplThumb');
    ['dragover', 'drop'].forEach((t) => drop.addEventListener(t, (e) => {
      e.preventDefault();
      if (t === 'drop' && e.dataTransfer.files.length) { input.files = e.dataTransfer.files; input.dispatchEvent(new Event('change')); }
    }));
    input.addEventListener('change', async (e) => {
      const f = e.target.files[0], mine = ++run;
      ready = null; thumb.hidden = true; if (!f) return;
      report.textContent = 'Checking…';
      try {
        if (!window.JSZip) throw new Error('The zip reader did not load. Check your connection and reload the page.');
        const z = await readZip(f, window.JSZip);
        const def = await probe(new TextDecoder().decode(z.files.find((x) => x.path === 'register.js').data));
        checkDef(def, z.files);
        const missing = missingRefs(z.files);
        localizePaths(z.files, def, new URL('.', document.baseURI).pathname);
        z.size = z.files.reduce((n, x) => n + x.data.length, 0);
        const snap = await ctx.db.collection('templates').doc(def.id).get();
        const old = snap.exists ? snap.data() : null;
        if (old && old.status === 'published') throw new Error(`"${def.id}" is already published. Give this template a new id.`);
        if (!old && ctx.takenIds.has(def.id.toLowerCase())) throw new Error(`"${def.id}" is already used by a template on the website. Give this one a new id.`);
        if (mine !== run) return;
        ready = { def, ...z, old, version: old ? old.version + 1 : 1 };
        const card = z.files.find((x) => x.path === 'card.jpg');
        if (card) { if (thumb.src) URL.revokeObjectURL(thumb.src); thumb.src = URL.createObjectURL(new Blob([card.data], { type: card.type })); thumb.hidden = false; }
        report.textContent = `✅ Ready: ${def.name} (${def.id}), ${z.files.length} files (${summary(z.files)}), ${(z.size / MB).toFixed(1)} MB.` +
          (missing.length ? `\n⚠️ Used in the code but not in the zip (check the spelling and capital letters):\n${missing.slice(0, 8).join('\n')}${missing.length > 8 ? `\n…and ${missing.length - 8} more` : ''}` : '') + (old ? '\nThis replaces the earlier draft.' : '') + '\nNext: press “Upload as draft”, then Preview and Publish.';
      } catch (err) { if (mine === run) { const msg = ctx.niceError(err); report.textContent = '❌ ' + msg + howToFix(msg); } }
    });
  }

  /* Drafts are listed from Firestore only: their code does not run until someone presses Preview. */
  async function drawDrafts(host, ctx) {
    let drafts;
    try {
      const snap = await ctx.db.collection('templates').where('status', '==', 'draft').get();
      drafts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (e) { host.innerHTML = '<div class="panel">Drafts could not be loaded: ' + ctx.esc(ctx.niceError(e)) + '</div>'; return; }
    if (!drafts.length) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="panel"><h3>Drafts</h3><p>Not in the gallery yet. Preview each one before publishing.</p>' + drafts.map((d) =>
      `<div class="bar" data-draft="${ctx.esc(d.id)}" style="margin:0 0 8px"><b>${ctx.esc(d.name)}</b><span style="color:var(--muted)">${ctx.esc(d.id)}, uploaded by ${ctx.esc(d.uploadedBy)}</span><span class="grow"></span>` +
      `<a class="btn sm" data-act="preview" href="create-invitation.html?template=${encodeURIComponent(d.id)}" target="_blank" rel="noopener">Preview</a>` +
      '<button class="btn sm primary" data-act="publish" disabled title="Preview it first">Publish</button><button class="btn sm danger" data-act="discard">Discard</button></div>').join('') + '</div>';

    host.querySelectorAll('[data-draft]').forEach((row) => {
      const d = drafts.find((x) => x.id === row.dataset.draft), ref = ctx.db.collection('templates').doc(d.id);
      const pub = row.querySelector('[data-act=publish]');
      row.querySelector('[data-act=preview]').addEventListener('click', () => { pub.disabled = false; pub.title = ''; });
      pub.addEventListener('click', async () => {
        pub.disabled = true;
        try {
          /* publish only what was previewed: stop if someone uploaded a newer copy meanwhile */
          await ctx.db.runTransaction(async (t) => {
            const now = await t.get(ref);
            if (!now.exists || now.data().version !== d.version) throw new Error('This draft changed. Reload and preview it again.');
            t.update(ref, { status: 'published', publishedAt: firebase.firestore.FieldValue.serverTimestamp() });
          });
          ctx.toast('Published. It is now in the gallery.'); ctx.refresh();
        } catch (e) { ctx.toast(ctx.niceError(e), true); pub.disabled = false; }
      });
      row.querySelector('[data-act=discard]').addEventListener('click', async () => {
        if (!(await ctx.confirmBox('Discard draft', `Delete the draft “${ctx.esc(d.name)}” and its files?`, 'Discard'))) return;
        try { await ref.delete(); await removeBlobs(ctx.db, d.id, blobIds(d.version, d.chunks)); ctx.toast('Draft discarded'); ctx.refresh(); }
        catch (e) { ctx.toast(ctx.niceError(e), true); }
      });
    });
  }

  const api = { readZip, checkDef, missingRefs, localizePaths, probe, openUpload, drawDrafts, LIMITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.TemplateUpload = api;
})();