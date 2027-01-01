// Seamless PDF App site: floating bar, self-drawing lines, soft reveals, FAQ motion, clips.
// Durations are deliberately uneven (1173ms, 1291ms…) so nothing moves in lockstep.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  // The bar lifts into a floating bar once the page moves.
  const onScroll = () => root.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const DRAW = [1173, 1291, 1049, 1381, 1117, 1237, 1453, 997, 1319, 1087];
  const LAG = [0, 83, 131, 197, 241, 307, 353, 419, 467, 523];
  const BEAM = [6871, 7349, 8123, 6547, 9011, 7717, 8443, 6983];

  // Content blocks rise in after their lines.
  document.querySelectorAll('.hero-text,.hero-shot,.reads,.section-head,.show-text,.show-clip,.cell,.plan,.dl,details,.band')
    .forEach(el => el.classList.add('rise'));

  const items = [...document.querySelectorAll('.lt,.ll,.rise')];
  items.forEach((el, n) => {
    const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    el.style.setProperty('--draw', DRAW[n % DRAW.length] + 'ms');
    el.style.setProperty('--lag', LAG[sib % LAG.length] + 'ms');
    el.style.setProperty('--beam', BEAM[(n * 3) % BEAM.length] + 'ms');
    if (n % 3 === 1) el.style.setProperty('--from', 'right');
  });
  const wrap = document.querySelector('.wrap');
  if (still || !('IntersectionObserver' in window)) {
    items.forEach(el => el.classList.add('in')); wrap && wrap.classList.add('in');
  } else {
    requestAnimationFrame(() => wrap && wrap.classList.add('in'));
    const seen = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach(el => seen.observe(el));
  }

  // FAQ answers drop down from under their question, and fold back up.
  document.querySelectorAll('details').forEach(d => {
    const sum = d.querySelector('summary'), box = d.querySelector('.answer'), text = box.firstElementChild;
    let anim = null;
    sum.addEventListener('click', ev => {
      if (still || !box.animate) return;
      ev.preventDefault();
      if (anim) { anim.cancel(); text.getAnimations().forEach(a => a.cancel()); }
      if (!d.open) {
        d.open = true;
        const h = box.scrollHeight;
        anim = box.animate([{ height: '0px' }, { height: h + 'px' }], { duration: 487, easing: 'cubic-bezier(.22,.8,.24,1)' });
        text.animate([{ transform: 'translateY(-100%)' }, { transform: 'none' }], { duration: 487, easing: 'cubic-bezier(.22,.8,.24,1)' });
        anim.onfinish = () => { anim = null; };
      } else {
        const h = box.offsetHeight;
        anim = box.animate([{ height: h + 'px' }, { height: '0px' }], { duration: 373, easing: 'cubic-bezier(.5,0,.75,.2)' });
        text.animate([{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: 373, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
        anim.onfinish = () => { d.open = false; anim = null; text.getAnimations().forEach(a => a.cancel()); };
      }
    });
  });

  // Light/dark: the new theme spreads out in a circle from the button, like Telegram Web.
  const themeBtn = document.getElementById('theme');
  if (themeBtn) themeBtn.addEventListener('click', ev => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => { root.dataset.theme = next; try { localStorage.setItem('theme', next); } catch (e) {} };
    if (still || !document.startViewTransition) { apply(); return; }
    const r = themeBtn.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 643, easing: 'cubic-bezier(.4,0,.17,1)', pseudoElement: '::view-transition-new(root)' });
    });
  });

  // Static mode: sign-ups and cancel answers are kept in this browser, where the admin page reads them.
  const STORE = 'seamless-admin-v1';
  const keep = (project, list, row) => {
    try {
      const db = JSON.parse(localStorage.getItem(STORE) || '{}');
      const pj = (db.projects ||= {})[project] ||= {};
      (pj[list] ||= []).unshift({ id: Date.now(), created_at: new Date().toISOString(), ...row });
      localStorage.setItem(STORE, JSON.stringify(db));
    } catch (e) {}
  };
  const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  // Get updates.
  const sub = document.getElementById('subscribe');
  if (sub) sub.addEventListener('submit', async ev => {
    ev.preventDefault();
    const box = sub.querySelector('input[type=email]'), msg = sub.querySelector('.sub-msg'), email = box.value.trim().toLowerCase();
    msg.className = 'sub-msg';
    if (!okEmail(email)) { msg.classList.add('err'); msg.textContent = 'Enter a valid email address.'; box.focus(); return; }
    const action = sub.getAttribute('action');
    if (!action) {
      keep('pdf', 'subscribers', { email, name: '', status: 'active', source: 'website' });
      msg.classList.add('ok'); msg.textContent = "Thanks! You're on the list."; sub.reset(); return;
    }
    try {
      const r = await fetch(action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, project: 'pdf' }) });
      if (!r.ok) throw new Error((await r.json()).error);
      msg.classList.add('ok'); msg.textContent = "Thanks! You're on the list."; sub.reset();
    } catch (e) { msg.classList.add('err'); msg.textContent = e.message || "Couldn't subscribe right now. Please try again."; }
  });

  // Cancel survey.
  const survey = document.getElementById('survey');
  if (survey) survey.addEventListener('submit', async ev => {
    ev.preventDefault();
    const msg = document.getElementById('survey-msg'), reason = (survey.querySelector('input[name=reason]:checked') || {}).value || '';
    const comment = document.getElementById('comment').value.trim(), email = document.getElementById('cemail').value.trim();
    msg.className = 'sub-msg';
    if (!reason && !comment) { msg.classList.add('err'); msg.textContent = 'Pick a reason or write a few words.'; return; }
    if (email && !okEmail(email)) { msg.classList.add('err'); msg.textContent = 'Check the email address, or leave it empty.'; return; }
    const row = { kind: 'cancel', reason, comment, email };
    const api = survey.dataset.api;
    try {
      if (api) { const r = await fetch(api + '/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...row, project: 'pdf' }) }); if (!r.ok) throw 0; }
      else keep('pdf', 'feedback', row);
      survey.reset(); msg.classList.add('ok'); msg.textContent = 'Thank you. We read every answer.';
    } catch (e) { msg.classList.add('err'); msg.textContent = "Couldn't send right now. Please try again."; }
  });

  // Monthly / yearly switch: shows the matching prices and carries the choice to the buy page.
  const bills = document.querySelectorAll('.billing input');
  const setBilling = v => {
    root.dataset.billing = v;
    bills.forEach(i => { i.checked = i.value === v; });
    document.querySelectorAll('a[data-buy]').forEach(a => {
      const u = new URL(a.getAttribute('href'), location.href);
      v === 'annual' ? u.searchParams.set('billing', 'annual') : u.searchParams.delete('billing');
      a.setAttribute('href', u.pathname.split('/').pop() + u.search);
    });
    document.dispatchEvent(new CustomEvent('billing', { detail: v }));
  };
  bills.forEach(i => i.addEventListener('change', () => i.checked && setBilling(i.value)));
  if (bills.length) setBilling(new URLSearchParams(location.search).get('billing') === 'annual' ? 'annual' : 'monthly');

  // Signed in: the bar's "Sign in" becomes "Account".
  try {
    const db = JSON.parse(localStorage.getItem('seamless-accounts-v1') || '{}');
    if (db.session && new Date(db.session.expires) > new Date()) document.querySelectorAll('.acct-link span').forEach(s => { s.textContent = 'Account'; });
  } catch (e) {}

  // Clips play only while on screen (still for people who ask for reduced motion).
  const videos = document.querySelectorAll('.show-clip video');
  if (still) { videos.forEach(v => { v.controls = true; v.preload = 'metadata'; }); return; }
  const watch = new IntersectionObserver(entries => {
    for (const e of entries) {
      const v = e.target;
      if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else { v.pause(); }
    }
  }, { threshold: 0.35 });
  videos.forEach(v => watch.observe(v));
})();
