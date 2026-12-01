// ClarityPass — interface única para web/PWA, Android, desktop e extensão de browser.
import { Vault, newItem, matchesUrl, hostOf, VAULT_KEY } from './core/vault.js';
import { storage, session } from './core/storage.js';
import { generatePassword, strength, DEFAULT_GEN } from './core/generator.js';
import { totpCode, parseTotp } from './core/totp.js';
import { audit, pwnedCount } from './core/health.js';
import { SOURCES, parseImport, dedupe, exportCSV } from './core/importers.js';
import { getSyncConfig, setSyncConfig, register, loginAndDownload, syncNow, disconnect, deleteAccount } from './core/sync.js';
import { icon } from './icons.js';
import * as P from './platform.js';

const VERSION = '1.0.0';
const SETTINGS_KEY = 'claritypass.settings';
const DEFAULT_SETTINGS = {
  theme: 'auto', autoLock: 15, lockOnHide: P.isNative, clipboardClear: 30, biometric: false,
  sort: 'name', gen: { ...DEFAULT_GEN }, autofillOnLoad: false, savePrompt: true, androidAutofill: true,
};

const TYPES = {
  login: { label: 'Login', plural: 'Logins', icon: 'key' },
  note: { label: 'Nota segura', plural: 'Notas seguras', icon: 'note' },
  card: { label: 'Cartão', plural: 'Cartões', icon: 'card' },
  identity: { label: 'Identidade', plural: 'Identidades', icon: 'user' },
};
const CARD_FIELDS = [
  ['cardholder', 'Titular do cartão'], ['brand', 'Rede'], ['number', 'Número', 'secret'],
  ['expMonth', 'Mês de validade'], ['expYear', 'Ano de validade'], ['cvv', 'Código de segurança (CVV)', 'secret'], ['pin', 'PIN', 'secret'],
];
const IDENTITY_FIELDS = [
  ['title', 'Tratamento'], ['firstName', 'Nome próprio'], ['lastName', 'Apelido'], ['birthDate', 'Data de nascimento'],
  ['email', 'Email'], ['phone', 'Telefone'], ['company', 'Empresa'], ['nif', 'NIF / Contribuinte'],
  ['idNumber', 'N.º Cartão de Cidadão / BI', 'secret'], ['passport', 'Passaporte', 'secret'], ['license', 'Carta de condução', 'secret'],
  ['address1', 'Morada'], ['address2', 'Morada (linha 2)'], ['postalCode', 'Código postal'], ['city', 'Localidade'],
  ['state', 'Distrito / Região'], ['country', 'País'],
];

const S = {
  vault: new Vault(),
  settings: { ...DEFAULT_SETTINGS },
  view: { section: 'all', page: null, selected: null, mode: 'view', draft: null, query: '', sidebarOpen: false, showDetail: false },
  revealed: new Set(),
  verified: new Set(),
  breach: new Map(),
  genOut: '',
  genHistory: [],
  imp: { source: 'lastpass', parsed: null, fileName: '' },
  tab: null,
  syncing: false,
  lastActivity: Date.now(),
};
const app = document.getElementById('app');

// ---------- Utilitários ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const fmtDate = (t) => (t ? new Date(t).toLocaleString('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const COLORS = ['#4f46e5', '#0891b2', '#16a34a', '#ca8a04', '#dc2626', '#9333ea', '#db2777', '#0d9488', '#ea580c', '#2563eb'];
function avatar(item, lg = false) {
  const label = (item.name || '?').trim()[0]?.toUpperCase() || '?';
  let h = 0;
  for (const c of item.name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const inner = item.type === 'login' ? esc(label) : icon(TYPES[item.type].icon);
  return `<div class="avatar ${lg ? 'lg' : ''}" style="background:${COLORS[h % COLORS.length]}">${inner}</div>`;
}
function subtitle(it) {
  if (it.type === 'login') return it.fields.username || hostOf(it.fields.urls?.[0]) || '';
  if (it.type === 'card') return it.fields.number ? `${it.fields.brand || 'Cartão'} •••• ${it.fields.number.replace(/\s/g, '').slice(-4)}` : it.fields.brand;
  if (it.type === 'identity') return [it.fields.firstName, it.fields.lastName].filter(Boolean).join(' ') || it.fields.email;
  return (it.notes || '').split('\n')[0].slice(0, 60);
}
function colorize(pw) {
  return [...pw].map((c) => (/\d/.test(c) ? `<span class="d">${esc(c)}</span>` : /[^A-Za-z0-9]/.test(c) ? `<span class="s">${esc(c)}</span>` : esc(c))).join('');
}
function cardBrand(num) {
  const n = (num || '').replace(/\D/g, '');
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'American Express';
  if (/^6(011|5)/.test(n)) return 'Discover';
  if (/^3(0[0-5]|[68])/.test(n)) return 'Diners Club';
  if (/^35/.test(n)) return 'JCB';
  if (/^(5018|5020|5038|6304|6759|676[1-3])/.test(n)) return 'Maestro';
  return '';
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function modal(html, onMount) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    const close = (v) => { root.innerHTML = ''; resolve(v); };
    const m = root.querySelector('.modal');
    root.querySelector('.modal-backdrop').addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) close(null); });
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
    onMount?.(m, close);
    m.querySelector('input, textarea, select, button.primary')?.focus();
  });
}

function confirmDlg(text, { ok = 'Confirmar', danger = false } = {}) {
  return modal(`<h3>Confirmar</h3><p>${text}</p><div class="toolbar"><button class="btn" data-x="0">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-x="1">${esc(ok)}</button></div>`,
    (m, close) => m.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => close(b.dataset.x === '1'))));
}

function promptDlg(title, { label = '', type = 'text', value = '', ok = 'OK', help = '' } = {}) {
  return modal(`<h3>${esc(title)}</h3><form class="stack"><label class="field"><span>${esc(label)}</span><input type="${type}" value="${esc(value)}" autocomplete="off"></label>
    ${help ? `<p class="muted small">${help}</p>` : ''}<div class="error"></div>
    <div class="toolbar"><button type="button" class="btn" data-x>Cancelar</button><button class="btn primary">${esc(ok)}</button></div></form>`,
  (m, close) => {
    m.querySelector('[data-x]').addEventListener('click', () => close(null));
    m.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); close(m.querySelector('input').value); });
  });
}

async function verifyMaster(reason = 'Introduza a password mestra para continuar.') {
  const pw = await promptDlg('Confirmar identidade', { label: 'Password mestra', type: 'password', ok: 'Confirmar', help: esc(reason) });
  if (pw == null) return false;
  try {
    await new Vault().unlock(pw, S.vault.record);
    return true;
  } catch {
    toast('Password mestra incorreta.');
    return false;
  }
}

async function copy(text, what = 'Copiado') {
  if (!text) return;
  await P.copyText(text, S.settings.clipboardClear);
  toast(`${what}${S.settings.clipboardClear ? ` — limpo em ${S.settings.clipboardClear}s` : ''}`);
}

// ---------- Definições / tema ----------
async function loadSettings() {
  const s = (await storage.get(SETTINGS_KEY)) || {};
  S.settings = { ...DEFAULT_SETTINGS, ...s, gen: { ...DEFAULT_GEN, ...(s.gen || {}) } };
  applyTheme();
}
async function saveSettings() {
  await storage.set(SETTINGS_KEY, S.settings);
  applyTheme();
}
function applyTheme() {
  const t = S.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
function updateLayoutMode() {
  document.body.classList.toggle('ext', P.isPopup);
  document.body.classList.toggle('narrow', !P.isPopup && (window.innerWidth < 860 || P.isNative));
}

// ---------- Ecrã de criação / entrada ----------
function strengthMeter(pw) {
  const s = strength(pw);
  return `<div class="meter"><i class="s${s.score}" style="width:${pw ? (s.score + 1) * 20 : 0}%"></i></div>
    <div class="row small muted"><span>${pw ? esc(s.label) : 'Força da password'}</span><span class="spacer"></span><span>${pw ? `Tempo para quebrar: ${esc(s.crack)}` : ''}</span></div>`;
}

function renderSetup(tab = 'create') {
  app.innerHTML = `<div class="center-screen"><div class="card stack">
    <div class="logo"><img src="icons/icon.svg" alt="">ClarityPass</div>
    <p class="muted">O seu cofre de passwords cifrado de ponta a ponta. Só você conhece a password mestra.</p>
    <div class="tabs"><button data-tab="create" class="${tab === 'create' ? 'on' : ''}">Criar cofre</button><button data-tab="login" class="${tab === 'login' ? 'on' : ''}">Já tenho conta</button></div>
    ${tab === 'create' ? `
    <form id="f-create" class="stack">
      <label class="field"><span>Password mestra</span><div class="input-group"><input type="password" name="pw" autocomplete="new-password" required minlength="8"><button type="button" class="btn icon" data-act="toggle-input">${icon('eye')}</button></div></label>
      <div id="meter">${strengthMeter('')}</div>
      <label class="field"><span>Confirmar password mestra</span><input type="password" name="pw2" autocomplete="new-password" required></label>
      <label class="field"><span>Dica (opcional, não pode conter a password)</span><input type="text" name="hint" maxlength="100"></label>
      <p class="small muted">⚠️ A password mestra não pode ser recuperada. Se a esquecer, perde o acesso ao cofre. Use uma frase longa e única.</p>
      <div class="error"></div>
      <button class="btn primary block">Criar cofre</button>
    </form>` : `
    <form id="f-login" class="stack">
      <p class="small muted">Inicie sessão com a conta de sincronização criada noutro dispositivo.</p>
      <label class="field"><span>Servidor</span><input type="url" name="server" required placeholder="https://cofre.exemplo.pt" value="${esc(location.protocol.startsWith('http') && !P.isNative ? location.origin : '')}"></label>
      <label class="field"><span>Email</span><input type="email" name="email" required autocomplete="username"></label>
      <label class="field"><span>Password mestra</span><input type="password" name="pw" required autocomplete="current-password"></label>
      <div class="error"></div>
      <button class="btn primary block">Entrar e descarregar cofre</button>
    </form>`}
  </div></div>`;
  app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => renderSetup(b.dataset.tab)));
  const fc = $('#f-create');
  if (fc) {
    fc.pw.addEventListener('input', () => { $('#meter').innerHTML = strengthMeter(fc.pw.value); });
    fc.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = fc.querySelector('.error');
      if (fc.pw.value.length < 8) return (err.textContent = 'Use pelo menos 8 caracteres (recomendado: 14+).');
      if (fc.pw.value !== fc.pw2.value) return (err.textContent = 'As passwords não coincidem.');
      if (fc.hint.value && fc.hint.value.toLowerCase().includes(fc.pw.value.toLowerCase())) return (err.textContent = 'A dica não pode conter a password.');
      if (strength(fc.pw.value).score < 2 && !(await confirmDlg('A password mestra é fraca. Continuar mesmo assim?'))) return;
      err.textContent = 'A criar cofre…';
      fc.querySelector('button.primary').disabled = true;
      await S.vault.create(fc.pw.value, { hint: fc.hint.value });
      await afterUnlock();
      S.view.page = 'import';
      renderMain();
      toast('Cofre criado. Importe agora as suas passwords do LastPass ou Google.');
    });
  }
  const fl = $('#f-login');
  if (fl) {
    fl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = fl.querySelector('.error');
      err.textContent = 'A ligar…';
      try {
        const rec = await loginAndDownload(fl.server.value, fl.email.value, fl.pw.value);
        await S.vault.unlock(fl.pw.value, (await storage.get(VAULT_KEY)) || rec);
        await afterUnlock();
        renderMain();
      } catch (ex) {
        err.textContent = ex.message;
      }
    });
  }
}

