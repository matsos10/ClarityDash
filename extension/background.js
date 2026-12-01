// Service worker da extensão: mantém a sessão, responde ao content script, guarda novos logins,
// bloqueio automático, atalhos, menu de contexto e contador de logins no ícone.
import { Vault, newItem, matchesUrl, hostOf } from './app/core/vault.js';
import { storage, session } from './app/core/storage.js';
import { totpCode } from './app/core/totp.js';
import { generatePassword, DEFAULT_GEN } from './app/core/generator.js';

const SETTINGS_KEY = 'claritypass.settings';
const pending = new Map(); // tabId -> login por guardar

async function settings() {
  const s = (await storage.get(SETTINGS_KEY)) || {};
  return { autoLock: 15, lockOnHide: false, clipboardClear: 30, savePrompt: true, autofillOnLoad: false, neverSave: [], ...s, gen: { ...DEFAULT_GEN, ...(s.gen || {}) } };
}

async function openVault() {
  const key = await session.get('vaultKey');
  if (!key) return null;
  try {
    const v = new Vault();
    await v.unlockWithKey(key);
    return v;
  } catch {
    await session.remove('vaultKey');
    return null;
  }
}

async function lockNow() {
  await session.remove('vaultKey');
  chrome.alarms.clear('autolock');
  refreshBadge();
}

async function armAutoLock() {
  const s = await settings();
  if (s.autoLock > 0) chrome.alarms.create('autolock', { delayInMinutes: s.autoLock });
  else chrome.alarms.clear('autolock');
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'autolock') lockNow();
  if (a.name === 'clipboard') clearClipboard();
});

chrome.idle.onStateChanged.addListener(async (state) => {
  if (state === 'locked' && (await settings()).lockOnHide) lockNow();
});

// ---------- Área de transferência (limpeza mesmo com o popup fechado) ----------
async function clearClipboard() {
  if (!chrome.offscreen) return;
  try {
    if (!(await chrome.offscreen.hasDocument?.())) {
      await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: 'Limpar a password copiada da área de transferência' });
    }
    await chrome.runtime.sendMessage({ type: 'offscreen-clear' });
  } catch { /* ignora */ }
}

// ---------- Contador no ícone ----------
async function refreshBadge(tabId) {
  try {
    const tab = tabId ? await chrome.tabs.get(tabId) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab) return;
    const v = await openVault();
    if (!v) {
      chrome.action.setBadgeText({ tabId: tab.id, text: '' });
      chrome.action.setTitle({ tabId: tab.id, title: 'ClarityPass (bloqueado)' });
      return;
    }
    const n = tab.url && /^https?:/.test(tab.url) ? v.items.filter((i) => matchesUrl(i, tab.url)).length : 0;
    chrome.action.setBadgeBackgroundColor({ color: '#4f46e5' });
    chrome.action.setBadgeText({ tabId: tab.id, text: n ? String(n) : '' });
    chrome.action.setTitle({ tabId: tab.id, title: n ? `ClarityPass — ${n} login(s) para este site` : 'ClarityPass' });
  } catch { /* separador fechado */ }
}
chrome.tabs.onActivated.addListener(({ tabId }) => refreshBadge(tabId));
chrome.tabs.onUpdated.addListener((tabId, info) => { if (info.status === 'complete') refreshBadge(tabId); });
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session' || c['claritypass.vault']) refreshBadge(); });

// ---------- Preenchimento ----------
async function loginsFor(v, url) {
  return v.items.filter((i) => matchesUrl(i, url)).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0));
}

async function autofillActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return;
  const v = await openVault();
  if (!v) return chrome.action.openPopup?.().catch(() => {});
  const [it] = await loginsFor(v, tab.url);
  if (!it) return;
  const totp = it.fields.totp ? (await totpCode(it.fields.totp).catch(() => null))?.code : '';
  await chrome.tabs.sendMessage(tab.id, { type: 'fill', username: it.fields.username, password: it.fields.password, totp }).catch(() => {});
  await v.touch(it.id);
  armAutoLock();
}

