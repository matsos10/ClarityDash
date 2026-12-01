// Content script: deteta formulários de login, mostra sugestões junto aos campos, preenche,
// e oferece guardar/atualizar logins quando o utilizador submete um formulário.
(() => {
  if (window.__claritypass) return;
  window.__claritypass = true;

  const send = (msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r); }); } catch { res(null); }
  });

  const visible = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
  };
  const passwordFields = () => [...document.querySelectorAll('input[type=password]')].filter(visible);
  const USER_RX = /user|login|email|e-mail|mail|conta|utilizador|usuario|usuário|nif|phone|telem|identifier|account/i;

  function usernameFieldFor(pw) {
    const scope = pw?.form || document;
    const inputs = [...scope.querySelectorAll('input')].filter((i) => visible(i) && /^(text|email|tel|)$/.test(i.type));
    if (pw) {
      const before = inputs.filter((i) => i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING);
      const pick = before.reverse().find((i) => USER_RX.test(`${i.name} ${i.id} ${i.autocomplete} ${i.placeholder} ${i.getAttribute('aria-label') || ''}`)) || before[0];
      if (pick) return pick;
    }
    return inputs.find((i) => i.autocomplete === 'username' || i.type === 'email' || USER_RX.test(`${i.name} ${i.id}`)) || null;
  }

  function setValue(el, value) {
    if (!el || value == null) return;
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    el.blur();
  }

  function fill({ username, password, totp, generated }) {
    const pws = passwordFields();
    if (generated) {
      const targets = pws.filter((p) => !p.value);
      (targets.length ? targets : document.activeElement?.tagName === 'INPUT' ? [document.activeElement] : pws).forEach((p) => setValue(p, password));
      return true;
    }
    const pw = pws[0];
    const user = usernameFieldFor(pw) || (!pw ? document.querySelector('input[autocomplete=username], input[type=email]') : null);
    if (username && user) setValue(user, username);
    if (password && pw) {
      // em formulários de login, preenche só a 1.ª password (evita campos "nova password")
      setValue(pw, password);
    }
    const otp = document.querySelector('input[autocomplete="one-time-code"]');
    if (totp && otp && visible(otp) && !pw) setValue(otp, totp);
    return true;
  }

  // ---------- UI (Shadow DOM isolado da página) ----------
  const host = document.createElement('claritypass-ui');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    :host { all: initial; }
    * { box-sizing: border-box; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .menu { position: fixed; z-index: 2147483647; background: #fff; color: #161a26; border: 1px solid #e3e6ef; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.18); min-width: 260px; max-width: 340px; overflow: hidden; }
    .head { padding: 8px 12px; font-size: 12px; color: #646b80; display: flex; align-items: center; gap: 6px; border-bottom: 1px solid #eef0f5; }
    .item { display: flex; gap: 10px; align-items: center; padding: 9px 12px; cursor: pointer; border: 0; background: none; width: 100%; text-align: left; }
    .item:hover, .item:focus { background: #f1f3f9; outline: none; }
    .av { width: 28px; height: 28px; border-radius: 8px; background: #4f46e5; color: #fff; display: grid; place-items: center; font-weight: 700; flex: none; }
    .t { font-weight: 600; } .s { font-size: 12px; color: #646b80; }
    .bar { position: fixed; z-index: 2147483647; top: 14px; right: 14px; width: 340px; background: #fff; color: #161a26; border-radius: 14px; box-shadow: 0 12px 36px rgba(0,0,0,.22); border: 1px solid #e3e6ef; padding: 14px; }
    .bar h4 { margin: 0 0 4px; font-size: 15px; font-weight: 700; display: flex; gap: 8px; align-items: center; }
    .bar p { margin: 0 0 12px; color: #646b80; font-size: 13px; word-break: break-all; }
    .btns { display: flex; gap: 8px; flex-wrap: wrap; }
    button.b { border: 1px solid #e3e6ef; background: #fff; border-radius: 9px; padding: 7px 12px; cursor: pointer; color: #161a26; }
    button.p { background: #4f46e5; border-color: #4f46e5; color: #fff; font-weight: 600; }
    .icon { position: absolute; z-index: 2147483646; width: 20px; height: 20px; border-radius: 6px; cursor: pointer; background: #4f46e5 url("${chrome.runtime.getURL('app/icons/icon-32.png')}") center/20px no-repeat; opacity: .9; border: 0; }
    @media (prefers-color-scheme: dark) {
      .menu, .bar { background: #161a24; color: #e8ebf3; border-color: #2a3142; }
      .item:hover, .item:focus { background: #1d2230; } .head { border-color: #2a3142; color: #9aa2b6; } .s, .bar p { color: #9aa2b6; }
      button.b { background: #1d2230; border-color: #2a3142; color: #e8ebf3; } button.p { background: #818cf8; border-color: #818cf8; color: #0e1118; }
    }
  </style><div id="layer"></div>`;
  const layer = root.getElementById('layer');
  let mounted = false;
  const mount = () => { if (!mounted && document.documentElement) { document.documentElement.appendChild(host); mounted = true; } };
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let state = { locked: true, items: [] };
  let menuEl = null;
  let menuAnchor = null;
  const icons = new Map();

  function closeMenu() { menuEl?.remove(); menuEl = null; menuAnchor = null; }

  function openMenu(anchor) {
    closeMenu();
    mount();
    menuAnchor = anchor;
    const r = anchor.getBoundingClientRect();
    menuEl = document.createElement('div');
    menuEl.className = 'menu';
    menuEl.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 350))}px`;
    menuEl.style.top = `${r.bottom + 6 + 200 > innerHeight ? Math.max(8, r.top - 6 - Math.min(220, 44 * (state.items.length + 1) + 40)) : r.bottom + 6}px`;
    if (state.locked) {
      menuEl.innerHTML = `<div class="head">ClarityPass</div><button class="item" data-a="unlock"><div class="av">🔒</div><div><div class="t">Cofre bloqueado</div><div class="s">Clique para desbloquear</div></div></button>`;
    } else {
      menuEl.innerHTML = `<div class="head">ClarityPass · ${escHtml(location.hostname)}</div>
        ${state.items.map((i) => `<button class="item" data-id="${escHtml(i.id)}"><div class="av">${escHtml((i.name || '?')[0].toUpperCase())}</div><div><div class="t">${escHtml(i.name)}</div><div class="s">${escHtml(i.username || '(sem utilizador)')}</div></div></button>`).join('')}
        <button class="item" data-a="gen"><div class="av">⚄</div><div><div class="t">Gerar password segura</div><div class="s">Preenche os campos de password vazios</div></div></button>`;
    }
    menuEl.addEventListener('mousedown', (e) => e.preventDefault());
    menuEl.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      closeMenu();
      if (b.dataset.a === 'unlock') return send({ type: 'openPopup' });
      if (b.dataset.a === 'gen') {
        const r2 = await send({ type: 'generate' });
        if (r2?.password) fill({ password: r2.password, generated: true });
        return;
      }
      const cred = await send({ type: 'getLogin', id: b.dataset.id });
      if (cred?.reprompt) return send({ type: 'openPopup' });
      if (cred) fill(cred);
    });
    layer.appendChild(menuEl);
  }

  function placeIcon(input) {
    if (icons.has(input)) return;
    const btn = document.createElement('button');
    btn.className = 'icon';
    btn.title = 'ClarityPass';
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => { e.stopPropagation(); menuEl ? closeMenu() : openMenu(input); });
    icons.set(input, btn);
    mount();
    layer.appendChild(btn);
    positionIcons();
    input.addEventListener('focus', () => { if (!state.locked && state.items.length && !input.value) openMenu(input); });
  }

  function positionIcons() {
    for (const [input, btn] of icons) {
      if (!input.isConnected || !visible(input)) { btn.style.display = 'none'; continue; }
      const r = input.getBoundingClientRect();
      btn.style.display = 'block';
      btn.style.position = 'fixed';
      btn.style.left = `${r.right - 26}px`;
      btn.style.top = `${r.top + (r.height - 20) / 2}px`;
    }
  }
  addEventListener('scroll', () => { positionIcons(); closeMenu(); }, true);
  addEventListener('resize', positionIcons);
  document.addEventListener('click', (e) => { if (e.target !== host && e.target !== menuAnchor) closeMenu(); }, true);

  let autofilled = false;
  async function scan() {
    const pws = passwordFields();
    if (!pws.length) return;
    state = (await send({ type: 'query' })) || state;
    for (const pw of pws) {
      placeIcon(pw);
      const u = usernameFieldFor(pw);
      if (u) placeIcon(u);
    }
    if (!autofilled && !state.locked && state.autofillOnLoad && state.items.length === 1 && !pws[0].value) {
      autofilled = true;
      const cred = await send({ type: 'getLogin', id: state.items[0].id });
      if (cred && !cred.reprompt) fill(cred);
    }
  }

  let scanT;
  const mo = new MutationObserver(() => { clearTimeout(scanT); scanT = setTimeout(() => { scan(); positionIcons(); }, 400); });
  if (document.body) mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'style', 'class'] });
  scan();

  // ---------- Captura de submissões ----------
  let lastSent = '';
  async function capture(form) {
    const pws = (form ? [...form.querySelectorAll('input[type=password]')] : passwordFields()).filter((p) => p.value);
    if (!pws.length) return;
    // registo/alteração: usa a última password (a nova); login: a única
    const password = pws.length >= 2 ? pws[pws.length - 1].value : pws[0].value;
    const user = usernameFieldFor(pws[0]);
    const username = user?.value || '';
    const key = `${username}|${password}`;
    if (key === lastSent) return;
    lastSent = key;
    const r = await send({ type: 'submitted', username, password });
    if (r?.prompt) showSaveBar(r.pending);
  }
  document.addEventListener('submit', (e) => capture(e.target), true);
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button, input[type=submit], [role=button]');
    if (b && passwordFields().some((p) => p.value)) capture(b.form || b.closest('form'));
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target?.type === 'password' && e.target.value) capture(e.target.form);
  }, true);

  function showSaveBar(p) {
    if (!p || window.top !== window) return;
    mount();
    root.querySelector('.bar')?.remove();
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = `<h4>🔐 ${p.update ? 'Atualizar password?' : 'Guardar este login?'}</h4>
      <p>${escHtml(p.host)}${p.username ? ` · ${escHtml(p.username)}` : ''}${p.locked ? '<br>O cofre está bloqueado — vai ser pedido para o desbloquear.' : ''}</p>
      <div class="btns"><button class="b p" data-a="save">${p.update ? 'Atualizar' : 'Guardar'}</button><button class="b" data-a="dismiss">Agora não</button><button class="b" data-a="never">Nunca neste site</button></div>`;
    bar.addEventListener('click', async (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (!a) return;
      const r = await send({ type: 'resolvePending', action: a });
      if (a === 'save' && r?.locked) {
        bar.querySelector('p').textContent = 'Desbloqueie o ClarityPass e clique novamente em Guardar.';
        return;
      }
      bar.remove();
    });
    layer.appendChild(bar);
    setTimeout(() => bar.isConnected && bar.remove(), 60000);
  }

  // login pendente de uma página anterior (após redireccionamento)
  if (window.top === window) setTimeout(async () => showSaveBar(await send({ type: 'getPending' })), 800);

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg?.type === 'fill') {
      // só o frame que tem campos de password responde (ou o principal, se nenhum tiver)
      if (passwordFields().length || window.top === window) reply(fill(msg));
    }
  });
})();