async function renderLock() {
  const rec = await storage.get(VAULT_KEY);
  const bio = S.settings.biometric && (await P.biometricAvailable());
  app.innerHTML = `<div class="center-screen"><div class="card stack">
    <div class="logo"><img src="icons/icon.svg" alt="">ClarityPass</div>
    <p class="muted">${icon('lock')} O cofre está bloqueado.</p>
    <form id="f-unlock" class="stack">
      <label class="field"><span>Password mestra</span><div class="input-group"><input type="password" name="pw" autocomplete="current-password" required autofocus><button type="button" class="btn icon" data-act="toggle-input">${icon('eye')}</button></div></label>
      <div class="error"></div>
      <button class="btn primary block">${icon('unlock')} Desbloquear</button>
      ${bio ? `<button type="button" class="btn block" id="bio">${icon('finger')} Usar biometria</button>` : ''}
      <div class="row small">${rec?.hint ? `<button type="button" class="btn ghost" id="hint">Mostrar dica</button>` : ''}<span class="spacer"></span><button type="button" class="btn ghost danger" id="forgot">Esqueci-me</button></div>
    </form></div></div>`;
  const f = $('#f-unlock');
  f.pw.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = f.querySelector('.error');
    err.textContent = 'A desbloquear…';
    try {
      await S.vault.unlock(f.pw.value);
      await afterUnlock();
      renderMain();
    } catch (ex) {
      err.textContent = ex.message;
      f.pw.select();
    }
  });
  $('#hint')?.addEventListener('click', () => toast(`Dica: ${rec.hint}`));
  $('#forgot').addEventListener('click', async () => {
    if (await confirmDlg('Por segurança, a password mestra não pode ser recuperada. Pode apagar este cofre local e começar de novo (ou voltar a entrar com a conta de sincronização). Apagar o cofre deste dispositivo?', { ok: 'Apagar cofre', danger: true })) {
      await S.vault.destroy();
      await P.biometricDisable();
      renderSetup();
    }
  });
  const doBio = async () => {
    try {
      const key = await P.biometricUnlock();
      await S.vault.unlockWithKey(key);
      await afterUnlock();
      renderMain();
    } catch (ex) {
      toast('Biometria cancelada ou indisponível.');
    }
  };
  $('#bio')?.addEventListener('click', doBio);
  if (bio) doBio();
}

async function afterUnlock() {
  S.lastActivity = Date.now();
  S.verified.clear();
  S.revealed.clear();
  S.genHistory = S.vault.data.genHistory || [];
  if (P.isExtension) {
    await session.set('vaultKey', S.vault.exportKey());
    P.sendBackground({ type: 'unlocked', autoLock: S.settings.autoLock }).catch(() => {});
    S.tab = await P.activeTab();
  }
  if (P.autofillSupported) {
    await importAndroidPending();
    if (S.settings.androidAutofill) P.autofillSetEntries(S.vault.items);
  }
  runSync(true);
}

/** Logins guardados pelo serviço de preenchimento do Android enquanto a app estava fechada. */
async function importAndroidPending() {
  const pend = await P.autofillTakePending();
  if (!pend.length) return;
  let added = 0;
  for (const p of pend) {
    const same = S.vault.items.find((i) => i.type === 'login' && !i.deleted && i.fields.username === p.username && (i.fields.urls || []).includes(p.url));
    if (same) {
      if (same.fields.password !== p.password) { const c = structuredClone(same); c.fields.password = p.password; await S.vault.upsertItem(c); added++; }
    } else {
      await S.vault.upsertItem(newItem('login', { name: p.name, fields: { username: p.username, password: p.password, urls: [p.url], totp: '' } }));
      added++;
    }
  }
  if (added) toast(`${added} login(s) guardado(s) a partir de outras apps.`);
}

async function lock() {
  S.vault.lock();
  S.view = { ...S.view, selected: null, mode: 'view', draft: null, showDetail: false, sidebarOpen: false };
  document.getElementById('modal-root').innerHTML = '';
  if (P.isExtension) {
    await session.remove('vaultKey');
    P.sendBackground({ type: 'locked' }).catch(() => {});
  }
  renderLock();
}

// ---------- Sincronização ----------
let syncTimer;
async function runSync(quiet = false) {
  const cfg = await getSyncConfig();
  if (!cfg.server || !S.vault.unlocked || S.syncing) return;
  S.syncing = true;
  try {
    await syncNow(S.vault);
    if (!quiet) toast('Sincronizado.');
  } catch (e) {
    if (!quiet || e.status === 401) toast(`Sincronização: ${e.message}`);
  } finally {
    S.syncing = false;
  }
  if (S.vault.unlocked) rerender();
}
S.vault.onChange(() => {
  if (P.autofillSupported && S.vault.unlocked && S.settings.androidAutofill) {
    clearTimeout(S.afTimer);
    S.afTimer = setTimeout(() => S.vault.unlocked && P.autofillSetEntries(S.vault.items), 1000);
  }
  if (S.syncing || !S.vault.unlocked) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => runSync(true), 3000);
});

// ---------- Filtros ----------
function visibleItems() {
  const { section, query } = S.view;
  let items = S.vault.items.filter((i) => (section === 'trash' ? i.deleted : !i.deleted));
  if (section === 'fav') items = items.filter((i) => i.favorite);
  else if (TYPES[section]) items = items.filter((i) => i.type === section);
  else if (section.startsWith('folder:')) items = items.filter((i) => i.folder === section.slice(7));
  else if (section === 'nofolder') items = items.filter((i) => !i.folder);
  const q = query.trim().toLowerCase();
  if (q) {
    items = items.filter((i) => [i.name, i.notes, i.fields.username, ...(i.fields.urls || []), i.fields.email, i.fields.cardholder, i.fields.firstName, i.fields.lastName,
      ...(i.customFields || []).filter((c) => !c.hidden).map((c) => c.value)].some((v) => v && String(v).toLowerCase().includes(q)));
  }
  const sort = S.settings.sort;
  items.sort((a, b) => (sort === 'updated' ? b.updated - a.updated : sort === 'used' ? (b.lastUsed || 0) - (a.lastUsed || 0) : (a.name || '').localeCompare(b.name || '', 'pt', { sensitivity: 'base' })));
  return items;
}

// ---------- Ecrã principal ----------
function navItem(section, label, ic, count) {
  const on = !S.view.page && S.view.section === section;
  return `<button class="nav-item ${on ? 'on' : ''}" data-act="section" data-v="${esc(section)}">${icon(ic)}<span>${esc(label)}</span>${count != null ? `<span class="count">${count}</span>` : ''}</button>`;
}
function pageItem(page, label, ic) {
  return `<button class="nav-item ${S.view.page === page ? 'on' : ''}" data-act="page" data-v="${page}">${icon(ic)}<span>${label}</span></button>`;
}

function sidebarHtml() {
  const live = S.vault.items.filter((i) => !i.deleted);
  const cnt = (f) => live.filter(f).length;
  return `<div class="logo"><img src="icons/icon.svg" alt="">ClarityPass</div>
    ${navItem('all', 'Todos os itens', 'grid', live.length)}
    ${navItem('fav', 'Favoritos', 'star', cnt((i) => i.favorite))}
    <div class="nav-title">Tipos</div>
    ${Object.entries(TYPES).map(([k, t]) => navItem(k, t.plural, t.icon, cnt((i) => i.type === k))).join('')}
    <div class="nav-title"><span>Pastas</span><span class="spacer"></span><button class="btn icon" style="min-height:24px;min-width:24px;padding:2px" data-act="new-folder" title="Nova pasta">${icon('plus')}</button></div>
    ${S.vault.folders.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt')).map((f) => navItem(`folder:${f.id}`, f.name, 'folder', cnt((i) => i.folder === f.id))).join('')}
    ${navItem('nofolder', 'Sem pasta', 'folder', cnt((i) => !i.folder))}
    ${navItem('trash', 'Lixo', 'trash', S.vault.items.filter((i) => i.deleted).length)}
    <div class="nav-title">Ferramentas</div>
    ${pageItem('generator', 'Gerador de passwords', 'dice')}
    ${pageItem('health', 'Saúde das passwords', 'shield')}
    ${pageItem('import', 'Importar', 'upload')}
    ${pageItem('export', 'Exportar / Backup', 'download')}
    ${pageItem('settings', 'Definições', 'settings')}
    <div class="spacer"></div>
    <button class="nav-item" data-act="lock">${icon('lock')}<span>Bloquear</span></button>`;
}

function sectionTitle() {
  const v = S.view;
  if (v.page) return { generator: 'Gerador', health: 'Saúde das passwords', import: 'Importar', export: 'Exportar', settings: 'Definições' }[v.page];
  if (v.section === 'all') return 'Todos os itens';
  if (v.section === 'fav') return 'Favoritos';
  if (v.section === 'trash') return 'Lixo';
  if (v.section === 'nofolder') return 'Sem pasta';
  if (TYPES[v.section]) return TYPES[v.section].plural;
  return S.vault.folders.find((f) => `folder:${f.id}` === v.section)?.name || 'Pasta';
}

