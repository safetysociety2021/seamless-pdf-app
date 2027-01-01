// Admin for Seamless PDF App and the ELD service. Static preview: data lives in this browser's localStorage
// (the website's "Get updates" form and cancel survey write here too). Nothing is emailed; codes don't reach checkout yet.
(() => {
  const STORE = 'seamless-admin-v1';
  const $ = s => document.querySelector(s), main = $('#main');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const day = iso => iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const nid = () => Date.now() + Math.floor(Math.random() * 1e6);

  // ---------- Data ----------
  // ---------- Messages are written in Markdown ----------
  // Plain Markdown for text, plus one-line blocks for the designed parts:
  //   [[button Open the app | https://...]]   [[promo]]   [[divider]]   [[signature]]   [[image https://... | description]]
  // A "- " list becomes a list with check marks; "> " becomes a highlighted note. Old HTML messages still work.
  const ICON = {"bold": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8\" /></svg>", "italic": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><line x1=\"19\" x2=\"10\" y1=\"4\" y2=\"4\" /> <line x1=\"14\" x2=\"5\" y1=\"20\" y2=\"20\" /> <line x1=\"15\" x2=\"9\" y1=\"4\" y2=\"20\" /></svg>", "heading": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M18 20V4\" /> <path d=\"M6 12h12\" /> <path d=\"M6 20V4\" /></svg>", "list": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h.01\" /> <path d=\"M3 12h.01\" /> <path d=\"M3 19h.01\" /> <path d=\"M8 5h13\" /> <path d=\"M8 12h13\" /> <path d=\"M8 19h13\" /></svg>", "text-quote": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M17 5H3\" /> <path d=\"M21 12H8\" /> <path d=\"M21 19H8\" /> <path d=\"M3 12v7\" /></svg>", "link": "<svg class=\"i\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13\" /> <path d=\"m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11\" /> <path d=\"m9 15 6-6\" /></svg>"};
  const TOOLS = [
    ['bold', 'Bold (Ctrl+B)'], ['italic', 'Italic (Ctrl+I)'], ['heading', 'Heading'],
    ['list', 'List with check marks'], ['text-quote', 'Highlighted note'], ['link', 'Link'],
  ];
  const BLOCK_BTNS = [['button', 'Button'], ['promo', 'Promo code box'], ['image', 'Picture'], ['divider', 'Divider'], ['signature', 'Signature']];
  const editorHtml = (id, body) => `<div class="rte-wrap">
    <div class="rte-head"><span>Message</span><button type="button" class="linkish" data-mode>Edit as text</button></div>
    <div class="rte-bar" role="toolbar" aria-label="Formatting">
      ${TOOLS.map(([k, t]) => `<button type="button" data-cmd="${k}" title="${t}" aria-label="${t}">${ICON[k]}</button>`).join('')}
      <span class="sep"></span>
      ${['name', 'promo_code'].map(v => `<button type="button" data-var="${v}" class="fld" title="Insert the subscriber's ${v === 'name' ? 'first name' : 'promo code'}">${v === 'name' ? 'First name' : 'Promo code'}</button>`).join('')}
    </div>
    <div class="rte-blocks"><span>Add:</span>${BLOCK_BTNS.map(([k, l]) => `<button type="button" data-add="${k}">+ ${l}</button>`).join('')}</div>
    <div class="rte" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true" aria-label="Message" data-placeholder="Write your message…"></div>
    <textarea id="${id}" class="rte-src" rows="16" spellcheck="true" hidden>${esc(body)}</textarea>
    <p class="hint-s rte-hint" hidden>Markdown: <span class="code"># Heading</span> · <span class="code">**bold**</span> · <span class="code">*italic*</span> · <span class="code">- list</span> · <span class="code">> note</span> · <span class="code">[link](https://…)</span></p>
  </div>`;
  const safeUrl = u => /^(https?:|mailto:|\{\{)/i.test(u.trim()) ? u.trim() : '#';
  function inline(t) {
    return esc(t)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, txt, u) => `<a href="${esc(safeUrl(u.replace(/&amp;/g, '&')))}" style="color:{{color}};font-weight:bold">${txt}</a>`)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>').replace(/(^|\W)_(?!\s)(.+?)_(?=\W|$)/g, '$1<i>$2</i>');
  }
  function markdown(src) {
    if (/^\s*</.test(src)) return src; // a message written in HTML before Markdown came in
    const out = [], lines = String(src).replace(/\r/g, '').split('\n');
    let para = [], list = null;
    const flushPara = () => { if (para.length) out.push(`<p style="margin:0 0 16px">${para.map(inline).join('<br>')}</p>`); para = []; };
    const flushList = () => {
      if (!list) return;
      out.push(list.ordered
        ? `<ol style="margin:0 0 16px;padding-left:22px">${list.items.map(i => `<li style="margin:4px 0">${inline(i)}</li>`).join('')}</ol>`
        : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 16px">${list.items.map(i => `<tr><td width="28" valign="top" style="padding:5px 0;color:{{color}};font-size:17px;font-weight:bold">&#10003;</td><td style="padding:5px 0;font-size:16px;color:#22324a">${inline(i)}</td></tr>`).join('')}</table>`);
      list = null;
    };
    const flush = () => { flushPara(); flushList(); };
    for (const raw of lines) {
      const line = raw.trimEnd(), t = line.trim();
      let m;
      if (!t) { flush(); continue; }
      if ((m = t.match(/^\[\[\s*(\w+)\s*(.*?)\]\]$/))) {
        flush();
        const [a = '', b = ''] = m[2].split('|').map(x => x.trim()), kind = m[1].toLowerCase();
        if (kind === 'button') out.push(`<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="border-radius:6px;background:{{color}}"><a href="${esc(safeUrl(b || '{{site_url}}'))}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px">${esc(a || 'Open')}</a></td></tr></table>`);
        else if (kind === 'promo') out.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td align="center" style="padding:22px;border:2px dashed {{color}};border-radius:12px;background:#f4f8fc"><div style="font-size:12px;letter-spacing:.14em;color:#4a5b70;text-transform:uppercase">${esc(a || 'Your code')}</div><div style="margin-top:6px;font-size:30px;font-weight:bold;letter-spacing:.12em;color:{{color}};font-family:Consolas,Menlo,monospace">{{promo_code}}</div><div style="margin-top:6px;font-size:13px;color:#4a5b70">${esc(b || 'Enter it at checkout')}</div></td></tr></table>`);
        else if (kind === 'divider') out.push('<hr style="border:0;border-top:1px solid #dbe5f0;margin:26px 0">');
        else if (kind === 'signature') out.push(`<p style="margin:26px 0 0;color:#4a5b70">${esc(a || 'Thanks,')}<br><b style="color:#0e1b2b">The {{project}} team</b></p>`);
        else if (kind === 'image') out.push(`<img src="${esc(safeUrl(a))}" width="536" alt="${esc(b)}" style="display:block;width:100%;max-width:536px;height:auto;border-radius:8px;margin:18px 0">`);
        else para.push(t);
        continue;
      }
      if ((m = t.match(/^(#{1,3})\s+(.*)$/))) {
        flush(); const size = [26, 21, 18][m[1].length - 1];
        out.push(`<h${m[1].length} style="margin:0 0 14px;font-size:${size}px;line-height:1.25;color:#0e1b2b">${inline(m[2])}</h${m[1].length}>`); continue;
      }
      if ((m = t.match(/^>\s?(.*)$/))) { flush(); out.push(`<div style="margin:0 0 16px;padding:14px 18px;border-left:4px solid {{color}};background:#f4f8fc;border-radius:6px;color:#22324a">${inline(m[1])}</div>`); continue; }
      if ((m = t.match(/^(?:[-*]|(\d+)[.)])\s+(.*)$/))) {
        flushPara(); const ordered = !!m[1];
        if (list && list.ordered !== ordered) flushList();
        (list ||= { ordered, items: [] }).items.push(m[2]); continue;
      }
      flushList(); para.push(t);
    }
    flush();
    return out.join('\n');
  }

  const SEED_TEMPLATES = name => [
    { name: 'Welcome', subject: `Welcome to ${name}, {{name}}`, body: `# Welcome aboard, {{name}}!\n\nThanks for signing up for ${name} updates. You'll get a short email whenever something new ships: new features, fixes and the occasional discount.\n\n[[button Visit ${name} | {{site_url}}]]\n\n[[signature]]` },
    { name: 'New release', subject: `What's new in ${name}`, body: `# A new version is here\n\nHi {{name}}, here's what changed in the latest update:\n\n- First thing that got better\n- Second thing that got better\n- Third thing that got better\n\nThe app updates itself the next time you open it.\n\n[[button See what's new | {{site_url}}]]\n\n[[signature]]` },
    { name: 'Promo offer', subject: `{{name}}, here's a discount on ${name}`, body: `# A discount, just for you\n\nHi {{name}}, use this code at checkout:\n\n[[promo]]\n\nIt's only valid for a **limited time**, so don't wait too long.\n\n[[button Use my code | {{site_url}}]]\n\n[[signature]]` },
    { name: 'We miss you', subject: `Come back to ${name}`, body: `# We've been busy since you left\n\nHi {{name}}, a lot has improved. Here's a code to make coming back easier:\n\n[[promo]]\n\n[[button Come back | {{site_url}}]]\n\n[[signature]]` },
  ];
  const SITE = 'https://safetysociety2021.github.io/seamless-pdf-app';
  const DEFAULT_PROJECTS = {
    pdf: { name: 'Seamless PDF App', from: 'Seamless PDF App <updates@example.com>', logo: SITE + '/assets/img/icon-192.png', color: '#1477D2', site: SITE, company: 'Safety Society' },
    eld: { name: 'ELD service', from: 'ELD service <updates@example.com>', logo: SITE + '/assets/img/eld-logo-email.png', color: '#0077D5', site: '', company: 'Safety Society' },
  };
  let db = load();
  function load() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) {}
    d.projects ||= {};
    for (const [id, def] of Object.entries(DEFAULT_PROJECTS)) {
      const p = d.projects[id] ||= {};
      p.name ||= def.name; p.from ||= def.from;
      for (const k of ['logo', 'color', 'site', 'company']) if (p[k] === undefined) p[k] = def[k];
      // ELD service got its own logo: replace the old initials badge and teal colour if they were never changed.
      if (id === 'eld' && !p.logo && p.color === '#0F766E') { p.logo = def.logo; p.color = def.color; }
      // Templates from the first version are replaced by the redesigned ones (same names).
      // Starter templates from earlier versions (HTML) are replaced by the Markdown ones; your own templates are kept.
      if ((p.seed || 1) < 3 && p.templates) {
        const fresh = SEED_TEMPLATES(p.name), names = fresh.map(t => t.name);
        const stale = t => names.includes(t.name) && /^\s*</.test(t.body);
        p.templates = [...fresh.filter(f => !p.templates.some(t => t.name === f.name && !stale(t))).map(t => ({ id: nid(), updated_at: new Date().toISOString(), ...t })), ...p.templates.filter(t => !stale(t))];
      }
      p.seed = 3;
      for (const k of ['subscribers', 'promos', 'campaigns', 'feedback']) p[k] ||= [];
      if (!p.templates) p.templates = SEED_TEMPLATES(p.name).map(t => ({ id: nid(), updated_at: new Date().toISOString(), ...t }));
    }
    return d;
  }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast("Couldn't save in this browser."); } };
  addEventListener('storage', e => { if (e.key === STORE) { db = load(); render(); } });

  // ---------- State and shell ----------
  const state = { project: 'pdf', tab: 'overview', template: null, q: '', promoFilter: '' };
  try { Object.assign(state, JSON.parse(sessionStorage.getItem('admin-ui') || '{}')); } catch (e) {}
  if (!db.projects[state.project]) state.project = 'pdf';
  const P = () => db.projects[state.project];
  const setState = o => { Object.assign(state, o); try { sessionStorage.setItem('admin-ui', JSON.stringify(state)); } catch (e) {} render(); };

  function shell() {
    $('#projects').innerHTML = Object.entries(db.projects).map(([id, p]) =>
      `<button role="tab" data-project="${id}" aria-selected="${id === state.project}">${esc(p.name)}</button>`).join('');
    document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === state.tab));
    document.title = `${({ overview: 'Overview', subscribers: 'Subscribers', templates: 'Email templates', promos: 'Promo codes', send: 'Send email' })[state.tab]} · ${P().name} · Admin`;
  }
  $('#projects').addEventListener('click', e => { const b = e.target.closest('[data-project]'); if (b) setState({ project: b.dataset.project, template: null, q: '' }); });
  $('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { setState({ tab: b.dataset.tab }); main.focus({ preventScroll: true }); } });

  let toastTimer;
  function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2900); }
  function confirmBox(title, text, ok = 'OK') {
    const d = $('#dialog'); $('#d-title').textContent = title; $('#d-text').textContent = text; $('#d-ok').textContent = ok;
    return new Promise(res => { d.onclose = () => res(d.returnValue === 'yes'); d.returnValue = ''; d.showModal(); });
  }
  const copy = async text => { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (e) { toast("Couldn't copy."); } };
  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? '')).join(',')).join('\n');

  // ---------- Email layout (the same one the backend will send) ----------
  const fill = (t, v) => String(t).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => v[k] ?? '');
  // The email around every message: brand bar, logo header, message card and footer. Tables and inline styles only.
  const emailHtml = (body, v) => {
    const p = P(), c = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#1477D2', site = p.site || '#';
    const initials = p.name.split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
    const mark = size => p.logo
      ? `<img src="${esc(p.logo)}" width="${size}" height="${size}" alt="${esc(p.name)}" style="display:block;border:0;border-radius:${Math.round(size / 4.5)}px">`
      : `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="${size}" height="${size}" align="center" valign="middle" style="background:${c};border-radius:${Math.round(size / 4.5)}px;color:#fff;font-weight:bold;font-size:${Math.round(size * .36)}px;font-family:Arial,sans-serif">${esc(initials)}</td></tr></table>`;
    const vars = Object.fromEntries(Object.entries({ ...v, site_url: v.site_url && v.site_url !== '#' ? v.site_url : site }).map(([k, x]) => [k, esc(x)]));
    Object.assign(vars, { color: c, project: esc(p.name) });
    return `<!doctype html><html><head><meta name="color-scheme" content="light only"></head><body style="margin:0;padding:0;background:#eef3f9;font-family:Arial,Helvetica,sans-serif;color:#0e1b2b">
<div style="display:none;max-height:0;overflow:hidden">${esc(fill(v.preheader || '', vars))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f9"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
  <tr><td style="padding:0 4px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td valign="middle" width="52">${mark(44)}</td>
    <td valign="middle" style="padding-left:12px;font-size:18px;font-weight:bold;color:#0e1b2b">${esc(p.name)}</td>
    <td valign="middle" align="right">${p.site ? `<a href="${esc(site)}" style="font-size:14px;color:${c};text-decoration:none;font-weight:bold">Visit website &rarr;</a>` : ''}</td>
  </tr></table></td></tr>
  <tr><td style="background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 2px 10px rgba(14,27,43,.06);border:1px solid #dbe5f0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:6px;background:${c};font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="padding:36px 32px 34px;font-size:16px;line-height:1.6;color:#22324a">${fill(markdown(body), vars)}</td></tr></table>
  </td></tr>
  <tr><td align="center" style="padding:28px 24px 8px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td>${mark(28)}</td></tr></table>
    <p style="margin:12px 0 4px;font-size:14px;font-weight:bold;color:#22324a">${esc(p.name)}</p>
    <p style="margin:0 0 14px;font-size:12.5px;color:#6b7c90">${[p.company && esc(p.company), p.site && `<a href="${esc(site)}" style="color:#6b7c90">${esc(site.replace(/^https?:\/\//, ''))}</a>`].filter(Boolean).join(' &middot; ')}</p>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#8a99ab">You're getting this because you subscribed to ${esc(p.name)} updates.<br><a href="${v.unsubscribe_url}" style="color:#8a99ab">Unsubscribe</a> &middot; <a href="${v.unsubscribe_url}" style="color:#8a99ab">Update preferences</a></p>
  </td></tr>
</table></td></tr></table></body></html>`;
  };
  const sampleVars = (promo = '') => ({ name: 'Alex', email: 'alex@example.com', promo_code: promo || 'SAVE20-SAMPLE', unsubscribe_url: '#', site_url: '#' });

  // ---------- Views ----------
  const VIEWS = {
    overview() {
      const p = P(), active = p.subscribers.filter(s => s.status === 'active').length;
      const cancels = p.feedback.filter(f => f.kind === 'cancel'), counts = {};
      cancels.forEach(f => { const r = f.reason || 'No reason given'; counts[r] = (counts[r] || 0) + 1; });
      const reasons = Object.entries(counts).sort((a, b) => b[1] - a[1]), max = reasons.length ? reasons[0][1] : 1;
      return `<div class="a-head"><div><h2>${esc(p.name)}</h2><p>Subscribers, codes and emails for this project.</p></div></div>
      <div class="kpis">
        ${[[active, 'Active subscribers'], [p.subscribers.length - active, 'Unsubscribed'], [p.promos.filter(x => x.status === 'active').length, 'Active promo codes'], [p.campaigns.length, 'Emails sent'], [cancels.length, 'Cancellation answers']]
          .map(([n, l]) => `<div class="card kpi"><b>${n}</b><span>${l}</span></div>`).join('')}
      </div>
      <div class="cols">
        <div class="card"><h3>Why people cancel</h3>${reasons.length ? reasons.map(([r, n]) => `<div class="bar" style="--w:${Math.round(n / max * 100)}%"><span>${esc(r)}</span><em>${n}</em><i></i></div>`).join('') : '<p class="empty">No answers yet. They come from the survey on the cancel page.</p>'}</div>
        <div class="card"><h3>Latest comments</h3>${cancels.filter(f => f.comment).slice(0, 6).map(f => `<p style="margin-bottom:12px"><span class="hint-s">${day(f.created_at)}${f.email ? ' · ' + esc(f.email) : ''}</span><br>${esc(f.comment)}</p>`).join('') || '<p class="empty">No comments yet.</p>'}</div>
      </div>
      <div class="card"><h3>Project settings</h3>
        <form class="row-f" id="settings">
          <label class="f grow"><span>Project name</span><input id="s-name" value="${esc(p.name)}" maxlength="60" required></label>
          <label class="f grow"><span>Send emails from</span><input id="s-from" value="${esc(p.from)}" maxlength="120"></label>
          <label class="f grow"><span>Website</span><input id="s-site" value="${esc(p.site)}" placeholder="https://" maxlength="200"></label>
          <label class="f grow"><span>Logo (PNG or JPG web address, square)</span><input id="s-logo" value="${esc(p.logo)}" placeholder="Empty: coloured badge with initials" maxlength="300"></label>
          <label class="f"><span>Brand colour</span><input id="s-color" type="color" value="${esc(p.color || '#1477D2')}" style="width:80px;padding:4px"></label>
          <label class="f grow"><span>Company line in the footer</span><input id="s-company" value="${esc(p.company)}" maxlength="100"></label>
          <button class="btn" type="submit">Save</button>
        </form></div>`;
    },

    subscribers() {
      const p = P(), q = state.q.toLowerCase();
      const rows = p.subscribers.filter(s => !q || s.email.includes(q) || (s.name || '').toLowerCase().includes(q));
      return `<div class="a-head"><div><h2>Subscribers</h2><p>${p.subscribers.filter(s => s.status === 'active').length} active of ${p.subscribers.length}.</p></div>
        <div class="btns"><button class="btn sm" id="export-subs">Export CSV</button></div></div>
      <div class="card"><h3>Add subscribers</h3>
        <form class="row-f" id="add-sub">
          <label class="f grow"><span>Email</span><input type="email" id="sub-email" placeholder="name@company.com" required></label>
          <label class="f grow"><span>Name (optional)</span><input id="sub-name" maxlength="100"></label>
          <button class="btn primary" type="submit">Add</button>
        </form>
        <details style="margin-top:16px"><summary class="link" style="padding:0;font-size:14px">Import many at once</summary>
          <form class="stack" id="import-subs" style="margin-top:12px">
            <label class="f"><span>Paste emails, one per line. Add a name after a comma if you like: <span class="code">jane@acme.com, Jane</span></span><textarea id="import-text" rows="5"></textarea></label>
            <div class="row-f"><label class="btn sm" style="cursor:pointer">Choose a CSV file<input type="file" id="import-file" accept=".csv,.txt" hidden></label><button class="btn sm primary" type="submit">Import</button></div>
          </form></details>
      </div>
      <div class="card">
        <div class="row-f" style="margin-bottom:12px"><label class="f grow"><span>Search</span><input id="sub-q" value="${esc(state.q)}" placeholder="Email or name"></label></div>
        ${rows.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Email</th><th>Name</th><th>Status</th><th>Source</th><th>Added</th><th></th></tr></thead><tbody>
          ${rows.map(s => `<tr data-id="${s.id}"><td>${esc(s.email)}</td><td>${esc(s.name)}</td><td><span class="pill${s.status === 'active' ? ' on' : ''}">${s.status === 'active' ? 'Active' : 'Unsubscribed'}</span></td><td>${esc(s.source || '')}</td><td>${day(s.created_at)}</td>
          <td class="act"><button class="link" data-act="toggle-sub">${s.status === 'active' ? 'Unsubscribe' : 'Resubscribe'}</button><button class="link red" data-act="del-sub">Delete</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="empty">${p.subscribers.length ? 'No matches.' : "No subscribers yet. Sign-ups from the website's Get updates form land here."}</p>`}
      </div>`;
    },

    templates() {
      const p = P(); let t = p.templates.find(x => x.id === state.template) || p.templates[0];
      return `<div class="a-head"><div><h2>Email templates</h2><p>Type your message like in any editor; the preview shows the finished email with your logo and footer.</p></div>
        <div class="btns"><button class="btn sm primary" id="new-tpl">New template</button></div></div>
      <div class="split">
        <div class="card tlist">${p.templates.map(x => `<button data-tpl="${x.id}" class="${t && x.id === t.id ? 'on' : ''}">${esc(x.name)}<small>${esc(x.subject)}</small></button>`).join('') || '<p class="empty">No templates.</p>'}</div>
        ${t ? `<div class="editor">
          <form class="card stack" id="tpl-form" data-id="${t.id}">
            <label class="f"><span>Template name</span><input id="t-name" value="${esc(t.name)}" maxlength="80"></label>
            <label class="f"><span>Subject</span><input id="t-subject" value="${esc(t.subject)}" maxlength="200"></label>
            ${editorHtml('t-body', t.body)}
            <div class="row-f"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" id="dup-tpl">Duplicate</button><button class="btn danger" type="button" id="del-tpl">Delete</button><button class="btn" type="button" id="use-tpl">Use in Send email</button></div>
            <p class="hint-s">Updated ${day(t.updated_at)}</p>
          </form>
          <div class="card"><h3>Preview</h3><p class="hint-s" id="pv-subject" style="margin-bottom:10px"></p><iframe class="preview" id="preview" title="Email preview" sandbox=""></iframe></div>
        </div>` : ''}
      </div>`;
    },

    promos() {
      const p = P(), f = state.promoFilter.toUpperCase(), list = p.promos.filter(x => !f || x.code.includes(f) || (x.note || '').toUpperCase().includes(f));
      const off = x => x.kind === 'percent' ? `${x.value}% off` : `$${Number(x.value).toFixed(2)} off`;
      const dur = x => x.duration === 'once' ? 'First payment' : x.duration === 'forever' ? 'Every payment' : `${x.months} month${x.months > 1 ? 's' : ''}`;
      return `<div class="a-head"><div><h2>Promo codes</h2><p>Generate one code or hundreds. Codes are random and easy to read out (no 0/O or 1/I).</p></div>
        <div class="btns"><button class="btn sm" id="export-promos">Export CSV</button></div></div>
      <form class="card stack" id="gen">
        <h3>Generate codes</h3>
        <div class="row-f">
          <label class="f grow"><span>Prefix (optional)</span><input id="g-prefix" maxlength="16" placeholder="${state.project === 'pdf' ? 'SEAMLESS' : 'ELD'}" style="text-transform:uppercase"></label>
          <label class="f"><span>How many</span><input id="g-count" type="number" min="1" max="500" value="1" style="width:110px"></label>
          <label class="f"><span>Random part</span><select id="g-len"><option value="5">5 characters</option><option value="6" selected>6 characters</option><option value="8">8 characters</option></select></label>
          <label class="f"><span>Or exact code</span><input id="g-exact" maxlength="40" placeholder="SPRING25" style="text-transform:uppercase"></label>
        </div>
        <div class="row-f">
          <label class="f"><span>Discount</span><select id="g-kind"><option value="percent">Percent</option><option value="amount">Dollar amount</option></select></label>
          <label class="f"><span>Value</span><input id="g-value" type="number" min="1" step="0.01" value="20" style="width:110px"></label>
          <label class="f"><span>Applies to</span><select id="g-duration"><option value="once">First payment</option><option value="repeating">Several months</option><option value="forever">Every payment</option></select></label>
          <label class="f" id="g-months-f" hidden><span>Months</span><input id="g-months" type="number" min="1" max="36" value="3" style="width:90px"></label>
          <label class="f"><span>Max uses per code</span><input id="g-max" type="number" min="1" placeholder="No limit" style="width:130px"></label>
          <label class="f"><span>Expires</span><input id="g-exp" type="date"></label>
        </div>
        <label class="f"><span>Note (who it's for)</span><input id="g-note" maxlength="200" placeholder="e.g. Facebook group, January"></label>
        <div class="row-f"><button class="btn primary" type="submit">Generate</button></div>
        <div id="gen-out"></div>
      </form>
      <div class="card">
        <div class="row-f" style="margin-bottom:12px"><label class="f grow"><span>Search</span><input id="promo-q" value="${esc(state.promoFilter)}" placeholder="Code or note"></label></div>
        ${list.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Code</th><th>Discount</th><th>Applies to</th><th>Max uses</th><th>Expires</th><th>Note</th><th>Status</th><th></th></tr></thead><tbody>
          ${list.map(x => `<tr data-id="${x.id}"><td class="code">${esc(x.code)}</td><td>${off(x)}</td><td>${dur(x)}</td><td>${x.max_uses || 'No limit'}</td><td>${x.expires_at ? day(x.expires_at) : 'Never'}</td><td>${esc(x.note)}</td>
          <td><span class="pill${x.status === 'active' ? ' on' : ''}">${x.status === 'active' ? 'Active' : 'Disabled'}</span></td>
          <td class="act"><button class="link" data-act="copy-promo">Copy</button><button class="link" data-act="toggle-promo">${x.status === 'active' ? 'Disable' : 'Enable'}</button><button class="link red" data-act="del-promo">Delete</button></td></tr>`).join('')}
        </tbody></table></div>` : `<p class="empty">${p.promos.length ? 'No matches.' : 'No codes yet.'}</p>`}
      </div>`;
    },

    send() {
      const p = P(), active = p.subscribers.filter(s => s.status === 'active').length, draft = state.draft?.[state.project] || {};
      return `<div class="a-head"><div><h2>Send email</h2><p>To ${active} active subscriber${active === 1 ? '' : 's'} of ${esc(p.name)}.</p></div></div>
      <div class="editor">
        <form class="card stack" id="send-form">
          <label class="f"><span>Start from a template</span><select id="m-tpl"><option value="">Blank</option>${p.templates.map(t => `<option value="${t.id}"${String(draft.template) === String(t.id) ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
          <label class="f"><span>Subject</span><input id="m-subject" value="${esc(draft.subject || '')}" maxlength="200" required></label>
          <label class="f"><span>Promo code for {{promo_code}} (optional)</span><select id="m-promo"><option value="">None</option>${p.promos.filter(x => x.status === 'active').map(x => `<option${draft.promo === x.code ? ' selected' : ''}>${esc(x.code)}</option>`).join('')}</select></label>
          ${editorHtml('m-body', draft.body || '')}
          <div class="row-f"><label class="f grow"><span>Send a test to</span><input type="email" id="m-test" placeholder="you@company.com" value="${esc(draft.test || '')}"></label><button class="btn" type="button" id="send-test">Send test</button></div>
          <div class="row-f"><button class="btn primary" type="submit">Send to ${active} subscriber${active === 1 ? '' : 's'}</button></div>
        </form>
        <div class="card"><h3>Preview</h3><p class="hint-s" id="pv-subject" style="margin-bottom:10px"></p><iframe class="preview" id="preview" title="Email preview" sandbox=""></iframe></div>
      </div>
      <div class="card"><h3>Sent</h3>${p.campaigns.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Subject</th><th>Template</th><th>Recipients</th><th>Promo code</th></tr></thead><tbody>
        ${p.campaigns.map(c => `<tr><td>${day(c.created_at)}</td><td>${esc(c.subject)}</td><td>${esc(c.template)}</td><td>${c.sent}</td><td class="code">${esc(c.promo || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Nothing sent yet.</p>'}</div>`;
    },
  };

  // ---------- Render and wire up ----------
  function render() {
    shell();
    main.innerHTML = VIEWS[state.tab]();
    WIRE[state.tab]?.();
  }
  function livePreview(getSubject, getBody, getPromo = () => '') {
    const frame = $('#preview'), subj = $('#pv-subject');
    const draw = () => { const v = sampleVars(getPromo()); subj.textContent = 'Subject: ' + fill(getSubject(), v); frame.srcdoc = emailHtml(getBody(), v); };
    draw(); return draw;
  }
  // ---------- The message editor ----------
  // What you see is what you get; underneath, the message is kept as Markdown in the hidden textarea.
  const blockLabel = md => {
    const m = md.match(/^\[\[\s*(\w+)\s*(.*?)\]\]$/) || [], kind = (m[1] || '').toLowerCase(), [a = '', b = ''] = (m[2] || '').split('|').map(x => x.trim());
    if (kind === 'button') return `<span class="b-btn">${esc(a || 'Open')}</span><span class="b-meta">${esc(b || '{{site_url}}')}</span>`;
    if (kind === 'promo') return `<span class="b-promo"><small>${esc(a || 'Your code')}</small>PROMO-CODE<small>${esc(b || 'Enter it at checkout')}</small></span>`;
    if (kind === 'divider') return '<span class="b-hr"></span>';
    if (kind === 'signature') return `<span class="b-sig">${esc(a || 'Thanks,')}<br><b>The ${esc(P().name)} team</b></span>`;
    if (kind === 'image') return `<span class="b-img">${/^https?:/.test(a) ? `<img src="${esc(a)}" alt="">` : ''}<span class="b-meta">Picture: ${esc(b || a || 'no address yet')}</span></span>`;
    return esc(md);
  };
  const blockEl = md => `<div class="blk" contenteditable="false" data-md="${esc(md)}">${blockLabel(md)}<span class="blk-acts"><button type="button" data-blk="edit" title="Edit">Edit</button><button type="button" data-blk="del" title="Remove" aria-label="Remove">×</button></span></div>`;
  const editInline = t => esc(t)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, x, u) => `<a href="${u}">${x}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  function mdToEdit(src) {
    if (/^\s*</.test(src)) return `<p>${esc(src)}</p>`;
    const out = []; let list = null, para = [];
    const fp = () => { if (para.length) out.push(`<p>${para.map(editInline).join('<br>')}</p>`); para = []; };
    const fl = () => { if (list) out.push(`<${list.t}>${list.items.map(i => `<li>${editInline(i)}</li>`).join('')}</${list.t}>`); list = null; };
    for (const raw of String(src).replace(/\r/g, '').split('\n')) {
      const t = raw.trim(); let m;
      if (!t) { fp(); fl(); continue; }
      if (/^\[\[.*\]\]$/.test(t)) { fp(); fl(); out.push(blockEl(t)); continue; }
      if ((m = t.match(/^(#{1,3})\s+(.*)$/))) { fp(); fl(); out.push(`<h${m[1].length}>${editInline(m[2])}</h${m[1].length}>`); continue; }
      if ((m = t.match(/^>\s?(.*)$/))) { fp(); fl(); out.push(`<blockquote>${editInline(m[1])}</blockquote>`); continue; }
      if ((m = t.match(/^(?:[-*]|(\d+)[.)])\s+(.*)$/))) { fp(); const tag = m[1] ? 'ol' : 'ul'; if (list && list.t !== tag) fl(); (list ||= { t: tag, items: [] }).items.push(m[2]); continue; }
      fl(); para.push(t);
    }
    fp(); fl();
    return out.join('') || '<p><br></p>';
  }
  function editToMd(root) {
    const inl = n => {
      if (n.nodeType === 3) return n.nodeValue.replace(/\u00a0/g, ' ');
      if (n.nodeType !== 1) return '';
      const inner = [...n.childNodes].map(inl).join(''), tag = n.tagName;
      if (tag === 'BR') return '\n';
      if (!inner.trim()) return inner;
      if (tag === 'B' || tag === 'STRONG' || (tag === 'SPAN' && /bold|[6-9]00/.test(n.style.fontWeight))) return `**${inner}**`;
      if (tag === 'I' || tag === 'EM') return `*${inner}*`;
      if (tag === 'A') return `[${inner}](${n.getAttribute('href') || ''})`;
      if (tag === 'DIV' || tag === 'P') return '\n' + inner + '\n';
      return inner;
    };
    const line = n => inl(n).replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '').split('\n').map(x => x.trim()).join('\n');
    const out = [];
    for (const n of root.childNodes) {
      if (n.nodeType === 3) { if (n.nodeValue.trim()) out.push(n.nodeValue.trim()); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (n.classList.contains('blk')) out.push(n.dataset.md);
      else if (/^H[1-6]$/.test(tag)) { const t = line(n).replace(/\*\*/g, ''); if (t) out.push('#'.repeat(Math.min(3, +tag[1])) + ' ' + t.replace(/\n/g, ' ')); }
      else if (tag === 'UL' || tag === 'OL') { const items = [...n.children].map((li, i) => (tag === 'OL' ? `${i + 1}. ` : '- ') + line(li).replace(/\n/g, ' ')).filter(x => !/^(- |\d+\. )$/.test(x)); if (items.length) out.push(items.join('\n')); }
      else if (tag === 'BLOCKQUOTE') { const t = line(n); if (t) out.push('> ' + t.replace(/\n/g, ' ')); }
      else if (tag === 'HR') out.push('[[divider]]');
      else { const t = line(n); if (t) out.push(t); }
    }
    return out.join('\n\n');
  }
  // A small form for the parts that need details: button text and link, picture address, link address.
  function askFields(title, fields) {
    const d = $('#fields'); $('#f-title').textContent = title;
    $('#f-body').innerHTML = fields.map(([k, label, v, ph]) => `<label class="f"><span>${label}</span><input name="${k}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></label>`).join('');
    return new Promise(res => {
      d.onclose = () => res(d.returnValue === 'yes' ? Object.fromEntries(fields.map(([k]) => [k, d.querySelector(`[name=${k}]`).value.trim()])) : null);
      d.returnValue = ''; d.showModal(); d.querySelector('input')?.focus();
    });
  }
  const BLOCK_FORMS = {
    button: (a, b) => askFields('Button', [['a', 'Button text', a || 'Open the app'], ['b', 'Link', b || '{{site_url}}', 'https://… (or {{site_url}} for your website)']]),
    promo: (a, b) => askFields('Promo code box', [['a', 'Small heading', a || 'Your code'], ['b', 'Note under the code', b || 'Enter it at checkout']]),
    image: (a, b) => askFields('Picture', [['a', 'Picture address', a, 'https://…/picture.png'], ['b', 'Describe the picture', b, 'For people who can\'t see images']]),
  };
  function richEditor(scope, src) {
    const wrap = src.closest('.rte-wrap'), ed = wrap.querySelector('.rte'), hint = wrap.querySelector('.rte-hint'), modeBtn = wrap.querySelector('[data-mode]');
    let range = null;
    const sync = () => { src.value = editToMd(ed); src.dispatchEvent(new Event('input', { bubbles: true })); };
    const load = () => { ed.innerHTML = mdToEdit(src.value); };
    src.reload = load; load();
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    ed.addEventListener('input', sync);
    ed.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
    const keep = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
    document.addEventListener('selectionchange', keep);
    const restore = () => { ed.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
    const topOf = node => { while (node && node.parentNode !== ed) node = node.parentNode; return node; };
    const blockAt = () => { const s = getSelection(); return s.rangeCount && ed.contains(s.anchorNode) ? topOf(s.anchorNode) : null; };
    const wrapped = tag => { let n = getSelection().anchorNode; while (n && n !== ed) { if (n.nodeName === tag) return true; n = n.parentNode; } return false; };
    const insertBlock = md => {
      const at = range && ed.contains(range.startContainer) ? topOf(range.startContainer) : null, tmp = document.createElement('div');
      tmp.innerHTML = blockEl(md); const el = tmp.firstChild;
      if (at && at.textContent.trim() === '' && !at.classList?.contains('blk')) at.replaceWith(el); else if (at) at.after(el); else ed.append(el);
      if (!el.nextSibling || el.nextSibling.classList?.contains('blk')) { const p = document.createElement('p'); p.innerHTML = '<br>'; el.after(p); }
      const r = document.createRange(); r.setStart(el.nextSibling, 0); r.collapse(true); range = r; restore(); sync();
    };
    wrap.querySelectorAll('.rte-bar button, .rte-blocks button').forEach(b => b.addEventListener('mousedown', e => e.preventDefault()));
    wrap.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', async () => {
      restore(); const c = b.dataset.cmd;
      if (c === 'bold' || c === 'italic') document.execCommand(c);
      else if (c === 'heading') document.execCommand('formatBlock', false, /^H\d$/.test(blockAt()?.nodeName || '') ? 'p' : 'h2');
      else if (c === 'list') document.execCommand('insertUnorderedList');
      else if (c === 'text-quote') document.execCommand('formatBlock', false, wrapped('BLOCKQUOTE') ? 'p' : 'blockquote');
      else if (c === 'link') {
        const saved = range, text = saved ? saved.toString() : '';
        const v = await askFields('Link', [['a', 'Text', text, 'What people click'], ['b', 'Address', 'https://', 'https://…']]);
        await new Promise(r => setTimeout(r)); range = saved; restore();
        if (v && v.b && v.b !== 'https://') document.execCommand('insertHTML', false, `<a href="${esc(v.b)}">${esc(v.a || v.b)}</a>`);
      }
      sync(); refreshBar();
    }));
    wrap.querySelectorAll('[data-var]').forEach(b => b.addEventListener('click', () => { restore(); document.execCommand('insertText', false, `{{${b.dataset.var}}}`); sync(); }));
    wrap.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', async () => {
      const k = b.dataset.add, saved = range;
      if (k === 'divider') return insertBlock('[[divider]]');
      if (k === 'signature') return insertBlock('[[signature]]');
      const v = await BLOCK_FORMS[k](); await new Promise(r => setTimeout(r)); range = saved;
      if (v) insertBlock(`[[${k} ${v.a}${v.b ? ' | ' + v.b : ''}]]`.replace(/\s+\]\]$/, ']]'));
    }));
    ed.addEventListener('click', async e => {
      const act = e.target.closest('[data-blk]'); if (!act) return;
      const blk = act.closest('.blk');
      if (act.dataset.blk === 'del') { blk.remove(); sync(); return; }
      const m = blk.dataset.md.match(/^\[\[\s*(\w+)\s*(.*?)\]\]$/), k = m[1].toLowerCase(), [a = '', bb = ''] = m[2].split('|').map(x => x.trim());
      if (!BLOCK_FORMS[k]) { toast('Nothing to change here: remove it or add a new one.'); return; }
      const v = await BLOCK_FORMS[k](a, bb); if (!v) return;
      const tmp = document.createElement('div'); tmp.innerHTML = blockEl(`[[${k} ${v.a}${v.b ? ' | ' + v.b : ''}]]`); blk.replaceWith(tmp.firstChild); sync();
    });
    // Which format buttons are active where the cursor is
    const refreshBar = () => {
      if (!ed.contains(getSelection().anchorNode)) return;
      const on = { bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), heading: /^H\d$/.test(blockAt()?.nodeName || ''), list: wrapped('UL'), 'text-quote': wrapped('BLOCKQUOTE'), link: wrapped('A') };
      wrap.querySelectorAll('[data-cmd]').forEach(b => b.classList.toggle('on', !!on[b.dataset.cmd]));
    };
    document.addEventListener('selectionchange', refreshBar);
    // Power users can switch to the Markdown underneath
    modeBtn.addEventListener('click', () => {
      const text = src.hidden; src.hidden = !text; hint.hidden = !text; ed.hidden = text;
      wrap.querySelector('.rte-bar').hidden = text; wrap.querySelector('.rte-blocks').hidden = text;
      modeBtn.textContent = text ? 'Back to the editor' : 'Edit as text';
      if (!text) load(); else src.focus();
    });
  }
  function insertAtCursor(el, text) {
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    el.value = el.value.slice(0, s) + text + el.value.slice(e); el.focus(); el.selectionStart = el.selectionEnd = s + text.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const WIRE = {
    overview() {
      $('#settings').addEventListener('submit', e => {
        e.preventDefault(); const n = $('#s-name').value.trim(); if (!n) return;
        Object.assign(P(), { name: n, from: $('#s-from').value.trim(), site: $('#s-site').value.trim(), logo: $('#s-logo').value.trim(), color: $('#s-color').value, company: $('#s-company').value.trim() });
        save(); render(); toast('Saved. Emails use the new branding.');
      });
    },
    subscribers() {
      const p = P();
      const add = (list, source) => {
        let added = 0, skipped = 0;
        for (const { email, name } of list) {
          const e = email.trim().toLowerCase();
          if (!okEmail(e) || p.subscribers.some(s => s.email === e)) { skipped++; continue; }
          p.subscribers.unshift({ id: nid(), email: e, name: (name || '').trim(), status: 'active', source, created_at: new Date().toISOString() }); added++;
        }
        save(); render(); toast(`Added ${added}${skipped ? `, skipped ${skipped} (invalid or already there)` : ''}.`);
      };
      $('#add-sub').addEventListener('submit', e => { e.preventDefault(); if (!okEmail($('#sub-email').value.trim())) return toast('Enter a valid email address.'); add([{ email: $('#sub-email').value, name: $('#sub-name').value }], 'admin'); });
      const parse = text => text.split(/\r?\n/).map(l => l.split(/[,;\t]/)).filter(c => c[0] && c[0].includes('@')).map(c => ({ email: c[0].replace(/"/g, ''), name: (c[1] || '').replace(/"/g, '') }));
      $('#import-subs').addEventListener('submit', e => { e.preventDefault(); const l = parse($('#import-text').value); l.length ? add(l, 'import') : toast('No email addresses found.'); });
      $('#import-file').addEventListener('change', async e => { const f = e.target.files[0]; if (f) { const l = parse(await f.text()); l.length ? add(l, 'import') : toast('No email addresses found in that file.'); } });
      const q = $('#sub-q'); q.addEventListener('input', () => { const pos = q.selectionStart; setState({ q: q.value }); const n = $('#sub-q'); n.focus(); n.selectionStart = n.selectionEnd = pos; });
      $('#export-subs').addEventListener('click', () => download(`${state.project}-subscribers.csv`, csv([['email', 'name', 'status', 'source', 'added'], ...p.subscribers.map(s => [s.email, s.name, s.status, s.source, s.created_at])])));
    },
    templates() {
      const p = P();
      $('#new-tpl').addEventListener('click', () => { const t = { id: nid(), name: 'New template', subject: '', body: 'Hi {{name}},\n\n[[signature]]', updated_at: new Date().toISOString() }; p.templates.push(t); save(); setState({ template: t.id }); });
      main.querySelectorAll('[data-tpl]').forEach(b => b.addEventListener('click', () => setState({ template: Number(b.dataset.tpl) })));
      const form = $('#tpl-form'); if (!form) return;
      const t = p.templates.find(x => x.id === Number(form.dataset.id));
      const draw = livePreview(() => $('#t-subject').value, () => $('#t-body').value);
      form.addEventListener('input', draw);

      richEditor(form, $('#t-body'));
      form.addEventListener('submit', e => { e.preventDefault(); Object.assign(t, { name: $('#t-name').value.trim() || 'Untitled', subject: $('#t-subject').value, body: $('#t-body').value, updated_at: new Date().toISOString() }); save(); render(); toast('Template saved.'); });
      $('#dup-tpl').addEventListener('click', () => { const c = { ...t, id: nid(), name: t.name + ' (copy)', updated_at: new Date().toISOString() }; p.templates.push(c); save(); setState({ template: c.id }); toast('Duplicated.'); });
      $('#del-tpl').addEventListener('click', async () => { if (await confirmBox('Delete template?', `"${t.name}" will be deleted.`, 'Delete')) { p.templates = p.templates.filter(x => x.id !== t.id); save(); setState({ template: null }); toast('Deleted.'); } });
      $('#use-tpl').addEventListener('click', () => { state.draft = { ...(state.draft || {}), [state.project]: { template: t.id, subject: $('#t-subject').value, body: $('#t-body').value } }; setState({ tab: 'send' }); });
    },
    promos() {
      const p = P();
      const dur = $('#g-duration'); dur.addEventListener('change', () => { $('#g-months-f').hidden = dur.value !== 'repeating'; });
      const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const rand = n => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map(x => ALPH[x % ALPH.length]).join(''); };
      $('#gen').addEventListener('submit', e => {
        e.preventDefault();
        const kind = $('#g-kind').value, value = Number($('#g-value').value);
        if (!(value > 0) || (kind === 'percent' && value > 100)) return toast('Enter a discount between 1 and 100%, or an amount above 0.');
        const exact = $('#g-exact').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
        const prefix = $('#g-prefix').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), n = Math.min(500, Math.max(1, Number($('#g-count').value) || 1)), len = Number($('#g-len').value);
        const taken = new Set(p.promos.map(x => x.code)), codes = [];
        if (exact) { if (exact.length < 3) return toast('A code needs at least 3 characters.'); if (taken.has(exact)) return toast(`${exact} already exists.`); codes.push(exact); }
        else while (codes.length < n) { const c = (prefix ? prefix + '-' : '') + rand(len); if (!taken.has(c) && !codes.includes(c)) codes.push(c); }
        const base = { kind, value, duration: dur.value, months: dur.value === 'repeating' ? Math.max(1, Number($('#g-months').value) || 1) : null,
          max_uses: Number($('#g-max').value) || null, expires_at: $('#g-exp').value || null, note: $('#g-note').value.trim(), status: 'active', created_at: new Date().toISOString() };
        p.promos.unshift(...codes.map(code => ({ id: nid(), code, ...base })));
        save(); render();
        $('#gen-out').innerHTML = `<p class="hint-s" style="margin-bottom:8px">Created ${codes.length} code${codes.length > 1 ? 's' : ''}:</p><div class="codes-out">${esc(codes.join('\n'))}</div><div class="row-f" style="margin-top:10px"><button class="btn sm" type="button" id="copy-new">Copy all</button></div>`;
        $('#copy-new').addEventListener('click', () => copy(codes.join('\n')));
        toast(`Created ${codes.length} code${codes.length > 1 ? 's' : ''}.`);
      });
      const q = $('#promo-q'); q.addEventListener('input', () => { const pos = q.selectionStart; setState({ promoFilter: q.value }); const n = $('#promo-q'); n.focus(); n.selectionStart = n.selectionEnd = pos; });
      $('#export-promos').addEventListener('click', () => download(`${state.project}-promo-codes.csv`, csv([['code', 'type', 'value', 'applies_to', 'months', 'max_uses', 'expires', 'note', 'status', 'created'], ...p.promos.map(x => [x.code, x.kind, x.value, x.duration, x.months, x.max_uses, x.expires_at, x.note, x.status, x.created_at])])));
    },
    send() {
      const p = P();
      const keepDraft = () => { state.draft = { ...(state.draft || {}), [state.project]: { template: $('#m-tpl').value, subject: $('#m-subject').value, body: $('#m-body').value, promo: $('#m-promo').value, test: $('#m-test').value } }; try { sessionStorage.setItem('admin-ui', JSON.stringify(state)); } catch (e) {} };
      const draw = livePreview(() => $('#m-subject').value, () => $('#m-body').value, () => $('#m-promo').value);
      $('#send-form').addEventListener('input', () => { draw(); keepDraft(); });
      richEditor($('#send-form'), $('#m-body'));
      $('#m-tpl').addEventListener('change', () => { const t = p.templates.find(x => String(x.id) === $('#m-tpl').value); if (t) { $('#m-subject').value = t.subject; $('#m-body').value = t.body; $('#m-body').reload(); } draw(); keepDraft(); });
      const check = () => { if (!$('#m-subject').value.trim() || !$('#m-body').value.trim()) { toast('Add a subject and a message.'); return false; } if (/\{\{\s*promo_code\s*\}\}|\[\[\s*promo/.test($('#m-subject').value + $('#m-body').value) && !$('#m-promo').value) { toast('This message uses {{promo_code}}: pick a code.'); return false; } return true; };
      $('#send-test').addEventListener('click', () => { if (!check()) return; if (!okEmail($('#m-test').value.trim())) return toast('Enter a valid test address.'); toast(`Preview: a test would go to ${$('#m-test').value.trim()}. Sending isn't connected yet.`); });
      $('#send-form').addEventListener('submit', async e => {
        e.preventDefault(); if (!check()) return;
        const n = p.subscribers.filter(s => s.status === 'active').length;
        if (!n) return toast('There are no active subscribers yet.');
        if (!(await confirmBox(`Send to ${n} subscriber${n === 1 ? '' : 's'}?`, `"${$('#m-subject').value}" goes to everyone subscribed to ${p.name}. Preview: it's recorded here but not actually emailed yet.`, 'Send'))) return;
        const t = p.templates.find(x => String(x.id) === $('#m-tpl').value);
        p.campaigns.unshift({ id: nid(), subject: $('#m-subject').value, template: t ? t.name : 'Blank', sent: n, promo: $('#m-promo').value, created_at: new Date().toISOString() });
        save(); render(); toast(`Recorded: ${n} recipient${n === 1 ? '' : 's'}. Not emailed (preview).`);
      });
    },
  };

  // Row buttons in the tables (one listener for the whole page).
  main.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const p = P(), id = Number(b.closest('tr').dataset.id);
    const sub = p.subscribers.find(x => x.id === id), x = p.promos.find(y => y.id === id);
    switch (b.dataset.act) {
      case 'toggle-sub': sub.status = sub.status === 'active' ? 'unsubscribed' : 'active'; save(); render(); break;
      case 'del-sub': if (await confirmBox('Delete subscriber?', `${sub.email} will be removed from the list.`, 'Delete')) { p.subscribers = p.subscribers.filter(y => y.id !== id); save(); render(); toast('Deleted.'); } break;
      case 'copy-promo': copy(x.code); break;
      case 'toggle-promo': x.status = x.status === 'active' ? 'disabled' : 'active'; save(); render(); break;
      case 'del-promo': if (await confirmBox('Delete code?', `${x.code} will stop working and be removed.`, 'Delete')) { p.promos = p.promos.filter(y => y.id !== id); save(); render(); toast('Deleted.'); } break;
    }
  });

  // Theme button: same spreading circle as the website.
  $('#theme').addEventListener('click', () => {
    const root = document.documentElement, next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => { root.dataset.theme = next; try { localStorage.setItem('theme', next); } catch (e) {} };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    const r = $('#theme').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] }, { duration: 643, easing: 'cubic-bezier(.4,0,.17,1)', pseudoElement: '::view-transition-new(root)' }));
  });

  render();
})();