async function generateAndFill(tabId) {
  const s = await settings();
  const pw = generatePassword(s.gen);
  await chrome.tabs.sendMessage(tabId, { type: 'fill', password: pw, generated: true }).catch(() => {});
  const v = await openVault();
  if (v) {
    v.data.genHistory = [{ p: pw, t: Date.now() }, ...(v.data.genHistory || [])].slice(0, 50);
    await v.save({ silent: true });
  }
}

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd === 'autofill') autofillActiveTab();
  if (cmd === 'generate') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) generateAndFill(tab.id);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'cp-fill', title: 'Preencher login (ClarityPass)', contexts: ['editable'] });
    chrome.contextMenus.create({ id: 'cp-gen', title: 'Gerar password segura aqui', contexts: ['editable'] });
    chrome.contextMenus.create({ id: 'cp-open', title: 'Abrir o cofre ClarityPass', contexts: ['action', 'page'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'cp-fill') autofillActiveTab();
  if (info.menuItemId === 'cp-gen' && tab) generateAndFill(tab.id);
  if (info.menuItemId === 'cp-open') chrome.tabs.create({ url: chrome.runtime.getURL('app/index.html') });
});

// ---------- Mensagens ----------
async function handle(msg, sender) {
  const url = sender.url || sender.tab?.url || '';
  const tabId = sender.tab?.id;
  switch (msg.type) {
    case 'unlocked':
    case 'activity':
      await armAutoLock();
      refreshBadge();
      return true;
    case 'locked':
      await lockNow();
      return true;
    case 'settings':
      await armAutoLock();
      return true;
    case 'scheduleClipboardClear':
      chrome.alarms.create('clipboard', { delayInMinutes: Math.max(0.5, msg.seconds / 60) });
      return true;
    case 'clearClipboard':
      return true;

    case 'query': {
      const s = await settings();
      const v = await openVault();
      if (!v) return { locked: true, items: [], savePrompt: s.savePrompt };
      const items = (await loginsFor(v, url)).map((i) => ({ id: i.id, name: i.name, username: i.fields.username }));
      return { locked: false, items, autofillOnLoad: s.autofillOnLoad, savePrompt: s.savePrompt };
    }
    case 'getLogin': {
      const v = await openVault();
      if (!v) return null;
      const it = v.getItem(msg.id);
      if (!it || !matchesUrl(it, url) || it.reprompt) return it?.reprompt ? { reprompt: true } : null; // só para o próprio site
      await v.touch(it.id);
      armAutoLock();
      const totp = it.fields.totp ? (await totpCode(it.fields.totp).catch(() => null))?.code : '';
      return { username: it.fields.username, password: it.fields.password, totp };
    }
    case 'submitted': {
      const s = await settings();
      if (!s.savePrompt || !msg.password) return { prompt: false };
      const host = hostOf(url);
      if ((s.neverSave || []).includes(host)) return { prompt: false };
      const v = await openVault();
      let update = null;
      if (v) {
        const same = (await loginsFor(v, url));
        if (same.some((i) => i.fields.password === msg.password && (!msg.username || i.fields.username === msg.username))) return { prompt: false };
        update = same.find((i) => i.fields.username === msg.username) || null;
      }
      const p = { url: new URL(url).origin, host, username: msg.username || '', password: msg.password, update: update?.id || null, locked: !v };
      pending.set(tabId, { ...p, t: Date.now() });
      return { prompt: true, pending: { host, username: p.username, update: !!update, locked: !v } };
    }
    case 'getPending': {
      const p = pending.get(tabId);
      if (!p || Date.now() - p.t > 5 * 60e3) return null;
      return { host: p.host, username: p.username, update: !!p.update, locked: !(await session.get('vaultKey')) };
    }
    case 'resolvePending': {
      const p = pending.get(tabId);
      if (!p) return { ok: false };
      if (msg.action === 'never') {
        const s = await settings();
        s.neverSave = [...new Set([...(s.neverSave || []), p.host])];
        await storage.set(SETTINGS_KEY, s);
        pending.delete(tabId);
        return { ok: true };
      }
      if (msg.action === 'dismiss') { pending.delete(tabId); return { ok: true }; }
      const v = await openVault();
      if (!v) {
        chrome.action.openPopup?.().catch(() => {});
        return { ok: false, locked: true };
      }
      if (p.update && v.getItem(p.update)) {
        const it = structuredClone(v.getItem(p.update));
        it.fields.password = p.password;
        await v.upsertItem(it);
      } else {
        await v.upsertItem(newItem('login', { name: p.host, fields: { username: p.username, password: p.password, urls: [p.url], totp: '' } }));
      }
      pending.delete(tabId);
      refreshBadge(tabId);
      return { ok: true };
    }
    case 'generate': {
      const s = await settings();
      return { password: generatePassword(s.gen) };
    }
    case 'openPopup':
      try { await chrome.action.openPopup(); } catch { chrome.tabs.create({ url: chrome.runtime.getURL('app/index.html') }); }
      return true;
    default:
      return undefined;
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === 'offscreen-clear') return false;
  handle(msg, sender).then(reply, (e) => reply({ error: e.message }));
  return true;
});