function renderMain() {
  if (!S.vault.unlocked) return renderLock();
  const v = S.view;
  const narrow = document.body.classList.contains('narrow') || document.body.classList.contains('ext');
  const backBtn = (v.showDetail || v.page) && narrow;
  app.innerHTML = `<div class="shell ${v.showDetail ? 'show-detail' : ''}">
    <div class="topbar">
      ${backBtn ? `<button class="btn icon" data-act="back" aria-label="Voltar">${icon('back')}</button>` : `<button class="btn icon" data-act="menu" aria-label="Menu">${icon('menu')}</button>`}
      <b class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sectionTitle())}</b>
      ${P.isPopup ? `<button class="btn icon" data-act="page" data-v="generator" title="Gerador">${icon('dice')}</button><button class="btn icon" data-act="open-tab" title="Abrir em separador">${icon('external')}</button>` : ''}
      <button class="btn icon" data-act="sync" title="Sincronizar">${icon('refresh')}</button>
      <button class="btn icon" data-act="lock" title="Bloquear">${icon('lock')}</button>
    </div>
    <aside class="sidebar ${v.sidebarOpen ? 'open' : ''}">${sidebarHtml()}</aside>
    ${v.sidebarOpen ? '<div class="backdrop" data-act="menu"></div>' : ''}
    ${v.page ? `<main class="page"><div class="page-inner" id="page"></div></main>` : `
    <section class="list-pane">
      <div class="list-head">
        <div class="search">${icon('search')}<input type="search" id="q" placeholder="Pesquisar no cofre…" value="${esc(v.query)}" autocomplete="off"></div>
        <select id="sort" title="Ordenar" style="width:auto">
          <option value="name" ${S.settings.sort === 'name' ? 'selected' : ''}>A–Z</option>
          <option value="updated" ${S.settings.sort === 'updated' ? 'selected' : ''}>Recentes</option>
          <option value="used" ${S.settings.sort === 'used' ? 'selected' : ''}>Mais usados</option>
        </select>
        ${narrow ? '' : `<button class="btn primary icon" style="color:var(--accent-text);background:var(--accent)" data-act="new" title="Novo item (Ctrl+N)">${icon('plus')}</button>`}
      </div>
      <div class="list" id="list"></div>
    </section>
    <main class="detail" id="detail"></main>`}
  </div>
  ${!v.page && !v.showDetail && v.section !== 'trash' ? `<button class="fab" data-act="new" aria-label="Novo item">${icon('plus')}</button>` : ''}`;
  if (v.page) renderPage();
  else {
    renderList();
    renderDetail();
    const q = $('#q');
    q.addEventListener('input', () => { S.view.query = q.value; renderList(); });
    $('#sort').addEventListener('change', async (e) => { S.settings.sort = e.target.value; await saveSettings(); renderList(); });
    if (!narrow || P.isPopup) setTimeout(() => !v.showDetail && document.activeElement === document.body && q.focus(), 0);
  }
}

function rerender() {
  if (!S.vault.unlocked) return;
  if (S.view.mode === 'edit') { const s = $('.sidebar'); if (s) s.innerHTML = sidebarHtml(); return; }
  if (S.view.page) renderMain();
  else {
    const s = $('.sidebar');
    if (!s) return renderMain();
    s.innerHTML = sidebarHtml();
    renderList();
    renderDetail();
  }
}

function listItemHtml(it, fillable = false) {
  return `<div class="list-item ${S.view.selected === it.id ? 'on' : ''}" data-act="select" data-id="${it.id}">
    ${avatar(it)}
    <div class="grow"><div class="title">${esc(it.name || 'Sem nome')} ${it.favorite ? `<span style="color:var(--warn)">★</span>` : ''}</div><div class="sub">${esc(subtitle(it))}</div></div>
    ${fillable ? `<button class="btn" data-act="fill" data-id="${it.id}">${icon('fill')} Preencher</button>` : it.type === 'login' && !it.deleted ? `
      <button class="btn icon" data-act="copy-user" data-id="${it.id}" title="Copiar utilizador">${icon('user')}</button>
      <button class="btn icon" data-act="copy-pass" data-id="${it.id}" title="Copiar password">${icon('copy')}</button>` : ''}
  </div>`;
}

function renderList() {
  const list = $('#list');
  if (!list) return;
  const items = visibleItems();
  let html = '';
  if (P.isExtension && S.tab?.url && /^https?:/.test(S.tab.url) && S.view.section === 'all' && !S.view.query) {
    const matches = S.vault.items.filter((i) => matchesUrl(i, S.tab.url));
    html += `<div class="site-match"><div class="section-label">Neste site · ${esc(hostOf(S.tab.url))}</div>
      ${matches.length ? matches.map((m) => listItemHtml(m, true)).join('') : `<div class="small muted" style="padding:6px 10px 10px">Sem logins guardados para este site. <a href="#" data-act="new-for-site">Adicionar</a></div>`}</div>`;
  }
  if (S.view.section === 'trash' && items.length) {
    html += `<div class="row" style="padding:6px 8px"><span class="small muted grow">Os itens no lixo podem ser restaurados.</span><button class="btn danger" data-act="empty-trash">${icon('trash')} Esvaziar</button></div>`;
  }
  html += items.length ? items.map((i) => listItemHtml(i)).join('') : `<div class="empty">${S.view.query ? 'Nenhum resultado.' : S.view.section === 'trash' ? 'O lixo está vazio.' : `O cofre está vazio.<br><br><button class="btn primary" data-act="page" data-v="import">${icon('upload')} Importar passwords</button>`}</div>`;
  list.innerHTML = html;
}

// ---------- Detalhe ----------
function kv(label, value, { secret = false, copyable = true, id = '', key = '', link = false, mono = false, extra = '' } = {}) {
  if (value == null || value === '') return '';
  const rkey = `${id}:${key}`;
  const shown = !secret || S.revealed.has(rkey);
  return `<div class="kv"><div class="grow"><div class="k">${esc(label)}</div>
    <div class="v ${secret || mono ? 'mono' : ''}">${shown ? (secret ? colorize(String(value)) : link ? `<a href="#" data-act="open-url" data-v="${esc(value)}">${esc(value)}</a>` : esc(value)) : '••••••••••••'}</div>${extra}</div>
    <div class="actions">
      ${secret ? `<button class="btn icon" data-act="reveal" data-v="${esc(rkey)}" title="${shown ? 'Ocultar' : 'Mostrar'}">${icon(shown ? 'eyeOff' : 'eye')}</button>` : ''}
      ${link ? `<button class="btn icon" data-act="open-url" data-v="${esc(value)}" title="Abrir">${icon('external')}</button>` : ''}
      ${copyable ? `<button class="btn icon" data-act="copy-field" data-id="${id}" data-key="${esc(key)}" title="Copiar">${icon('copy')}</button>` : ''}
    </div></div>`;
}

function fieldValue(it, key) {
  if (key.startsWith('custom:')) return it.customFields[+key.slice(7)]?.value;
  if (key.startsWith('url:')) return it.fields.urls[+key.slice(4)];
  if (key === 'notes') return it.notes;
  if (key.startsWith('hist:')) return it.history[+key.slice(5)]?.password;
  return it.fields[key];
}

function renderDetail() {
  const d = $('#detail');
  if (!d) return;
  const v = S.view;
  if (v.mode === 'edit' && v.draft) return renderEditor(d);
  const it = v.selected && S.vault.getItem(v.selected);
  if (!it) {
    d.innerHTML = `<div class="empty" style="margin-top:12vh">${icon('lock', 'ring')}<p>Selecione um item ou crie um novo.</p>
      <p class="small">Atalhos: <b>Ctrl+F</b> pesquisar · <b>Ctrl+N</b> novo · <b>Ctrl+L</b> bloquear</p></div>`;
    return;
  }
  if (it.reprompt && !S.verified.has(it.id)) {
    d.innerHTML = `<div class="empty" style="margin-top:10vh">${icon('lock', 'ring')}<p>Este item está protegido com a password mestra.</p><button class="btn primary" data-act="verify" data-id="${it.id}">Desbloquear item</button></div>`;
    return;
  }
  const f = it.fields;
  const folder = S.vault.folders.find((x) => x.id === it.folder);
  let body = '';
  if (it.type === 'login') {
    const st = strength(f.password || '');
    const breach = S.breach.get(it.id);
    body += `<div class="box">
      ${kv('Utilizador', f.username, { id: it.id, key: 'username' })}
      ${kv('Password', f.password, { id: it.id, key: 'password', secret: true, extra: f.password ? `<div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><span class="pill ${st.score < 2 ? 'bad' : st.score < 3 ? 'warn' : 'good'}">${esc(st.label)}</span>${breach ? `<span class="pill bad">${icon('alert')} Exposta em ${breach.toLocaleString('pt-PT')} fugas</span>` : ''}</div>` : '' })}
      ${f.totp ? `<div class="kv"><div class="grow"><div class="k">Código 2FA (TOTP)</div><div class="row"><span class="totp" data-totp="${it.id}">······</span><span class="small muted" data-totp-left="${it.id}"></span></div></div>
        <div class="actions"><button class="btn icon" data-act="copy-totp" data-id="${it.id}" title="Copiar código">${icon('copy')}</button></div></div>` : ''}
      ${(f.urls || []).filter(Boolean).map((u, i) => kv(i ? `Site ${i + 1}` : 'Site', u, { id: it.id, key: `url:${i}`, link: true })).join('')}
    </div>`;
  } else if (it.type === 'card') {
    body += `<div class="box">${CARD_FIELDS.map(([k, l, s]) => kv(l, f[k], { id: it.id, key: k, secret: s === 'secret', mono: k === 'number' })).join('')}</div>`;
  } else if (it.type === 'identity') {
    body += `<div class="box">${IDENTITY_FIELDS.map(([k, l, s]) => kv(l, f[k], { id: it.id, key: k, secret: s === 'secret' })).join('')}</div>`;
  }
  if ((it.customFields || []).length) {
    body += `<div class="box"><div class="box-title">Campos personalizados</div>${it.customFields.map((c, i) => kv(c.name || 'Campo', c.value, { id: it.id, key: `custom:${i}`, secret: c.hidden })).join('')}</div>`;
  }
  if (it.notes) body += `<div class="box"><div class="box-title">Notas</div>${kv('', it.notes, { id: it.id, key: 'notes', secret: it.type === 'note' ? false : false })}</div>`;
  if ((it.attachments || []).length) {
    body += `<div class="box"><div class="box-title">Anexos</div>${it.attachments.map((a) => `<div class="kv"><div class="grow">${icon('paperclip')} ${esc(a.name)} <span class="small muted">${(a.size / 1024).toFixed(0)} KB</span></div><div class="actions"><button class="btn icon" data-act="download-att" data-id="${it.id}" data-v="${a.id}" title="Transferir">${icon('download')}</button></div></div>`).join('')}</div>`;
  }
  if ((it.history || []).length) {
    body += `<details class="box"><summary class="box-title" style="cursor:pointer;padding-bottom:14px">${icon('history')} Histórico de passwords (${it.history.length})</summary>
      ${it.history.map((h, i) => kv(fmtDate(h.date), h.password, { id: it.id, key: `hist:${i}`, secret: true })).join('')}</details>`;
  }
  body += `<p class="small muted" style="margin-top:14px">${folder ? `${icon('folder')} ${esc(folder.name)} · ` : ''}Criado: ${fmtDate(it.created)} · Alterado: ${fmtDate(it.updated)}${it.lastUsed ? ` · Usado: ${fmtDate(it.lastUsed)}` : ''}</p>`;
  const actions = it.deleted
    ? `<button class="btn primary" data-act="restore" data-id="${it.id}">Restaurar</button><button class="btn danger" data-act="purge" data-id="${it.id}">${icon('trash')} Eliminar definitivamente</button>`
    : `<button class="btn primary" data-act="edit" data-id="${it.id}">${icon('edit')} Editar</button>
       <button class="btn" data-act="fav" data-id="${it.id}">${icon('star')} ${it.favorite ? 'Remover dos favoritos' : 'Favorito'}</button>
       <button class="btn" data-act="clone" data-id="${it.id}">${icon('copy')} Duplicar</button>
       ${P.isExtension && it.type === 'login' && S.tab ? `<button class="btn" data-act="fill" data-id="${it.id}">${icon('fill')} Preencher</button>` : ''}
       <span class="spacer"></span><button class="btn danger" data-act="trash" data-id="${it.id}">${icon('trash')} Lixo</button>`;
  d.innerHTML = `<div class="detail-inner">
    <div class="detail-head">${avatar(it, true)}<div class="grow"><h2>${esc(it.name || 'Sem nome')}</h2><div class="muted small">${TYPES[it.type].label}${it.reprompt ? ' · protegido' : ''}</div></div></div>
    ${body}<div class="toolbar">${actions}</div></div>`;
  updateTotp();
}

