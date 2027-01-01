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
  const SEED_TEMPLATES = name => [
    { name: 'Welcome', subject: `Welcome to ${name}`, body: `<p>Hi {{name}},</p>\n<p>Thanks for signing up for ${name} updates. We'll send a short email when something new ships.</p>\n<p>— The ${name} team</p>` },
    { name: 'New release', subject: `What's new in ${name}`, body: `<p>Hi {{name}},</p>\n<p>A new version of ${name} is out. Here's what changed:</p>\n<ul>\n  <li>First improvement</li>\n  <li>Second improvement</li>\n</ul>\n<p>The app updates itself the next time you open it.</p>` },
    { name: 'Promo offer', subject: `A discount on ${name}, just for you`, body: `<p>Hi {{name}},</p>\n<p>Use the code below at checkout to get your discount:</p>\n<p style="font-size:22px;font-weight:bold;letter-spacing:.08em;color:#1477d2">{{promo_code}}</p>\n<p>It works for a limited time.</p>` },
    { name: 'We miss you', subject: `Come back to ${name}`, body: `<p>Hi {{name}},</p>\n<p>We've made a lot of improvements since you left. Come back with this code: <b>{{promo_code}}</b></p>` },
  ];
  const DEFAULT_PROJECTS = { pdf: { name: 'Seamless PDF App', from: 'Seamless PDF App <updates@example.com>' },
                             eld: { name: 'ELD service', from: 'ELD service <updates@example.com>' } };
  let db = load();
  function load() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) {}
    d.projects ||= {};
    for (const [id, def] of Object.entries(DEFAULT_PROJECTS)) {
      const p = d.projects[id] ||= {};
      p.name ||= def.name; p.from ||= def.from;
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
  const emailHtml = (body, v) => `<!doctype html><html><body style="margin:0;background:#f4f8fc;font-family:Arial,Helvetica,sans-serif;color:#0e1b2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border:1px solid #c9d8e8;border-radius:8px">
<tr><td style="padding:22px 32px;border-bottom:1px solid #c9d8e8;font-weight:bold;letter-spacing:.04em;color:#1477d2">${esc(P().name).toUpperCase()}</td></tr>
<tr><td style="padding:28px 32px;font-size:16px;line-height:1.55">${fill(body, v)}</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #c9d8e8;font-size:12px;color:#4a5b70">You're getting this because you subscribed to ${esc(P().name)} updates. <a href="#" style="color:#4a5b70">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>`;
  const sampleVars = (promo = '') => ({ name: 'Alex', email: 'alex@example.com', promo_code: promo || 'SAMPLE-CODE', unsubscribe_url: '#', site_url: '#' });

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
      return `<div class="a-head"><div><h2>Email templates</h2><p>Use <span class="code">{{name}}</span>, <span class="code">{{promo_code}}</span> and more. Every email gets the unsubscribe footer.</p></div>
        <div class="btns"><button class="btn sm primary" id="new-tpl">New template</button></div></div>
      <div class="split">
        <div class="card tlist">${p.templates.map(x => `<button data-tpl="${x.id}" class="${t && x.id === t.id ? 'on' : ''}">${esc(x.name)}<small>${esc(x.subject)}</small></button>`).join('') || '<p class="empty">No templates.</p>'}</div>
        ${t ? `<div class="editor">
          <form class="card stack" id="tpl-form" data-id="${t.id}">
            <label class="f"><span>Template name</span><input id="t-name" value="${esc(t.name)}" maxlength="80"></label>
            <label class="f"><span>Subject</span><input id="t-subject" value="${esc(t.subject)}" maxlength="200"></label>
            <div class="f"><span>Insert</span><div class="vars">${['name', 'email', 'promo_code', 'site_url'].map(v => `<button type="button" data-var="${v}">{{${v}}}</button>`).join('')}</div></div>
            <label class="f"><span>Message (HTML)</span><textarea id="t-body" rows="16">${esc(t.body)}</textarea></label>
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
          <label class="f"><span>Message (HTML)</span><textarea id="m-body" rows="14">${esc(draft.body || '')}</textarea></label>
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
  function insertAtCursor(el, text) {
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    el.value = el.value.slice(0, s) + text + el.value.slice(e); el.focus(); el.selectionStart = el.selectionEnd = s + text.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const WIRE = {
    overview() {
      $('#settings').addEventListener('submit', e => {
        e.preventDefault(); const n = $('#s-name').value.trim(); if (!n) return;
        P().name = n; P().from = $('#s-from').value.trim(); save(); render(); toast('Saved.');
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
      $('#new-tpl').addEventListener('click', () => { const t = { id: nid(), name: 'New template', subject: '', body: '<p>Hi {{name}},</p>\n<p></p>', updated_at: new Date().toISOString() }; p.templates.push(t); save(); setState({ template: t.id }); });
      main.querySelectorAll('[data-tpl]').forEach(b => b.addEventListener('click', () => setState({ template: Number(b.dataset.tpl) })));
      const form = $('#tpl-form'); if (!form) return;
      const t = p.templates.find(x => x.id === Number(form.dataset.id));
      const draw = livePreview(() => $('#t-subject').value, () => $('#t-body').value);
      form.addEventListener('input', draw);
      let last = $('#t-body'); form.addEventListener('focusin', e => { if (e.target.matches('#t-subject,#t-body')) last = e.target; });
      form.querySelectorAll('[data-var]').forEach(b => b.addEventListener('click', () => insertAtCursor(last, `{{${b.dataset.var}}}`)));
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
      $('#m-tpl').addEventListener('change', () => { const t = p.templates.find(x => String(x.id) === $('#m-tpl').value); if (t) { $('#m-subject').value = t.subject; $('#m-body').value = t.body; } draw(); keepDraft(); });
      const check = () => { if (!$('#m-subject').value.trim() || !$('#m-body').value.trim()) { toast('Add a subject and a message.'); return false; } if (/\{\{\s*promo_code\s*\}\}/.test($('#m-subject').value + $('#m-body').value) && !$('#m-promo').value) { toast('This message uses {{promo_code}}: pick a code.'); return false; } return true; };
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
