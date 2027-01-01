// Buy page: plan choice, Business device count and a live cart. Payments are not connected yet.
(() => {
  const P = window.PRICES, q = new URLSearchParams(location.search);
  const radios = [...document.querySelectorAll('input[name=plan]')], devices = document.getElementById('devices'), devices_ = devices;
  const $ = id => document.getElementById(id), money = n => '$' + n.toFixed(2);
  const want = Number(q.get('devices'));
  if (want >= 3) {
    if (![...devices.options].some(o => Number(o.value) === want)) devices.add(new Option(want + ' devices', want));
    devices.value = String(want);
  }
  (radios.find(r => r.value === q.get('plan')) || radios[0]).checked = true;

  const update = () => {
    const plan = radios.find(r => r.checked).value;
    document.querySelectorAll('.choice').forEach(c => c.classList.toggle('on', c.dataset.plan === plan));
    const yearly = document.documentElement.dataset.billing === 'annual';
    const n = plan === 'business' ? Number(devices.value) : 1, unit = yearly ? P.annual[plan] : P[plan], total = unit * n, suffix = yearly ? '/yr' : '/mo';
    $('cart-billing').textContent = yearly ? `Yearly (save ${P.off}%)` : 'Monthly';
    $('cart-fine').textContent = yearly ? 'Billed once a year.' : 'Billed monthly.';
    $('cart-save-line').hidden = !yearly;
    if (yearly) $('cart-save').textContent = '−' + money(P[plan] * 12 * n - total);
    $('cart-name').textContent = 'Seamless PDF App ' + (plan === 'business' ? 'Business' : 'Individual');
    $('cart-devices').textContent = plan === 'business' ? n + ' devices' : 'Up to 2 devices';
    $('cart-unit').textContent = money(unit) + suffix;
    $('cart-per').textContent = plan === 'business' ? 'per device' : '';
    for (const id of ['cart-sub', 'cart-total']) {
      const el = $(id); el.textContent = money(total) + suffix;
      el.animate && el.animate([{ opacity: .35, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 373, easing: 'cubic-bezier(.19,.73,.21,1)' });
    }
    const u = new URL(location.href); u.searchParams.set('plan', plan);
    plan === 'business' ? u.searchParams.set('devices', n) : u.searchParams.delete('devices');
    yearly ? u.searchParams.set('billing', 'annual') : u.searchParams.delete('billing');
    try { history.replaceState(null, '', u); } catch (e) {}
  };
  radios.forEach(r => r.addEventListener('change', update));
  devices.addEventListener('change', () => { radios.find(r => r.value === 'business').checked = true; update(); });
  devices.addEventListener('click', ev => ev.stopPropagation());
  document.addEventListener('billing', update);
  update();

  $('step-email').addEventListener('submit', ev => {
    ev.preventDefault();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('email').value.trim());
    $('email-error').hidden = ok;
    if (!ok) { $('email').focus(); return; }
    $('email-done').textContent = $('email').value.trim(); $('step-email').classList.remove('open'); $('step-email').classList.add('done');
    $('step-pay').classList.add('open'); $('step-pay').removeAttribute('aria-disabled');
  });
  if (q.get('email')) $('email').value = q.get('email');

  // Test purchase (no card yet): opens the account and "sends" the email with a link and a one-time password.
  $('pay')?.addEventListener('click', async () => {
    const plan = radios.find(r => r.checked).value, billing = document.documentElement.dataset.billing === 'annual' ? 'annual' : 'monthly';
    const email = $('email').value.trim(), devices = plan === 'business' ? Number(devices_.value) : 2;
    $('pay').disabled = true;
    const mail = await window.Accounts.purchase({ email, plan, billing, devices });
    $('step-pay').classList.remove('open'); $('step-pay').classList.add('done');
    const box = document.createElement('div'); box.className = 'step open bought';
    box.innerHTML = `<div class="step-head"><span class="num">✓</span><h3>You're all set</h3></div>
      <p class="hint">We've emailed <b></b> a link to your account and a one-time password. Sign in, choose your password, and your licence key and receipt are there.</p>
      <div class="auth-btns"><a class="btn primary" href="${window.SITE.account}?email=${encodeURIComponent(email)}">Open my account</a></div>
      <div class="mailbox"><div class="mailbox-head"><div><b>Preview: the email we'd send</b><span>Emails aren't connected yet, so it's shown here.</span></div></div><iframe title="Email preview"></iframe></div>`;
    box.querySelector('b').textContent = email;
    box.querySelector('iframe').srcdoc = mail.html;
    $('step-pay').after(box); box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();