async function updateTotp() {
  for (const el of document.querySelectorAll('[data-totp]')) {
    const it = S.vault.getItem(el.dataset.totp);
    if (!it?.fields.totp) continue;
    try {
      const r = await totpCode(it.fields.totp);
      el.textContent = `${r.code.slice(0, Math.ceil(r.code.length / 2))} ${r.code.slice(Math.ceil(r.code.length / 2))}`;
      const left = document.querySelector(`[data-totp-left="${it.id}"]`);
      if (left) left.textContent = `${r.remaining}s`;
    } catch {
      el.textContent = 'segredo inválido';
    }
  }
}
setInterval(() => S.vault.unlocked && updateTotp(), 1000);

// ---------- Editor ----------
function renderEditor(d) {
  const it = S.view.draft;
  const f = it.fields;
  const input = (path, label, val, { type = 'text', secret = false, cls = '', placeholder = '', gen = false, list = '' } = {}) => `
    <label class="field ${cls}"><span>${esc(label)}</span>
    ${secret || gen ? `<div class="input-group"><input type="${secret ? 'password' : type}" data-f="${path}" value="${esc(val)}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false" class="${secret ? 'mono' : ''}">
      ${secret ? `<button type="button" class="btn icon" data-act="toggle-input" title="Mostrar">${icon('eye')}</button>` : ''}
      ${gen ? `<button type="button" class="btn icon" data-act="gen-into" data-v="${path}" title="Gerar password">${icon('dice')}</button>` : ''}</div>`
    : `<input type="${type}" data-f="${path}" value="${esc(val)}" placeholder="${esc(placeholder)}" autocomplete="off" ${list ? `list="${list}"` : ''}>`}</label>`;
  let fields = '';
  if (it.type === 'login') {
    fields = `${input('fields.username', 'Utilizador / email', f.username, { cls: 'full' })}
      ${input('fields.password', 'Password', f.password, { secret: true, gen: true, cls: 'full' })}
      <div class="full" id="ed-meter">${strengthMeter(f.password)}</div>
      ${(f.urls || ['']).map((u, i) => `<div class="full row"><div class="grow">${input(`fields.urls.${i}`, i ? `Site ${i + 1}` : 'Site (URL)', u, { type: 'url', placeholder: 'https://' })}</div>
        ${i ? `<button type="button" class="btn icon" style="margin-top:18px" data-act="rm-url" data-v="${i}">${icon('x')}</button>` : ''}</div>`).join('')}
      <div class="full"><button type="button" class="btn ghost" data-act="add-url">${icon('plus')} Adicionar site</button></div>
      ${input('fields.totp', 'Chave 2FA (TOTP) — segredo ou otpauth://', f.totp, { cls: 'full', placeholder: 'JBSWY3DPEHPK3PXP' })}`;
  } else if (it.type === 'card') {
    fields = CARD_FIELDS.map(([k, l, s]) => input(`fields.${k}`, l, f[k], { secret: s === 'secret' && k !== 'number', type: /exp/.test(k) ? 'text' : 'text', placeholder: k === 'expMonth' ? 'MM' : k === 'expYear' ? 'AAAA' : '' })).join('');
  } else if (it.type === 'identity') {
    fields = IDENTITY_FIELDS.map(([k, l]) => input(`fields.${k}`, l, f[k], { type: k === 'email' ? 'email' : k === 'birthDate' ? 'date' : 'text' })).join('');
  }
  const folderOpts = S.vault.folders.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt')).map((fo) => `<option value="${fo.id}" ${fo.id === it.folder ? 'selected' : ''}>${esc(fo.name)}</option>`).join('');
  d.innerHTML = `<div class="detail-inner"><form id="editor" class="stack" autocomplete="off">
    <div class="detail-head">${avatar(it, true)}<div class="grow"><h2>${S.vault.getItem(it.id) ? 'Editar' : 'Novo'} ${TYPES[it.type].label.toLowerCase()}</h2></div></div>
    ${!S.vault.getItem(it.id) ? `<div class="tabs">${Object.entries(TYPES).map(([k, t]) => `<button type="button" data-act="draft-type" data-v="${k}" class="${it.type === k ? 'on' : ''}">${t.label}</button>`).join('')}</div>` : ''}
    <div class="box" style="padding:16px"><div class="form-grid">
      ${input('name', 'Nome', it.name, { cls: 'full', placeholder: it.type === 'login' ? 'Ex.: Gmail' : '' })}
      ${fields}
    </div></div>
    <div class="box" style="padding:16px"><div class="stack">
      <label class="field"><span>Notas</span><textarea data-f="notes" rows="${it.type === 'note' ? 10 : 4}">${esc(it.notes)}</textarea></label>
      <div><div class="row"><b class="grow small">Campos personalizados</b><button type="button" class="btn ghost" data-act="add-custom">${icon('plus')} Adicionar</button></div>
        ${(it.customFields || []).map((c, i) => `<div class="row" style="margin-top:8px"><input type="text" data-f="customFields.${i}.name" value="${esc(c.name)}" placeholder="Nome" style="max-width:38%">
          <input type="${c.hidden ? 'password' : 'text'}" data-f="customFields.${i}.value" value="${esc(c.value)}" placeholder="Valor">
          <button type="button" class="btn icon" data-act="custom-hide" data-v="${i}" title="${c.hidden ? 'Campo oculto' : 'Campo visível'}">${icon(c.hidden ? 'eyeOff' : 'eye')}</button>
          <button type="button" class="btn icon" data-act="rm-custom" data-v="${i}" title="Remover">${icon('x')}</button></div>`).join('')}</div>
      <div><div class="row"><b class="grow small">Anexos (máx. 2 MB cada)</b><label class="btn ghost">${icon('paperclip')} Adicionar<input type="file" id="att" class="hidden" multiple></label></div>
        ${(it.attachments || []).map((a) => `<div class="row" style="margin-top:6px"><span class="grow small">${icon('paperclip')} ${esc(a.name)} (${(a.size / 1024).toFixed(0)} KB)</span><button type="button" class="btn icon" data-act="rm-att" data-v="${a.id}">${icon('x')}</button></div>`).join('')}</div>
      <div class="form-grid">
        <label class="field"><span>Pasta</span><select data-f="folder"><option value="">— Sem pasta —</option>${folderOpts}<option value="__new">+ Nova pasta…</option></select></label>
        <div class="stack" style="padding-top:20px">
          <label class="check"><input type="checkbox" data-f="favorite" ${it.favorite ? 'checked' : ''}> Favorito</label>
          <label class="check"><input type="checkbox" data-f="reprompt" ${it.reprompt ? 'checked' : ''}> Pedir password mestra para ver</label>
        </div>
      </div>
    </div></div>
    <div class="toolbar"><button class="btn primary">${icon('check')} Guardar</button><button type="button" class="btn" data-act="cancel-edit">Cancelar</button></div>
  </form></div>`;
  const form = $('#editor');
  form.addEventListener('input', onDraftInput);
  form.addEventListener('change', onDraftInput);
  form.addEventListener('submit', async (e) => { e.preventDefault(); await saveDraft(); });
  $('#att').addEventListener('change', async (e) => {
    for (const file of e.target.files) {
      if (file.size > 2 * 1024 * 1024) { toast(`${file.name}: excede 2 MB.`); continue; }
      const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(file); });
      (S.view.draft.attachments ||= []).push({ id: crypto.randomUUID?.() || String(Date.now()), name: file.name, type: file.type, size: file.size, data });
    }
    renderDetail();
  });
  form.querySelector('[data-f="name"]').focus();
}

