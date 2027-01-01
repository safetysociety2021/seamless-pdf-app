// Accounts: the customer billing portal, and the store the buy page uses to open an account after a purchase.
// Static preview: accounts live in this browser (localStorage) and emails are shown on screen instead of sent.
// With a backend (window.SITE.api set), the same screens will call the server instead.
(() => {
  const CFG = window.SITE || {}, PRICES = window.PRICES || {};
  const KEY = 'seamless-accounts-v1', OUTBOX = 'seamless-outbox-v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = n => '$' + Number(n).toFixed(2);
  const day = iso => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const rand = (n, set) => { const a = crypto.getRandomValues(new Uint32Array(n)); return [...a].map(x => set[x % set.length]).join(''); };
  const otp = () => rand(6, '0123456789');
  const licenceKey = () => 'SPDF-' + [0, 0, 0, 0].map(() => rand(5, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789')).join('-');

  async function hash(text, salt) {
    const data = new TextEncoder().encode(salt + ':' + text);
    if (crypto.subtle) {
      const key = await crypto.subtle.importKey('raw', data, 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
      return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0; for (const b of data) h = (h * 31 + b) >>> 0; return 'weak-' + h; // only where the browser has no Web Crypto
  }

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { accounts: {} }; } catch (e) { return { accounts: {} }; } };
  const store = fn => { const db = load(); const out = fn(db); localStorage.setItem(KEY, JSON.stringify(db)); return out; };
  const norm = e => String(e || '').trim().toLowerCase();
  const addMonths = (d, m) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x.toISOString(); };
  const planPrice = (plan, billing, devices) => (billing === 'annual' ? PRICES.annual[plan] : PRICES[plan]) * (plan === 'business' ? devices : 1);
  const planName = a => a.plan ? `${a.plan === 'business' ? 'Business' : 'Individual'}, ${a.billing === 'annual' ? 'yearly' : 'monthly'}` : 'No plan';

  // ---------- Emails (same look as the admin's emails) ----------
  function emailHtml(title, bodyHtml) {
    const site = CFG.url || location.href.replace(/[^/]*$/, ''), logo = site.replace(/\/?$/, '/') + 'assets/img/icon-192.png', c = '#1477D2';
    return `<!doctype html><html><body style="margin:0;background:#eef3f9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f9"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td style="padding:0 6px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="${logo}" width="44" height="44" alt="" style="display:block;border-radius:10px"></td><td style="padding-left:14px;font-size:18px;font-weight:bold;color:#0e1b2b">Seamless PDF App</td></tr></table></td></tr>
<tr><td style="background:#fff;border-radius:14px;border-top:6px solid ${c};padding:34px 32px;font-size:16px;line-height:1.6;color:#22324a">
<h1 style="margin:0 0 14px;font-size:24px;color:#0e1b2b">${title}</h1>${bodyHtml}
<p style="margin:26px 0 0;color:#4a5b70">Thanks,<br><b style="color:#0e1b2b">The Seamless PDF App team</b></p></td></tr>
<tr><td align="center" style="padding:22px 10px;font-size:12.5px;color:#7a8aa0">Safety Society · You're getting this because of your Seamless PDF App account.</td></tr>
</table></td></tr></table></body></html>`;
  }
  const button = (text, href) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="border-radius:6px;background:#1477D2"><a href="${esc(href)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#fff;text-decoration:none;border-radius:6px">${esc(text)}</a></td></tr></table>`;
  const codeBox = code => `<div style="margin:18px 0;padding:18px;border:2px dashed #1477D2;border-radius:10px;background:#f4f8fc;text-align:center"><div style="font-size:12px;letter-spacing:.14em;color:#4a5b70;text-transform:uppercase">One-time password</div><div style="margin-top:6px;font-size:32px;font-weight:bold;letter-spacing:.3em;color:#1477D2;font-family:Consolas,Menlo,monospace">${code}</div></div>`;
  function send(to, subject, html) {
    const mail = { to, subject, html, at: new Date().toISOString() };
    try { const box = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); box.unshift(mail); localStorage.setItem(OUTBOX, JSON.stringify(box.slice(0, 30))); } catch (e) {}
    return mail;
  }
  const accountUrl = email => { const u = new URL((CFG.account || 'account'), location.href); u.searchParams.set('email', email); return u.href; };

  // ---------- Store API ----------
  const Accounts = {
    get: email => load().accounts[norm(email)] || null,
    session() { const db = load(); return db.session && new Date(db.session.expires) > new Date() ? db.accounts[db.session.email] || null : null; },
    signOut() { store(db => { delete db.session; }); },
    async issueCode(email, minutes = 10) {
      const code = otp(), salt = rand(12, 'abcdefghijklmnopqrstuvwxyz0123456789'), h = await hash(code, salt);
      store(db => { const a = db.accounts[norm(email)]; if (a) a.otp = { h, salt, expires: new Date(Date.now() + minutes * 60000).toISOString(), tries: 0 }; });
      return code;
    },
    // A purchase opens (or tops up) the account and emails a link with a one-time password.
    async purchase({ email, plan, billing, devices }) {
      email = norm(email); const now = new Date().toISOString(), amount = planPrice(plan, billing, devices);
      store(db => {
        const a = db.accounts[email] ||= { email, created: now, receipts: [], devicesUsed: [] };
        Object.assign(a, { plan, billing, devices: plan === 'business' ? devices : 2, status: 'active', cancelAt: null, renews: addMonths(now, billing === 'annual' ? 12 : 1) });
        a.licence ||= licenceKey();
        a.cards ||= [];
        if (!a.cards.length) a.cards.push({ id: 'c' + rand(8, '0123456789'), brand: 'Visa', last4: '4242', exp: '12/29', isDefault: true }); // preview: stands in for the card paid with at checkout
        const card = a.cards.find(c => c.isDefault) || a.cards[0];
        a.receipts.unshift({ paidWith: `${card.brand} •••• ${card.last4}`, id: 'R-' + rand(8, '0123456789'), date: now, desc: `Seamless PDF App ${planName(a)}${plan === 'business' ? `, ${devices} devices` : ''}`, amount, status: 'Paid' });
      });
      const code = await Accounts.issueCode(email, 60 * 24), a = Accounts.get(email);
      return send(email, 'Your Seamless PDF App account is ready', emailHtml('Thanks for your purchase!',
        `<p style="margin:0 0 14px">Your <b>${esc(planName(a))}</b> plan is active. Sign in to your account to see your licence key, change your plan and download receipts.</p>
         <p style="margin:0 0 6px">Use this one-time password to sign in. It works once, for 24 hours, and then you'll choose your own password.</p>${codeBox(code)}
         ${button('Open my account', accountUrl(email))}
         <p style="margin:0;font-size:14px;color:#4a5b70">Licence key: <b style="font-family:Consolas,Menlo,monospace;color:#0e1b2b">${esc(a.licence)}</b></p>`));
    },
    async signUp(email) {
      email = norm(email); const now = new Date().toISOString();
      store(db => { db.accounts[email] ||= { email, created: now, receipts: [], devicesUsed: [] }; });
      return Accounts.sendCode(email);
    },
    async sendCode(email) {
      email = norm(email); if (!Accounts.get(email)) return null;
      const code = await Accounts.issueCode(email, 10);
      return send(email, `${code} is your Seamless PDF App sign-in code`, emailHtml('Your sign-in code',
        `<p style="margin:0 0 6px">Enter this code to sign in. It works once, for 10 minutes.</p>${codeBox(code)}<p style="margin:0;font-size:14px;color:#4a5b70">Didn't ask for this? You can ignore this email; nobody can sign in without the code.</p>`));
    },
    async verifyCode(email, code) {
      const a = Accounts.get(email); if (!a || !a.otp) return 'expired';
      if (new Date(a.otp.expires) < new Date()) return 'expired';
      if (a.otp.tries >= 5) return 'locked';
      const ok = (await hash(String(code).replace(/\D/g, ''), a.otp.salt)) === a.otp.h;
      store(db => { const x = db.accounts[norm(email)]; if (ok) { delete x.otp; x.mustSetPassword = !x.pw; db.session = { email: x.email, expires: new Date(Date.now() + 7 * 864e5).toISOString() }; } else x.otp.tries++; });
      return ok ? 'ok' : 'wrong';
    },
    async signIn(email, password) {
      const a = Accounts.get(email); if (!a || !a.pw) return false;
      if ((await hash(password, a.pw.salt)) !== a.pw.h) return false;
      store(db => { db.session = { email: a.email, expires: new Date(Date.now() + 7 * 864e5).toISOString() }; });
      return true;
    },
    async setPassword(email, password) {
      const salt = rand(16, 'abcdefghijklmnopqrstuvwxyz0123456789'), h = await hash(password, salt);
      store(db => { const a = db.accounts[norm(email)]; a.pw = { h, salt }; a.mustSetPassword = false; a.pwChanged = new Date().toISOString(); });
    },
    async checkPassword(email, password) { const a = Accounts.get(email); return !!a?.pw && (await hash(password, a.pw.salt)) === a.pw.h; },
    update(email, fn) { store(db => fn(db.accounts[norm(email)])); },
    emailHtml, planPrice, planName,
  };
  window.Accounts = Accounts;

  // ---------- The portal page ----------
  const root = document.getElementById('acct'); if (!root) return;
  const I = window.ICONS || {}, q = new URLSearchParams(location.search), STATIC = !CFG.api;
  const $ = s => root.querySelector(s);
  let view = { step: 'signin', email: q.get('email') || '', tab: 'plan' };
  const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const note = (el, text, bad) => { el.textContent = text; el.classList.toggle('bad', !!bad); };

  // In the static preview nobody receives email, so the email is shown right here.
  const mailPreview = mail => !STATIC || !mail ? '' : `<div class="mailbox"><div class="mailbox-head">${I.mail || ''}<div><b>Preview: the email we'd send to ${esc(mail.to)}</b><span>Emails aren't connected yet, so it's shown here.</span></div></div>
    <iframe title="Email preview" sandbox="allow-top-navigation-by-user-activation allow-popups" srcdoc="${esc(mail.html)}"></iframe></div>`;

  function render() {
    const a = Accounts.session();
    document.querySelectorAll('.acct-link span').forEach(s => { s.textContent = a && !a.mustSetPassword ? 'Account' : 'Sign in'; });
    if (a && !a.mustSetPassword) return dashboard(a);
    if (a && a.mustSetPassword) return setPasswordView(a);
    if (view.step === 'code') return codeView();
    if (view.step === 'signup') return signupView();
    return signinView();
  }

  function shell(title, sub, inner) {
    root.innerHTML = `<section class="auth lt in"><div class="auth-card"><div class="mono">Account</div><h1 class="h1-guide">${title}</h1><p class="sub">${sub}</p>${inner}</div></section>`;
  }

  function signinView() {
    shell('Sign in to your account.', 'Manage your plan, devices and receipts.', `
      <form id="f-in" novalidate>
        <label class="input"><span>Email address</span><input type="email" id="in-email" autocomplete="email" value="${esc(view.email)}" placeholder="you@company.com" required></label>
        <label class="input"><span>Password</span><input type="password" id="in-pw" autocomplete="current-password" placeholder="Your password"></label>
        <p class="form-msg" id="in-msg" role="status"></p>
        <div class="auth-btns"><button class="btn primary" type="submit">Sign in</button><button class="btn" type="button" id="in-code">Email me a one-time password</button></div>
      </form>
      <p class="auth-alt">Bought with this email? Your first one-time password is in your purchase email. No account yet? <button class="linkish" id="go-up" type="button">Create an account</button></p>`);
    const msg = $('#in-msg');
    $('#f-in').addEventListener('submit', async e => {
      e.preventDefault(); const em = $('#in-email').value.trim(), pw = $('#in-pw').value; view.email = em;
      if (!okEmail(em)) return note(msg, 'Enter a valid email address.', true);
      if (!pw) return note(msg, 'Enter your password, or get a one-time password by email.', true);
      if (await Accounts.signIn(em, pw)) render(); else note(msg, 'That email and password don\'t match. Try again, or use a one-time password.', true);
    });
    $('#in-code').addEventListener('click', async () => {
      const em = $('#in-email').value.trim(); view.email = em;
      if (!okEmail(em)) return note(msg, 'Enter your email address first.', true);
      view.mail = await Accounts.sendCode(em); view.step = 'code'; render(); // same screen either way, so nobody can test which emails have accounts
    });
    $('#go-up').addEventListener('click', () => { view.email = $('#in-email').value.trim(); view.step = 'signup'; render(); });
    (view.email ? $('#in-pw') : $('#in-email')).focus();
  }

  function signupView() {
    shell('Create your account.', 'We\'ll email you a one-time password. Then you choose your own password.', `
      <form id="f-up" novalidate>
        <label class="input"><span>Email address</span><input type="email" id="up-email" autocomplete="email" value="${esc(view.email)}" placeholder="you@company.com" required></label>
        <p class="form-msg" id="up-msg" role="status"></p>
        <div class="auth-btns"><button class="btn primary" type="submit">Create account</button><button class="btn" type="button" id="go-in">I have an account</button></div>
      </form>`);
    $('#f-up').addEventListener('submit', async e => {
      e.preventDefault(); const em = $('#up-email').value.trim(); view.email = em;
      if (!okEmail(em)) return note($('#up-msg'), 'Enter a valid email address.', true);
      view.mail = await Accounts.signUp(em); view.step = 'code'; render();
    });
    $('#go-in').addEventListener('click', () => { view.step = 'signin'; render(); });
    $('#up-email').focus();
  }

  function codeView() {
    shell('Check your email.', `If there's an account for <b>${esc(view.email)}</b>, we've sent a one-time password to it. It works once, for 10 minutes.`, `
      <form id="f-code" novalidate>
        <label class="input"><span>One-time password</span><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="6 digits" class="code-in"></label>
        <p class="form-msg" id="code-msg" role="status"></p>
        <div class="auth-btns"><button class="btn primary" type="submit">Sign in</button><button class="btn" type="button" id="resend">Send a new one</button><button class="linkish" type="button" id="back">Use a different email</button></div>
      </form>${mailPreview(view.mail)}`);
    const msg = $('#code-msg');
    $('#f-code').addEventListener('submit', async e => {
      e.preventDefault(); const r = await Accounts.verifyCode(view.email, $('#code').value);
      if (r === 'ok') { view.mail = null; render(); }
      else note(msg, r === 'wrong' ? 'That code isn\'t right. Check the email and try again.' : r === 'locked' ? 'Too many tries. Send a new code.' : 'This code has expired or was already used. Send a new one.', true);
    });
    $('#resend').addEventListener('click', async () => { view.mail = await Accounts.sendCode(view.email); render(); });
    $('#back').addEventListener('click', () => { view.step = 'signin'; view.mail = null; render(); });
    $('#code').focus();
  }

  const pwRules = pw => pw.length < 8 ? 'Use at least 8 characters.' : /^(.)\1+$/.test(pw) ? 'Pick something less predictable.' : '';
  function setPasswordView(a) {
    shell('Choose your password.', `You signed in with a one-time password. Pick a password for <b>${esc(a.email)}</b> so you can sign in any time.`, `
      <form id="f-pw" novalidate>
        <label class="input"><span>New password</span><input type="password" id="pw1" autocomplete="new-password" placeholder="At least 8 characters"></label>
        <label class="input"><span>Type it again</span><input type="password" id="pw2" autocomplete="new-password"></label>
        <p class="form-msg" id="pw-msg" role="status"></p>
        <div class="auth-btns"><button class="btn primary" type="submit">Save password</button></div>
      </form>`);
    $('#f-pw').addEventListener('submit', async e => {
      e.preventDefault(); const p1 = $('#pw1').value, p2 = $('#pw2').value, bad = pwRules(p1);
      if (bad) return note($('#pw-msg'), bad, true);
      if (p1 !== p2) return note($('#pw-msg'), 'The two passwords don\'t match.', true);
      await Accounts.setPassword(a.email, p1); render();
    });
    $('#pw1').focus();
  }

  // ---------- Signed in ----------
  const TABS = [['plan', 'Plan', 'credit-card'], ['receipts', 'Receipts', 'receipt'], ['downloads', 'Downloads', 'download'], ['licence', 'Licence and devices', 'key-round'], ['security', 'Password', 'shield-check']];
  function dashboard(a) {
    root.innerHTML = `<section class="portal lt in">
      <aside class="p-side">
        <div class="p-who">${I.user || ''}<div><b>${esc(a.email)}</b><span>${esc(planName(a))}</span></div></div>
        <nav class="p-tabs" aria-label="Account">${TABS.map(([k, l, i]) => `<button type="button" data-tab="${k}" class="${view.tab === k ? 'on' : ''}">${I[i] || ''}${l}</button>`).join('')}
        <button type="button" id="out">${I['log-out'] || ''}Sign out</button></nav>
      </aside>
      <div class="p-main" id="p-main"></div>
    </section>`;
    root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { view.tab = b.dataset.tab; dashboard(Accounts.get(a.email)); }));
    $('#out').addEventListener('click', () => { Accounts.signOut(); view = { step: 'signin', email: a.email, tab: 'plan' }; render(); });
    ({ plan: planTab, downloads: downloadsTab, receipts: receiptsTab, licence: licenceTab, security: securityTab })[view.tab](a, $('#p-main'));
  }
  // Add a card. Live, this is Stripe's secure card form; here only the brand, last 4 digits and expiry are kept.
  const brandOf = n => /^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'American Express' : /^6(011|5)/.test(n) ? 'Discover' : 'Card';
  const luhn = n => { let sum = 0; [...n].reverse().forEach((d, i) => { let v = +d; if (i % 2) { v *= 2; if (v > 9) v -= 9; } sum += v; }); return n.length >= 13 && sum % 10 === 0; };
  function addCard(a) {
    let d = document.getElementById('card-d');
    if (!d) { d = document.createElement('dialog'); d.id = 'card-d'; d.className = 'ask-d'; document.body.append(d); }
    d.innerHTML = `<form id="card-f" novalidate><h3>Add a card</h3>
      ${STATIC ? '<p class="p-status warn">Preview: use a test number such as 4242 4242 4242 4242. Nothing is charged.</p>' : ''}
      <label class="input"><span>Card number</span><input id="cc-n" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="23"></label>
      <div class="cc-row"><label class="input"><span>Expiry</span><input id="cc-e" inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" maxlength="7"></label>
      <label class="input"><span>Security code</span><input id="cc-c" inputmode="numeric" autocomplete="cc-csc" placeholder="CVC" maxlength="4"></label></div>
      <label class="cc-def"><input type="checkbox" id="cc-d" checked> Use this card for payments</label>
      <p class="form-msg" id="cc-msg" role="status"></p>
      <div class="auth-btns"><button class="btn" type="button" value="no" id="cc-x">Cancel</button><button class="btn primary" type="submit">Save card</button></div></form>`;
    const n = d.querySelector('#cc-n'), e = d.querySelector('#cc-e');
    n.addEventListener('input', () => { n.value = n.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim(); });
    e.addEventListener('input', () => { const v = e.value.replace(/\D/g, '').slice(0, 4); e.value = v.length > 2 ? v.slice(0, 2) + ' / ' + v.slice(2) : v; });
    d.querySelector('#cc-x').onclick = () => d.close();
    d.querySelector('#card-f').addEventListener('submit', ev => {
      ev.preventDefault(); const num = n.value.replace(/\D/g, ''), [mm, yy] = e.value.split('/').map(x => Number(x)), msg = d.querySelector('#cc-msg');
      const now = new Date(), expired = !mm || mm > 12 || !yy || new Date(2000 + yy, mm) <= now;
      if (!luhn(num)) return note(msg, 'Check the card number.', true);
      if (expired) return note(msg, 'Check the expiry date.', true);
      if (!/^\d{3,4}$/.test(d.querySelector('#cc-c').value)) return note(msg, 'Enter the 3 or 4 digit security code.', true);
      const card = { id: 'c' + rand(8, '0123456789'), brand: brandOf(num), last4: num.slice(-4), exp: `${String(mm).padStart(2, '0')}/${String(yy).padStart(2, '0')}`, isDefault: false };
      const makeDefault = d.querySelector('#cc-d').checked;
      Accounts.update(a.email, x => { x.cards ||= []; if (makeDefault || !x.cards.length) { x.cards.forEach(c => { c.isDefault = false; }); card.isDefault = true; } x.cards.push(card); });
      d.close(); toast('Card added.'); dashboard(Accounts.get(a.email));
    });
    d.showModal(); n.focus();
  }

  // Our own confirm box, in the site's style (the browser's pop-up looks out of place).
  function ask(title, text, yes = 'OK', no = 'Cancel', danger = false) {
    let d = document.getElementById('ask');
    if (!d) { d = document.createElement('dialog'); d.id = 'ask'; d.className = 'ask-d'; document.body.append(d); }
    d.innerHTML = `<form method="dialog"><h3></h3><p></p><div class="auth-btns"><button class="btn" value="no"></button><button class="btn primary${danger ? ' danger' : ''}" value="yes"></button></div></form>`;
    d.querySelector('h3').textContent = title; d.querySelector('p').textContent = text;
    d.querySelector('[value=no]').textContent = no; d.querySelector('[value=yes]').textContent = yes;
    return new Promise(res => { d.onclose = () => res(d.returnValue === 'yes'); d.returnValue = ''; d.showModal(); d.querySelector('[value=no]').focus(); });
  }
  const toast = text => { const t = document.getElementById('acct-toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800); };

  function planTab(a, el) {
    if (!a.plan) {
      el.innerHTML = `<h2>Plan</h2><div class="p-card"><p>You don't have a plan yet. Every plan includes every feature and automatic updates.</p><a class="btn primary" href="${esc(CFG.buy || 'buy')}?email=${encodeURIComponent(a.email)}">Choose a plan</a></div>`;
      return;
    }
    const price = planPrice(a.plan, a.billing, a.devices), per = a.billing === 'annual' ? 'year' : 'month';
    const ending = a.cancelAt && new Date(a.cancelAt) > new Date();
    el.innerHTML = `<h2>Plan</h2>
      <div class="p-card p-current">
        <div class="p-row"><div><span class="mono">Current plan</span><h3>${a.plan === 'business' ? 'Business' : 'Individual'}</h3><p>${a.plan === 'business' ? `${a.devices} devices` : 'One person, up to 2 devices'} · billed ${a.billing === 'annual' ? 'yearly' : 'monthly'}</p></div>
          <div class="p-price"><b>${money(price)}</b><span>/ ${per}</span></div></div>
        <p class="p-status ${ending ? 'warn' : ''}">${ending ? `Cancelled. Your plan ends on <b>${day(a.cancelAt)}</b> and you won't be charged again.` : `Next payment: <b>${money(price)}</b> on <b>${day(a.renews)}</b>.`}</p>
        <div class="auth-btns">${ending ? '<button class="btn primary" id="resume" type="button">Keep my plan</button>' : '<button class="btn" id="cancel" type="button">Cancel plan</button>'}</div>
      </div>
      <h3 class="p-sub">Payment method</h3>
      <div class="p-card p-cards">
        ${(a.cards || []).map(c => `<div class="p-cardrow">
          <span class="cc-badge cc-${esc(c.brand.toLowerCase().replace(/\s+/g, ''))}">${esc(({ Mastercard: 'MC', 'American Express': 'AMEX', Discover: 'DISC' })[c.brand] || c.brand)}</span>
          <div><b>${esc(c.brand)} ending in ${esc(c.last4)}</b><span>Expires ${esc(c.exp)}</span></div>
          ${c.isDefault ? '<span class="pill">Default</span>' : `<button class="btn small" type="button" data-def="${esc(c.id)}">Make default</button>`}
          <button class="btn small" type="button" data-rmc="${esc(c.id)}">Remove</button></div>`).join('') || '<p>No card saved yet.</p>'}
        <div class="auth-btns p-addcard"><button class="btn" type="button" id="add-card">${I['credit-card'] || ''}Add a card</button></div>
        <p class="p-help">Payments use your default card. Card details are handled by our payment provider, Stripe; we never see or store your full card number.</p>
      </div>
      <h3 class="p-sub">Change plan</h3>
      <form class="p-card" id="change">
        <div class="p-opts">
          <label class="p-opt"><input type="radio" name="cp" value="individual"${a.plan === 'individual' ? ' checked' : ''}><span><b>Individual</b><small>Up to 2 devices</small></span></label>
          <label class="p-opt"><input type="radio" name="cp" value="business"${a.plan === 'business' ? ' checked' : ''}><span><b>Business</b><small>3 or more devices</small></span></label>
        </div>
        <div class="p-opts">
          <label class="p-opt"><input type="radio" name="cb" value="monthly"${a.billing !== 'annual' ? ' checked' : ''}><span><b>Monthly</b><small>Pay each month</small></span></label>
          <label class="p-opt"><input type="radio" name="cb" value="annual"${a.billing === 'annual' ? ' checked' : ''}><span><b>Yearly</b><small>Save ${PRICES.off}%</small></span></label>
        </div>
        <label class="input" id="cd-wrap"><span>Devices</span><select id="cd">${(window.DEVICE_CHOICES || [3, 4, 5, 10]).map(n => `<option${n === a.devices ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <p class="p-quote" id="quote"></p>
        <div class="auth-btns"><button class="btn primary" type="submit" id="apply">Change plan</button></div>
      </form>`;
    const form = $('#change'), pick = n => form.querySelector(`[name=${n}]:checked`).value;
    const quote = () => {
      const p = pick('cp'), b = pick('cb'), d = p === 'business' ? Number($('#cd').value) : 2, pr = planPrice(p, b, d);
      $('#cd-wrap').hidden = p !== 'business';
      const same = p === a.plan && b === a.billing && (p !== 'business' || d === a.devices);
      $('#apply').disabled = same;
      $('#quote').innerHTML = same ? 'This is your current plan.' : `New price: <b>${money(pr)} / ${b === 'annual' ? 'year' : 'month'}</b>. It starts on your next payment date, <b>${day(a.renews)}</b>; until then you keep what you have${p === 'business' && d > a.devices ? ', and the extra devices work straight away' : ''}.`;
    };
    form.addEventListener('change', quote); quote();
    form.addEventListener('submit', e => {
      e.preventDefault(); const p = pick('cp'), b = pick('cb'), d = p === 'business' ? Number($('#cd').value) : 2;
      Accounts.update(a.email, x => Object.assign(x, { plan: p, billing: b, devices: d, cancelAt: null })); toast('Plan changed.'); dashboard(Accounts.get(a.email));
    });
    $('#cancel')?.addEventListener('click', async () => {
      if (!(await ask('Cancel your plan?', `You keep using the app until ${day(a.renews)}, and you won't be charged again. You can change your mind any time before then.`, 'Cancel plan', 'Keep my plan', true))) return;
      Accounts.update(a.email, x => { x.cancelAt = x.renews; }); toast('Plan cancelled.');
      location.href = (CFG.cancel || 'cancel') + '#survey';
    });
    root.querySelectorAll('[data-def]').forEach(b => b.addEventListener('click', () => {
      Accounts.update(a.email, x => x.cards.forEach(c => { c.isDefault = c.id === b.dataset.def; })); toast('Default card changed.'); dashboard(Accounts.get(a.email));
    }));
    root.querySelectorAll('[data-rmc]').forEach(b => b.addEventListener('click', async () => {
      const c = a.cards.find(x => x.id === b.dataset.rmc), onlyOne = a.cards.length === 1, active = a.plan && !(a.cancelAt && new Date(a.cancelAt) > new Date());
      if (onlyOne && active) { await ask('Add another card first', 'Your plan renews with this card. Add a new card, then you can remove this one.', 'Add a card', 'Close') && addCard(a); return; }
      if (!(await ask('Remove this card?', `${c.brand} ending in ${c.last4} will be removed from your account.`, 'Remove card', 'Keep it', true))) return;
      Accounts.update(a.email, x => { x.cards = x.cards.filter(y => y.id !== c.id); if (x.cards.length && !x.cards.some(y => y.isDefault)) x.cards[0].isDefault = true; });
      toast('Card removed.'); dashboard(Accounts.get(a.email));
    }));
    $('#add-card').addEventListener('click', () => addCard(a));
    $('#resume')?.addEventListener('click', () => { Accounts.update(a.email, x => { x.cancelAt = null; }); toast('Your plan continues.'); dashboard(Accounts.get(a.email)); });
  }

  // Downloads: the current version first, then every older release in case a newer one causes trouble.
  function downloadsTab(a, el) {
    const R = window.RELEASES || [], OS = [['windows', 'Windows', '64-bit installer'], ['macos', 'macOS', 'Apple silicon'], ['linux', 'Linux / Debian', '64-bit .deb']];
    const files = r => `<div class="p-dl">${OS.filter(([k]) => r.files[k]).map(([k, n, d]) => `<a class="btn${r === R[0] ? ' primary' : ''}" href="${esc(r.files[k])}">${I[k] || ''}<span>${n}<small>${d}</small></span></a>`).join('')}</div>`;
    const notes = r => `<p class="p-vtitle">Seamless PDF Editor v${esc(r.version)}:</p><ul class="p-notes">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`;
    if (!R.length) { el.innerHTML = '<h2>Downloads</h2><div class="p-card"><p>No releases yet.</p></div>'; return; }
    el.innerHTML = `<h2>Downloads</h2>
      ${!a.plan ? '<p class="p-status warn">You can download and try every feature for 14 days. Buy a plan to keep editing after that.</p>' : ''}
      <div class="p-card"><div class="p-row"><div><span class="mono">Latest version</span><h3 class="p-ver">${esc(R[0].version)}</h3><p>Released ${day(R[0].date + 'T12:00:00')}</p></div></div>${files(R[0])}${notes(R[0])}
        <p class="p-help">The app updates itself, so you only need this for a new computer.</p></div>
      <h3 class="p-sub">Older versions</h3>
      ${R.length > 1 ? `<div class="p-card p-older">${R.slice(1).map(r => `<details><summary><b>${esc(r.version)}</b><span>${day(r.date + 'T12:00:00')}</span></summary>${notes(r)}${files(r)}</details>`).join('')}</div>`
        : '<div class="p-card"><p>No older versions yet. When a new version comes out, the earlier ones stay here in case you need to go back.</p></div>'}`;
  }

  function receiptsTab(a, el) {
    el.innerHTML = `<h2>Receipts</h2>${a.receipts.length ? `<div class="p-card p-flush"><table class="p-tbl"><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>
      ${a.receipts.map(r => `<tr><td>${day(r.date)}</td><td>${esc(r.desc)}</td><td>${money(r.amount)}</td><td><span class="pill">${esc(r.status)}</span></td><td><button class="btn small" data-r="${esc(r.id)}" type="button">${I.printer || ''}View</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="p-card"><p>No receipts yet. They appear here after each payment.</p></div>'}
      <dialog class="receipt-d" id="receipt"></dialog>`;
    el.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
      const r = a.receipts.find(x => x.id === b.dataset.r), d = $('#receipt');
      d.innerHTML = `<div class="receipt" id="receipt-doc">
        <div class="r-head"><div class="r-brand">${document.querySelector('.brand svg')?.outerHTML || ''}<b>Seamless PDF App</b></div><div><h3>Receipt</h3><span>${esc(r.id)}</span></div></div>
        <div class="r-meta"><div><span>Billed to</span><b>${esc(a.email)}</b></div><div><span>Date paid</span><b>${day(r.date)}</b></div><div><span>${r.paidWith ? 'Paid with' : 'Seller'}</span><b>${esc(r.paidWith || 'Safety Society')}</b></div></div>
        <table class="r-tbl"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody><tr><td>${esc(r.desc)}</td><td>${money(r.amount)}</td></tr></tbody>
        <tfoot><tr><td>Total paid</td><td>${money(r.amount)}</td></tr></tfoot></table>
        ${STATIC ? '<p class="r-note">Preview receipt: no real payment was taken.</p>' : ''}
        <div class="r-btns"><button class="btn primary" type="button" id="r-print">${I.printer || ''}Print or save as PDF</button><button class="btn" type="button" id="r-close">Close</button></div></div>`;
      d.showModal();
      d.querySelector('#r-print').onclick = () => { document.documentElement.classList.add('printing'); print(); document.documentElement.classList.remove('printing'); };
      d.querySelector('#r-close').onclick = () => d.close();
    }));
  }

  function licenceTab(a, el) {
    const used = a.devicesUsed || [], max = a.plan ? a.devices : 0;
    el.innerHTML = `<h2>Licence and devices</h2>
      ${a.licence ? `<div class="p-card"><span class="mono">Licence key</span><div class="p-key"><code>${esc(a.licence)}</code><button class="btn small" type="button" id="copy">${I.copy || ''}Copy</button></div>
        <p class="p-help">In the app, open <b>Help → Activate</b> and paste this key, or sign in with your email.</p></div>` : '<div class="p-card"><p>You get a licence key when you buy a plan.</p></div>'}
      <h3 class="p-sub">Devices (${used.length} of ${max})</h3>
      <div class="p-card">${used.length ? used.map((d, i) => `<div class="p-dev">${I.monitor || ''}<div><b>${esc(d.name)}</b><span>Activated ${day(d.at)}</span></div><button class="btn small" data-rm="${i}" type="button">Remove</button></div>`).join('') : '<p>No devices yet. Each computer you activate the app on shows up here, and you can remove one to make room for another.</p>'}</div>`;
    $('#copy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(a.licence); toast('Copied.'); } catch (e) { toast('Couldn\'t copy. Select the key and copy it.'); } });
    el.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { Accounts.update(a.email, x => x.devicesUsed.splice(Number(b.dataset.rm), 1)); toast('Device removed.'); dashboard(Accounts.get(a.email)); }));
  }

  function securityTab(a, el) {
    el.innerHTML = `<h2>Password</h2>
      <form class="p-card" id="f-chg" novalidate>
        <label class="input"><span>Current password</span><input type="password" id="c0" autocomplete="current-password"></label>
        <label class="input"><span>New password</span><input type="password" id="c1" autocomplete="new-password" placeholder="At least 8 characters"></label>
        <label class="input"><span>Type it again</span><input type="password" id="c2" autocomplete="new-password"></label>
        <p class="form-msg" id="c-msg" role="status"></p>
        <div class="auth-btns"><button class="btn primary" type="submit">Change password</button></div>
        <p class="p-help">${a.pwChanged ? `Last changed ${day(a.pwChanged)}. ` : ''}Forgot it? Sign out and choose "Email me a one-time password".</p>
      </form>`;
    $('#f-chg').addEventListener('submit', async e => {
      e.preventDefault(); const m = $('#c-msg'), p1 = $('#c1').value, bad = pwRules(p1);
      if (!(await Accounts.checkPassword(a.email, $('#c0').value))) return note(m, 'Your current password isn\'t right.', true);
      if (bad) return note(m, bad, true);
      if (p1 !== $('#c2').value) return note(m, 'The two new passwords don\'t match.', true);
      await Accounts.setPassword(a.email, p1); e.target.reset(); note(m, 'Password changed.'); toast('Password changed.');
    });
  }

  render();
})();