async function onDraftInput(e) {
  const path = e.target.dataset.f;
  if (!path) return;
  const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (path === 'folder' && val === '__new') {
    const name = await promptDlg('Nova pasta', { label: 'Nome da pasta', ok: 'Criar' });
    if (name?.trim()) {
      const fo = await S.vault.addFolder(name);
      S.view.draft.folder = fo.id;
    }
    return renderDetail();
  }
  const parts = path.split('.');
  let o = S.view.draft;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts.at(-1)] = val;
  if (path === 'fields.password') $('#ed-meter').innerHTML = strengthMeter(val);
  if (path === 'fields.number' && !S.view.draft.fields.brand) {
    const b = cardBrand(val);
    if (b) { S.view.draft.fields.brand = b; const el = $('[data-f="fields.brand"]'); if (el) el.value = b; }
  }
  if (path === 'fields.urls.0' && !S.view.draft.name && e.type === 'change') {
    const h = hostOf(val);
    if (h) { S.view.draft.name = h; $('[data-f="name"]').value = h; }
  }
}

async function saveDraft() {
  const d = S.view.draft;
  if (!d.name.trim()) {
    if (d.type === 'login') d.name = hostOf(d.fields.urls?.[0]) || d.fields.username;
    if (!d.name?.trim()) return toast('Indique um nome.');
  }
  if (d.type === 'login') {
    d.fields.urls = d.fields.urls.map((u) => u.trim()).filter(Boolean);
    if (!d.fields.urls.length) d.fields.urls = [''];
    if (d.fields.totp) {
      try { await totpCode(d.fields.totp); } catch { return toast('Chave 2FA inválida.'); }
    }
  }
  d.customFields = (d.customFields || []).filter((c) => c.name || c.value);
  const saved = await S.vault.upsertItem(structuredClone(d));
  S.view.mode = 'view';
  S.view.draft = null;
  S.view.selected = saved.id;
  S.verified.add(saved.id);
  toast('Guardado.');
  rerender();
}

function startNew(type = null, patch = {}) {
  const t = type || (TYPES[S.view.section] ? S.view.section : 'login');
  const folder = S.view.section.startsWith('folder:') ? S.view.section.slice(7) : '';
  S.view.draft = newItem(t, { folder, favorite: S.view.section === 'fav', ...patch });
  S.view.mode = 'edit';
  S.view.selected = null;
  S.view.showDetail = true;
  S.view.page = null;
  renderMain();
}

// ---------- Páginas ----------
function renderPage() {
  const el = $('#page');
  ({ generator: pageGenerator, health: pageHealth, import: pageImport, export: pageExport, settings: pageSettings }[S.view.page])(el);
}

function pageGenerator(el) {
  const g = S.settings.gen;
  if (!S.genOut) S.genOut = generatePassword(g);
  const st = strength(S.genOut);
  el.innerHTML = `<h1>Gerador de passwords</h1><p class="muted">Passwords aleatórias criadas localmente com gerador criptográfico.</p>
    <div class="box"><div class="gen-output" id="gen-out">${colorize(S.genOut)}</div>
      <div style="padding:0 16px 14px">${strengthMeter(S.genOut)}</div>
      <div class="row" style="padding:0 16px 16px;justify-content:center;flex-wrap:wrap">
        <button class="btn primary" data-act="gen-copy">${icon('copy')} Copiar</button>
        <button class="btn" data-act="gen-new">${icon('refresh')} Gerar outra</button>
        ${P.isExtension && S.tab ? `<button class="btn" data-act="gen-fill">${icon('fill')} Preencher no site</button>` : ''}
        <button class="btn" data-act="gen-save">${icon('plus')} Guardar como login</button>
      </div></div>
    <div class="box" style="padding:16px;margin-top:14px"><div class="stack" id="gen-opts">
      <div class="tabs">${[['password', 'Password'], ['passphrase', 'Frase-passe'], ['pin', 'PIN']].map(([k, l]) => `<button data-act="gen-mode" data-v="${k}" class="${g.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${g.mode === 'password' ? `
        <label class="field"><span>Comprimento: <b id="len-v">${g.length}</b></span><input type="range" min="6" max="100" value="${g.length}" data-g="length"></label>
        <div class="form-grid">
          <label class="check"><input type="checkbox" data-g="upper" ${g.upper ? 'checked' : ''}> Maiúsculas (A-Z)</label>
          <label class="check"><input type="checkbox" data-g="lower" ${g.lower ? 'checked' : ''}> Minúsculas (a-z)</label>
          <label class="check"><input type="checkbox" data-g="digits" ${g.digits ? 'checked' : ''}> Números (0-9)</label>
          <label class="check"><input type="checkbox" data-g="symbols" ${g.symbols ? 'checked' : ''}> Símbolos (!@#$…)</label>
          <label class="check"><input type="checkbox" data-g="avoidAmbiguous" ${g.avoidAmbiguous ? 'checked' : ''}> Evitar ambíguos (l, 1, O, 0)</label>
        </div>
        <div class="form-grid">
          <label class="field"><span>Mínimo de números</span><input type="number" min="0" max="10" value="${g.minDigits}" data-g="minDigits"></label>
          <label class="field"><span>Mínimo de símbolos</span><input type="number" min="0" max="10" value="${g.minSymbols}" data-g="minSymbols"></label>
        </div>` : g.mode === 'passphrase' ? `
        <label class="field"><span>Número de palavras: <b id="len-v">${g.words}</b></span><input type="range" min="3" max="12" value="${g.words}" data-g="words"></label>
        <div class="form-grid">
          <label class="field"><span>Separador</span><input type="text" maxlength="3" value="${esc(g.separator)}" data-g="separator"></label>
          <div class="stack" style="padding-top:20px"><label class="check"><input type="checkbox" data-g="capitalize" ${g.capitalize ? 'checked' : ''}> Maiúscula inicial</label>
          <label class="check"><input type="checkbox" data-g="includeNumber" ${g.includeNumber ? 'checked' : ''}> Incluir número</label></div>
        </div>` : `
        <label class="field"><span>Dígitos: <b id="len-v">${g.pinLength}</b></span><input type="range" min="4" max="12" value="${g.pinLength}" data-g="pinLength"></label>`}
    </div></div>
    <h3>Histórico do gerador</h3>
    <div class="box">${S.genHistory.length ? S.genHistory.slice(0, 15).map((h, i) => `<div class="kv"><div class="grow"><div class="v mono">${colorize(h.p)}</div><div class="k">${fmtDate(h.t)}</div></div><div class="actions"><button class="btn icon" data-act="gen-hist-copy" data-v="${i}">${icon('copy')}</button></div></div>`).join('') : '<div class="kv muted">Ainda não copiou nenhuma password gerada.</div>'}</div>
    ${S.genHistory.length ? `<div class="toolbar"><button class="btn danger" data-act="gen-hist-clear">Limpar histórico</button></div>` : ''}`;
  el.querySelector('#gen-opts').addEventListener('input', async (e) => {
    const k = e.target.dataset.g;
    if (!k) return;
    g[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' || e.target.type === 'number' ? +e.target.value : e.target.value;
    if (e.target.type === 'range') $('#len-v').textContent = e.target.value;
    S.genOut = generatePassword(g);
    $('#gen-out').innerHTML = colorize(S.genOut);
    el.querySelector('.meter').parentElement.innerHTML = strengthMeter(S.genOut);
    clearTimeout(pageGenerator.t);
    pageGenerator.t = setTimeout(saveSettings, 400);
  });
  void st;
}

async function recordGenerated(p) {
  if (S.genHistory[0]?.p === p) return;
  S.genHistory.unshift({ p, t: Date.now() });
  S.genHistory = S.genHistory.slice(0, 50);
  S.vault.data.genHistory = S.genHistory;
  await S.vault.save({ silent: true });
}

function pageHealth(el) {
  const a = audit(S.vault.items);
  const breached = S.vault.items.filter((i) => S.breach.get(i.id) > 0 && !i.deleted);
  const color = a.score >= 80 ? 'var(--ok)' : a.score >= 50 ? 'var(--warn)' : 'var(--danger)';
  const group = (title, items, cls, why) => items.length ? `<h3>${title} <span class="pill ${cls}">${items.length}</span></h3><p class="small muted">${why}</p>
    <div class="box">${items.map((i) => `<div class="list-item" data-act="goto" data-id="${i.id}">${avatar(i)}<div class="grow"><div class="title">${esc(i.name)}</div><div class="sub">${esc(subtitle(i))}</div></div><button class="btn" data-act="goto" data-id="${i.id}">Alterar</button></div>`).join('')}</div>` : '';
  el.innerHTML = `<h1>Saúde das passwords</h1><p class="muted">Análise feita localmente no seu dispositivo.</p>
    <div class="stats" style="margin-top:16px">
      <div class="box stat"><span class="muted small">Pontuação de segurança</span><span class="gauge" style="color:${color}">${a.score}%</span></div>
      <div class="box stat"><span class="muted small">Logins</span><b>${a.total}</b></div>
      <div class="box stat"><span class="muted small">Fracas</span><b style="color:var(--danger)">${a.weak.length}</b></div>
      <div class="box stat"><span class="muted small">Reutilizadas</span><b style="color:var(--warn)">${a.reused.length}</b></div>
      <div class="box stat"><span class="muted small">Expostas em fugas</span><b style="color:var(--danger)">${S.breachChecked ? breached.length : '?'}</b></div>
    </div>
    <div class="box" style="padding:16px;margin-top:14px"><div class="row" style="flex-wrap:wrap"><div class="grow"><b>Verificar fugas de dados</b><div class="small muted">Compara as suas passwords com +900 milhões de passwords expostas (Have I Been Pwned). Só os primeiros 5 caracteres do hash SHA-1 saem do dispositivo.</div></div>
      <button class="btn primary" data-act="check-breach" id="breach-btn">${icon('shield')} Verificar agora</button></div><div id="breach-prog" class="small muted"></div></div>
    ${group('Passwords expostas em fugas', breached, 'bad', 'Estas passwords foram publicadas em fugas de dados. Altere-as imediatamente.')}
    ${group('Passwords fracas', a.weak, 'bad', 'Curtas ou fáceis de adivinhar. Use o gerador para criar passwords fortes.')}
    ${group('Passwords reutilizadas', a.reused, 'warn', 'Se um destes sites for comprometido, os outros também ficam em risco.')}
    ${group('Sites sem HTTPS', a.insecure, 'warn', 'O endereço guardado usa http:// (ligação não cifrada).')}
    ${group('Passwords antigas (> 1 ano)', a.old, '', 'Considere alterá-las periodicamente.')}
    ${!a.weak.length && !a.reused.length && !breached.length && a.total ? `<p class="pill good" style="margin-top:16px">${icon('check')} Nenhum problema grave encontrado.</p>` : ''}`;
}

async function checkBreaches() {
  const btn = $('#breach-btn');
  const prog = $('#breach-prog');
  btn.disabled = true;
  const logins = S.vault.items.filter((i) => i.type === 'login' && !i.deleted && i.fields.password);
  const cache = new Map();
  let n = 0;
  try {
    for (const it of logins) {
      S.breach.set(it.id, await pwnedCount(it.fields.password, cache));
      prog.textContent = `A verificar… ${++n}/${logins.length}`;
    }
    S.breachChecked = true;
    renderMain();
  } catch (e) {
    prog.textContent = `Não foi possível contactar o serviço: ${e.message}`;
    btn.disabled = false;
  }
}

function pageImport(el) {
  const imp = S.imp;
  const src = SOURCES.find((s) => s.id === imp.source);
  el.innerHTML = `<h1>Importar passwords</h1><p class="muted">Transfira as suas passwords do LastPass, Google e outros gestores. O ficheiro é lido apenas no seu dispositivo.</p>
    <h3>1. Escolha a origem</h3>
    <div class="source-grid">${SOURCES.map((s) => `<button data-act="imp-source" data-v="${s.id}" class="${s.id === imp.source ? 'on' : ''}">${esc(s.name)}</button>`).join('')}</div>
    <h3>2. Exporte do ${esc(src.name)}</h3>
    <div class="box" style="padding:16px"><p style="margin:0">${esc(src.help)}</p></div>
    <h3>3. Selecione o ficheiro</h3>
    ${P.isPopup ? `<button class="btn primary block" data-act="open-tab" data-v="import">${icon('external')} Abrir num separador para escolher o ficheiro</button>` : `<label class="dropzone" id="drop">${icon('upload', 'ring')}<div><b>Clique para escolher</b> ou arraste o ficheiro para aqui</div><div class="small muted">${esc(imp.fileName || src.accept)}</div>
      <input type="file" id="imp-file" class="hidden" ${P.isNative ? '' : `accept="${src.accept},.txt"`}></label>
    <details style="margin-top:10px"><summary class="small" style="cursor:pointer">Ou cole aqui o conteúdo do ficheiro CSV</summary>
      <textarea id="imp-text" rows="6" class="mono small" style="margin-top:8px" placeholder="url,username,password,totp,extra,name,grouping,fav"></textarea>
      <div class="toolbar" style="margin-top:8px"><button class="btn" id="imp-text-go">Ler texto colado</button></div></details>`}
    <div id="imp-result" style="margin-top:14px"></div>
    <p class="small muted" style="margin-top:18px">⚠️ Depois de importar, apague o ficheiro exportado: contém as suas passwords em texto simples.</p>`;
  const handle = async (file, pasted = null) => {
    S.pickingFile = 0;
    if (!file && pasted == null) return;
    imp.fileName = file ? file.name : 'texto colado';
    const text = pasted ?? (await readTextFile(file));
    const out = $('#imp-result');
    try {
      let parsed = parseImport(text, imp.source);
      if (parsed.encrypted) {
        const pw = await promptDlg('Backup cifrado', { label: 'Password mestra do backup', type: 'password', ok: 'Abrir' });
        if (pw == null) return;
        const tmp = new Vault();
        await tmp.unlock(pw, parsed.encrypted);
        parsed = { source: 'claritypass', items: tmp.items.filter((i) => !i.deleted).map((i) => ({ ...i, _folder: tmp.folders.find((f) => f.id === i.folder)?.name || '' })) };
      }
      if (!parsed.items.length) throw new Error('O ficheiro não tem itens.');
      const { items, duplicates } = dedupe(S.vault.items, parsed.items);
      imp.parsed = items;
      const by = (t) => items.filter((i) => i.type === t).length;
      out.innerHTML = `<div class="box" style="padding:16px"><b>${items.length} itens prontos a importar</b> <span class="muted small">(formato detetado: ${esc(SOURCES.find((s) => s.id === parsed.source)?.name || parsed.source)})</span>
        <div class="small muted" style="margin:6px 0 12px">${by('login')} logins · ${by('note')} notas · ${by('card')} cartões · ${by('identity')} identidades${duplicates ? ` · ${duplicates} duplicados ignorados` : ''}</div>
        <div style="max-height:220px;overflow:auto">${items.slice(0, 200).map((i) => `<div class="list-item">${avatar(i)}<div class="grow"><div class="title">${esc(i.name)}</div><div class="sub">${esc(subtitle(i))}${i._folder ? ` · ${esc(i._folder)}` : ''}</div></div></div>`).join('')}</div>
        <div class="toolbar"><button class="btn primary" data-act="imp-go" ${items.length ? '' : 'disabled'}>${icon('check')} Importar ${items.length} itens</button></div></div>`;
    } catch (e) {
      out.innerHTML = `<div class="error">Não foi possível ler o ficheiro: ${esc(e.message)}</div>`;
    }
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('#imp-text-go')?.addEventListener('click', () => handle(null, $('#imp-text').value));
  if (P.isPopup) return;
  $('#imp-file').addEventListener('click', () => { S.pickingFile = Date.now(); });
  $('#imp-file').addEventListener('change', (e) => handle(e.target.files[0]));
  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); });
}

/** Lê ficheiros em UTF-8, UTF-16 (BOM) ou Windows-1252 (CSV gravado no Excel). */
async function readTextFile(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  const utf8 = new TextDecoder('utf-8').decode(buf);
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(buf) : utf8;
}

async function doImport() {
  const items = S.imp.parsed || [];
  for (const it of items) {
    if (it._folder) it.folder = S.vault.folderByName(it._folder).id;
    delete it._folder;
  }
  await S.vault.addItems(items);
  S.imp.parsed = null;
  S.imp.fileName = '';
  S.view.page = null;
  S.view.section = 'all';
  toast(`${items.length} itens importados com sucesso.`);
  renderMain();
}

function pageExport(el) {
  el.innerHTML = `<h1>Exportar e backup</h1><p class="muted">Leve as suas passwords consigo. Recomendamos o backup cifrado.</p>
    <div class="box" style="padding:16px"><div class="row" style="flex-wrap:wrap"><div class="grow"><b>Backup cifrado (.json)</b><div class="small muted">Cópia completa do cofre, protegida pela password mestra atual. Pode ser restaurada em Importar → Backup ClarityPass.</div></div>
      <button class="btn primary" data-act="export-enc">${icon('download')} Exportar backup</button></div></div>
    <div class="box" style="padding:16px"><div class="row" style="flex-wrap:wrap"><div class="grow"><b>CSV (texto simples)</b><div class="small muted">Compatível com LastPass, Google, Bitwarden, 1Password e outros. ⚠️ Qualquer pessoa com o ficheiro vê as suas passwords.</div></div>
      <button class="btn" data-act="export-csv">${icon('download')} Exportar CSV</button></div></div>
    <div class="box" style="padding:16px"><div class="row" style="flex-wrap:wrap"><div class="grow"><b>JSON (texto simples)</b><div class="small muted">Inclui notas, cartões, identidades, campos personalizados e anexos.</div></div>
      <button class="btn" data-act="export-json">${icon('download')} Exportar JSON</button></div></div>`;
}

async function pageSettings(el) {
  const s = S.settings;
  const sync = await getSyncConfig();
  const bioAvail = await P.biometricAvailable();
  const afStatus = await P.autofillStatus();
  const sel = (key, opts) => `<select data-s="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  el.innerHTML = `<h1>Definições</h1>
    <h3>Segurança</h3>
    <div class="box" style="padding:16px"><div class="form-grid">
      <label class="field"><span>Bloquear automaticamente após inatividade</span>${sel('autoLock', [[1, '1 minuto'], [5, '5 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [240, '4 horas'], [0, 'Nunca']])}</label>
      <label class="field"><span>Limpar área de transferência após</span>${sel('clipboardClear', [[10, '10 segundos'], [30, '30 segundos'], [60, '1 minuto'], [120, '2 minutos'], [0, 'Nunca']])}</label>
      <label class="check full"><input type="checkbox" data-s="lockOnHide" ${s.lockOnHide ? 'checked' : ''}> Bloquear ao minimizar / sair da app / bloquear o computador</label>
      ${bioAvail ? `<label class="check full"><input type="checkbox" data-s="biometric" ${s.biometric ? 'checked' : ''}> Desbloquear com impressão digital / rosto</label>` : ''}
    </div>
    <div class="toolbar"><button class="btn" data-act="change-master">${icon('key')} Alterar password mestra</button></div>
    <p class="small muted">Cifra: AES-256-GCM · Derivação: PBKDF2-SHA256 com ${S.vault.record.kdf.iterations.toLocaleString('pt-PT')} iterações.</p></div>
    ${P.isExtension ? `<h3>Extensão do browser</h3><div class="box" style="padding:16px"><div class="stack">
      <label class="check"><input type="checkbox" data-s="savePrompt" ${s.savePrompt ? 'checked' : ''}> Perguntar se quero guardar novos logins</label>
      <label class="check"><input type="checkbox" data-s="autofillOnLoad" ${s.autofillOnLoad ? 'checked' : ''}> Preencher automaticamente ao carregar a página (se houver um único login)</label>
      <p class="small muted">Atalho de teclado: <b>Ctrl+Shift+L</b> preenche o login do site atual.</p></div></div>` : ''}
    ${P.autofillSupported ? `<h3>Preenchimento automático noutras apps</h3><div class="box" style="padding:16px"><div class="stack">
      <p class="small muted" style="margin:0">Preencha logins em qualquer app e no Chrome do telemóvel, como no LastPass. Os dados só são entregues depois de impressão digital ou PIN do telemóvel.</p>
      <div class="row"><span class="grow">Estado: <b>${afStatus.enabled ? 'ativo ✓' : 'inativo'}</b></span><button class="btn primary" data-act="af-settings">${icon('settings')} ${afStatus.enabled ? 'Alterar' : 'Ativar'} nas definições do Android</button></div>
      <label class="check"><input type="checkbox" data-s="androidAutofill" ${s.androidAutofill ? 'checked' : ''}> Disponibilizar os meus logins ao preenchimento automático</label>
    </div></div>` : ''}
    <h3>Aparência</h3>
    <div class="box" style="padding:16px"><label class="field"><span>Tema</span>${sel('theme', [['auto', 'Automático (sistema)'], ['light', 'Claro'], ['dark', 'Escuro']])}</label></div>
    <h3>Sincronização entre dispositivos</h3>
    <div class="box" style="padding:16px">${sync.server ? `
      <p style="margin-top:0">${icon('cloud')} Ligado a <b>${esc(sync.server)}</b> como <b>${esc(sync.email)}</b><br><span class="small muted">Última sincronização: ${fmtDate(sync.lastSync)}</span></p>
      <div class="toolbar"><button class="btn primary" data-act="sync">${icon('refresh')} Sincronizar agora</button><button class="btn" data-act="sync-off">Desligar</button><button class="btn danger" data-act="sync-delete">Eliminar conta no servidor</button></div>` : `
      <p class="small muted" style="margin-top:0">Sincronize o cofre (sempre cifrado) entre telemóvel, computador e browser através do servidor ClarityPass (ver README para o instalar).</p>
      <form id="f-sync" class="form-grid">
        <label class="field"><span>Servidor</span><input type="url" name="server" required placeholder="https://cofre.exemplo.pt" value="${esc(location.protocol.startsWith('http') && !P.isNative ? location.origin : '')}"></label>
        <label class="field"><span>Email</span><input type="email" name="email" required></label>
        <div class="full toolbar" style="margin-top:0"><button class="btn primary">${icon('cloud')} Criar conta e sincronizar</button></div>
        <div class="full error"></div>
      </form>`}</div>
    <h3>Pastas</h3>
    <div class="box">${S.vault.folders.length ? S.vault.folders.map((f) => `<div class="kv"><div class="grow">${icon('folder')} ${esc(f.name)}</div><div class="actions"><button class="btn icon" data-act="rename-folder" data-id="${f.id}" title="Renomear">${icon('edit')}</button><button class="btn icon" data-act="delete-folder" data-id="${f.id}" title="Eliminar">${icon('trash')}</button></div></div>`).join('') : '<div class="kv muted">Sem pastas.</div>'}
      <div class="kv"><button class="btn ghost" data-act="new-folder">${icon('plus')} Nova pasta</button></div></div>
    <h3>Zona de perigo</h3>
    <div class="box" style="padding:16px"><div class="row" style="flex-wrap:wrap"><div class="grow small muted">Apaga o cofre deste dispositivo. Exporte um backup antes!</div><button class="btn danger" data-act="destroy">${icon('trash')} Apagar cofre</button></div></div>
    <p class="small muted" style="margin-top:20px">ClarityPass ${VERSION} · ${P.platformName}</p>`;
  el.querySelectorAll('[data-s]').forEach((inp) => inp.addEventListener('change', async () => {
    const k = inp.dataset.s;
    const val = inp.type === 'checkbox' ? inp.checked : /^\d+$/.test(inp.value) ? +inp.value : inp.value;
    if (k === 'biometric') {
      try {
        if (val) await P.biometricEnable(S.vault.exportKey());
        else await P.biometricDisable();
      } catch {
        inp.checked = false;
        return toast('Não foi possível ativar a biometria.');
      }
    }
    s[k] = val;
    if (k === 'androidAutofill') { if (val) P.autofillSetEntries(S.vault.items); else P.autofillClear(); }
    await saveSettings();
    if (P.isExtension) P.sendBackground({ type: 'settings', settings: s }).catch(() => {});
    toast('Definição guardada.');
  }));
  $('#f-sync')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const err = f.querySelector('.error');
    err.textContent = 'A ligar…';
    try {
      await register(S.vault, f.server.value, f.email.value);
      toast('Conta criada. O cofre será sincronizado automaticamente.');
      renderMain();
    } catch (ex) {
      if (ex.status === 409) {
        err.textContent = 'Já existe conta com este email. Para usar essa conta, apague este cofre local e escolha "Já tenho conta".';
      } else err.textContent = ex.message;
    }
  });
}

// ---------- Ações ----------
const actions = {
  'toggle-input': (el) => {
    const inp = el.closest('.input-group').querySelector('input');
    inp.type = inp.type === 'password' ? 'text' : 'password';
    el.innerHTML = icon(inp.type === 'password' ? 'eye' : 'eyeOff');
  },
  menu: () => { S.view.sidebarOpen = !S.view.sidebarOpen; renderMain(); },
  back: () => {
    if (S.view.mode === 'edit') { S.view.mode = 'view'; S.view.draft = null; }
    if (S.view.page) S.view.page = null;
    else S.view.showDetail = false;
    renderMain();
  },
  section: (el) => { Object.assign(S.view, { section: el.dataset.v, page: null, selected: null, mode: 'view', showDetail: false, sidebarOpen: false }); renderMain(); },
  page: (el) => { Object.assign(S.view, { page: el.dataset.v, sidebarOpen: false, mode: 'view', draft: null }); renderMain(); },
  lock: () => lock(),
  sync: () => runSync(false),
  'open-tab': (el) => { chrome.tabs.create({ url: chrome.runtime.getURL(`app/index.html${el.dataset.v ? `?page=${el.dataset.v}` : ''}`) }); window.close(); },
  select: async (el, e) => {
    if (e.target.closest('button')) return;
    if (S.view.mode === 'edit' && !(await confirmDlg('Descartar alterações?'))) return;
    Object.assign(S.view, { selected: el.dataset.id, mode: 'view', draft: null, showDetail: true });
    const narrow = document.body.classList.contains('narrow') || document.body.classList.contains('ext');
    if (narrow) renderMain(); else { renderList(); renderDetail(); }
  },
  goto: (el) => { Object.assign(S.view, { page: null, section: 'all', query: '', selected: el.dataset.id, showDetail: true }); renderMain(); },
  new: () => startNew(),
  'new-for-site': (el, e) => { e.preventDefault(); startNew('login', { name: hostOf(S.tab.url), fields: { urls: [new URL(S.tab.url).origin], username: '', password: '', totp: '' } }); },
  'draft-type': (el) => { const d = S.view.draft; S.view.draft = newItem(el.dataset.v, { id: d.id, name: d.name, notes: d.notes, folder: d.folder, favorite: d.favorite }); renderDetail(); },
  edit: async (el) => {
    const it = S.vault.getItem(el.dataset.id);
    S.view.draft = structuredClone(it);
    if (it.type === 'login' && !S.view.draft.fields.urls?.length) S.view.draft.fields.urls = [''];
    S.view.mode = 'edit';
    renderDetail();
  },
  'cancel-edit': () => { S.view.mode = 'view'; S.view.draft = null; if (!S.view.selected) S.view.showDetail = false; renderMain(); },
  'add-url': () => { S.view.draft.fields.urls.push(''); renderDetail(); },
  'rm-url': (el) => { S.view.draft.fields.urls.splice(+el.dataset.v, 1); renderDetail(); },
  'add-custom': () => { (S.view.draft.customFields ||= []).push({ name: '', value: '', hidden: false }); renderDetail(); },
  'rm-custom': (el) => { S.view.draft.customFields.splice(+el.dataset.v, 1); renderDetail(); },
  'custom-hide': (el) => { const c = S.view.draft.customFields[+el.dataset.v]; c.hidden = !c.hidden; renderDetail(); },
  'rm-att': (el) => { S.view.draft.attachments = S.view.draft.attachments.filter((a) => a.id !== el.dataset.v); renderDetail(); },
  'gen-into': (el) => {
    const pw = generatePassword(S.settings.gen);
    const inp = $(`[data-f="${el.dataset.v}"]`);
    inp.value = pw;
    inp.type = 'text';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  },
  reveal: (el) => {
    const k = el.dataset.v;
    if (S.revealed.has(k)) S.revealed.delete(k); else S.revealed.add(k);
    renderDetail();
  },
  'copy-field': async (el) => {
    const it = S.vault.getItem(el.dataset.id);
    await copy(fieldValue(it, el.dataset.key));
    S.vault.touch(it.id);
  },
  'copy-user': async (el) => { const it = S.vault.getItem(el.dataset.id); await copy(it.fields.username, 'Utilizador copiado'); },
  'copy-pass': async (el) => {
    const it = S.vault.getItem(el.dataset.id);
    if (it.reprompt && !S.verified.has(it.id)) { if (!(await verifyMaster())) return; S.verified.add(it.id); }
    await copy(it.fields.password, 'Password copiada');
    S.vault.touch(it.id);
  },
  'copy-totp': async (el) => { const r = await totpCode(S.vault.getItem(el.dataset.id).fields.totp); await copy(r.code, 'Código 2FA copiado'); },
  'open-url': (el, e) => { e.preventDefault(); P.openUrl(el.dataset.v); },
  verify: async (el) => { if (await verifyMaster()) { S.verified.add(el.dataset.id); renderDetail(); } },
  fav: async (el) => { const it = structuredClone(S.vault.getItem(el.dataset.id)); it.favorite = !it.favorite; await S.vault.upsertItem(it); rerender(); },
  clone: async (el) => {
    const it = structuredClone(S.vault.getItem(el.dataset.id));
    const copyIt = newItem(it.type, { ...it, id: undefined, name: `${it.name} (cópia)`, history: [], created: undefined });
    copyIt.id = crypto.randomUUID?.() || String(Date.now());
    S.view.draft = copyIt;
    S.view.mode = 'edit';
    renderDetail();
  },
  trash: async (el) => { await S.vault.trashItem(el.dataset.id); S.view.selected = null; S.view.showDetail = false; toast('Movido para o lixo.'); renderMain(); },
  restore: async (el) => { await S.vault.restoreItem(el.dataset.id); toast('Restaurado.'); rerender(); },
  purge: async (el) => {
    if (!(await confirmDlg('Eliminar definitivamente este item?', { ok: 'Eliminar', danger: true }))) return;
    await S.vault.purgeItem(el.dataset.id);
    S.view.selected = null; S.view.showDetail = false;
    renderMain();
  },
  'empty-trash': async () => { if (await confirmDlg('Esvaziar o lixo? Esta ação não pode ser desfeita.', { ok: 'Esvaziar', danger: true })) { await S.vault.emptyTrash(); renderMain(); } },
  'download-att': (el) => {
    const a = S.vault.getItem(el.dataset.id).attachments.find((x) => x.id === el.dataset.v);
    const bin = Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bin], { type: a.type || 'application/octet-stream' }));
    const link = document.createElement('a');
    link.href = url; link.download = a.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  },
  fill: async (el) => {
    const it = S.vault.getItem(el.dataset.id);
    if (it.reprompt && !S.verified.has(it.id) && !(await verifyMaster())) return;
    const totp = it.fields.totp ? (await totpCode(it.fields.totp).catch(() => null))?.code : '';
    try {
      await P.fillInTab(S.tab.id, { username: it.fields.username, password: it.fields.password, totp });
      await S.vault.touch(it.id);
      if (totp) await P.copyText(totp, S.settings.clipboardClear);
      if (P.isPopup) window.close();
    } catch {
      toast('Não foi possível preencher nesta página. Recarregue-a e tente de novo.');
    }
  },
  'new-folder': async () => {
    const name = await promptDlg('Nova pasta', { label: 'Nome', ok: 'Criar' });
    if (name?.trim()) { await S.vault.addFolder(name); rerender(); }
  },
  'rename-folder': async (el) => {
    const f = S.vault.folders.find((x) => x.id === el.dataset.id);
    const name = await promptDlg('Renomear pasta', { label: 'Nome', value: f.name, ok: 'Guardar' });
    if (name?.trim()) { await S.vault.renameFolder(f.id, name); renderMain(); }
  },
  'delete-folder': async (el) => {
    if (await confirmDlg('Eliminar a pasta? Os itens ficam "Sem pasta".', { ok: 'Eliminar', danger: true })) { await S.vault.deleteFolder(el.dataset.id); renderMain(); }
  },
  // Gerador
  'gen-mode': (el) => { S.settings.gen.mode = el.dataset.v; S.genOut = ''; saveSettings(); renderPage(); },
  'gen-new': () => { S.genOut = ''; renderPage(); },
  'gen-copy': async () => { await copy(S.genOut, 'Password copiada'); await recordGenerated(S.genOut); renderPage(); },
  'gen-hist-copy': (el) => copy(S.genHistory[+el.dataset.v].p, 'Copiado'),
  'gen-hist-clear': async () => { S.genHistory = []; S.vault.data.genHistory = []; await S.vault.save({ silent: true }); renderPage(); },
  'gen-save': async () => { await recordGenerated(S.genOut); startNew('login', { fields: { password: S.genOut, username: '', urls: [S.tab?.url && /^https?:/.test(S.tab.url) ? new URL(S.tab.url).origin : ''], totp: '' } }); },
  'gen-fill': async () => { await recordGenerated(S.genOut); await P.fillInTab(S.tab.id, { password: S.genOut, generated: true }).catch(() => toast('Não foi possível preencher.')); await copy(S.genOut, 'Password preenchida e copiada'); },
  // Saúde
  'check-breach': () => checkBreaches(),
  // Importar
  'imp-source': (el) => { S.imp.source = el.dataset.v; renderPage(); },
  'imp-go': () => doImport(),
  // Exportar
  'export-enc': async () => {
    if (!(await verifyMaster('Confirme a password mestra para exportar.'))) return;
    await S.vault.save({ silent: true });
    await P.saveFile(`claritypass-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ format: 'claritypass-encrypted', version: 1, exported: Date.now(), vault: S.vault.record }, null, 2), 'application/json');
    toast('Backup cifrado exportado.');
  },
  'export-csv': async () => {
    if (!(await verifyMaster('O CSV não é cifrado. Confirme a password mestra para exportar.'))) return;
    await P.saveFile(`claritypass-export-${new Date().toISOString().slice(0, 10)}.csv`, exportCSV(S.vault), 'text/csv');
  },
  'export-json': async () => {
    if (!(await verifyMaster('O JSON não é cifrado. Confirme a password mestra para exportar.'))) return;
    const data = { format: 'claritypass', version: 1, exported: Date.now(), folders: S.vault.folders, items: S.vault.items.filter((i) => !i.deleted) };
    await P.saveFile(`claritypass-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
  },
  // Definições
  'change-master': async () => {
    const html = `<h3>Alterar password mestra</h3><form class="stack">
      <label class="field"><span>Password mestra atual</span><input type="password" name="cur" required></label>
      <label class="field"><span>Nova password mestra</span><input type="password" name="pw" required minlength="8"></label>
      <div id="cm-meter">${strengthMeter('')}</div>
      <label class="field"><span>Confirmar nova password</span><input type="password" name="pw2" required></label>
      <label class="field"><span>Nova dica (opcional)</span><input type="text" name="hint"></label>
      <div class="error"></div>
      <div class="toolbar"><button type="button" class="btn" data-x>Cancelar</button><button class="btn primary">Alterar</button></div></form>`;
    await modal(html, (m, close) => {
      const f = m.querySelector('form');
      m.querySelector('[data-x]').addEventListener('click', () => close(null));
      f.pw.addEventListener('input', () => { m.querySelector('#cm-meter').innerHTML = strengthMeter(f.pw.value); });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = f.querySelector('.error');
        if (f.pw.value !== f.pw2.value) return (err.textContent = 'As passwords não coincidem.');
        if (f.pw.value.length < 8) return (err.textContent = 'Mínimo 8 caracteres.');
        err.textContent = 'A alterar…';
        try {
          S.vault.record.hint = f.hint.value;
          await S.vault.changeMasterPassword(f.cur.value, f.pw.value);
          close(true);
          toast('Password mestra alterada.');
          runSync(true);
        } catch (ex) { err.textContent = ex.message; }
      });
    });
  },
  'af-settings': async () => { await P.autofillOpenSettings(); },
  'sync-off': async () => { if (await confirmDlg('Desligar a sincronização neste dispositivo? O cofre local mantém-se.')) { await disconnect(); renderMain(); } },
  'sync-delete': async () => {
    if (!(await confirmDlg('Eliminar a conta e o cofre do servidor? Os cofres locais mantêm-se.', { ok: 'Eliminar', danger: true }))) return;
    try { await deleteAccount(S.vault); toast('Conta eliminada do servidor.'); } catch (e) { toast(e.message); }
    renderMain();
  },
  destroy: async () => {
    if (!(await verifyMaster('Confirme a password mestra para apagar o cofre.'))) return;
    if (!(await confirmDlg('Apagar definitivamente o cofre deste dispositivo?', { ok: 'Apagar', danger: true }))) return;
    await S.vault.destroy();
    await P.biometricDisable();
    await P.autofillClear();
    await disconnect();
    renderSetup();
  },
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !actions[el.dataset.act]) return;
  try {
    await actions[el.dataset.act](el, e);
  } catch (ex) {
    console.error(ex);
    toast(ex.message || 'Ocorreu um erro.');
  }
});

document.addEventListener('keydown', (e) => {
  S.lastActivity = Date.now();
  if (!S.vault.unlocked) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'l') { e.preventDefault(); lock(); }
  if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); if (S.view.page) { S.view.page = null; renderMain(); } $('#q')?.focus(); }
  if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); startNew(); }
  if (e.key === 'Escape' && S.view.mode === 'edit' && !document.querySelector('.modal')) actions['cancel-edit']();
});

// ---------- Bloqueio automático ----------
let lastPing = 0;
for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
  document.addEventListener(ev, () => {
    S.lastActivity = Date.now();
    if (P.isExtension && S.vault.unlocked && Date.now() - lastPing > 30000) {
      lastPing = Date.now();
      P.sendBackground({ type: 'activity' }).catch(() => {});
    }
  }, { passive: true, capture: true });
}
setInterval(() => {
  const m = S.settings.autoLock;
  if (S.vault.unlocked && m > 0 && Date.now() - S.lastActivity > m * 60000) lock();
}, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.settings.lockOnHide && S.vault.unlocked && !P.isExtension && !P.isNative) lock();
});
// não bloquear enquanto o seletor de ficheiros (ou a partilha) do Android está aberto
document.addEventListener('click', (e) => { if (e.target.closest?.('input[type=file], label:has(input[type=file]), [data-act^="export"], [data-act="download-att"]')) S.pickingFile = Date.now(); }, true);
P.onAppBackground(() => {
  if (S.pickingFile && Date.now() - S.pickingFile < 10 * 60000) return;
  if (S.settings.lockOnHide && S.vault.unlocked) lock();
});
P.onAppResume?.(() => {
  S.lastActivity = Date.now();
  setTimeout(() => { S.pickingFile = 0; }, 1500);
  if (S.vault.unlocked && P.autofillSupported) importAndroidPending();
});
P.onBackButton(() => {
  if (document.querySelector('.modal')) { document.getElementById('modal-root').innerHTML = ''; return; }
  if (S.vault.unlocked && (S.view.showDetail || S.view.page || S.view.sidebarOpen)) {
    if (S.view.sidebarOpen) { S.view.sidebarOpen = false; renderMain(); } else actions.back();
  } else globalThis.Capacitor?.Plugins?.App?.minimizeApp?.();
});
window.addEventListener('resize', () => {
  const before = document.body.className;
  updateLayoutMode();
  if (before !== document.body.className && S.vault.unlocked && S.view.mode !== 'edit') renderMain();
});

// Alterações feitas por outro contexto (ex.: o service worker da extensão guardou um login novo)
if (P.isExtension) {
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'local' && changes[VAULT_KEY] && S.vault.unlocked) {
      if (await S.vault.refresh()) rerender();
    }
    if (area === 'session' && changes.vaultKey && !changes.vaultKey.newValue && S.vault.unlocked) lock();
  });
}

// ---------- Arranque ----------
async function boot() {
  updateLayoutMode();
  await loadSettings();
  if (!P.isExtension && !P.isNative && !P.isElectron && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  if (!(await Vault.exists())) return renderSetup();
  if (P.isExtension) {
    const key = await session.get('vaultKey');
    if (key) {
      try {
        await S.vault.unlockWithKey(key);
        await afterUnlock();
        const params = new URLSearchParams(location.search);
        if (params.get('page')) S.view.page = params.get('page');
        return renderMain();
      } catch { await session.remove('vaultKey'); }
    }
  }
  renderLock();
}

boot();
