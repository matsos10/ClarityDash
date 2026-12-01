// Ponte para as capacidades de cada plataforma: web/PWA, Android (Capacitor), desktop (Electron) e extensão.

const cap = globalThis.Capacitor;
export const isNative = !!cap?.isNativePlatform?.();
export const isElectron = !!globalThis.claritypassDesktop;
export const isExtension = /^(chrome|moz|safari-web)-extension:$/.test(location.protocol);
export const isPopup = isExtension && new URLSearchParams(location.search).has('popup');
export const platformName = isNative ? 'android' : isElectron ? 'desktop' : isExtension ? 'extension' : 'web';

const plugin = (name) => (isNative && cap.registerPlugin ? cap.registerPlugin(name) : null);
const Biometric = plugin('NativeBiometric');
const Filesystem = plugin('Filesystem');
const Share = plugin('Share');
const Browser = plugin('Browser');
const App = plugin('App');
const Autofill = plugin('AutofillBridge');

let clipTimer = null;
export async function copyText(text, clearAfterSec = 30) {
  if (isElectron) await globalThis.claritypassDesktop.copy(text, clearAfterSec);
  else {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    clearTimeout(clipTimer);
    if (clearAfterSec > 0) {
      clipTimer = setTimeout(() => {
        navigator.clipboard.writeText('').catch(() => {});
        if (isExtension) chrome.runtime.sendMessage({ type: 'clearClipboard' }).catch?.(() => {});
      }, clearAfterSec * 1000);
      if (isExtension) chrome.runtime.sendMessage({ type: 'scheduleClipboardClear', seconds: clearAfterSec }).catch?.(() => {});
    }
  }
}

export async function saveFile(name, content, mime = 'text/plain') {
  if (isNative && Filesystem && Share) {
    const res = await Filesystem.writeFile({ path: name, data: content, directory: 'CACHE', encoding: 'utf8' });
    await Share.share({ title: name, url: res.uri, dialogTitle: 'Guardar ficheiro' });
    return;
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function openUrl(url) {
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
  if (!/^https?:/i.test(url)) return;
  if (isNative && Browser) return Browser.open({ url });
  if (isElectron) return globalThis.claritypassDesktop.openExternal(url);
  if (isExtension) return chrome.tabs.create({ url });
  window.open(url, '_blank', 'noopener');
}

// ---------- Biometria (Android) ----------
const BIO_SERVER = 'claritypass.vault';
export async function biometricAvailable() {
  if (!Biometric) return false;
  try { return (await Biometric.isAvailable()).isAvailable; } catch { return false; }
}
export async function biometricEnable(vaultKeyB64) {
  await Biometric.verifyIdentity({ reason: 'Ativar desbloqueio biométrico', title: 'ClarityPass' });
  await Biometric.setCredentials({ username: 'vault', password: vaultKeyB64, server: BIO_SERVER });
}
export async function biometricUnlock() {
  await Biometric.verifyIdentity({ reason: 'Desbloquear o cofre', title: 'ClarityPass' });
  const c = await Biometric.getCredentials({ server: BIO_SERVER });
  return c.password;
}
export async function biometricDisable() {
  try { await Biometric.deleteCredentials({ server: BIO_SERVER }); } catch { /* ignora */ }
}

export function onAppBackground(fn) {
  if (App) App.addListener('pause', fn);
  if (isElectron) globalThis.claritypassDesktop.onSystemLock(fn);
}

// ---------- Preenchimento automático noutras apps (Android) ----------
export const autofillSupported = !!Autofill;
export async function autofillStatus() {
  if (!Autofill) return { supported: false, enabled: false };
  try { return await Autofill.status(); } catch { return { supported: false, enabled: false }; }
}
export const autofillOpenSettings = () => Autofill?.openSettings();
export async function autofillSetEntries(items) {
  if (!Autofill) return;
  const entries = items.filter((i) => i.type === 'login' && !i.deleted && !i.reprompt && i.fields.password)
    .map((i) => ({ id: i.id, name: i.name, username: i.fields.username, password: i.fields.password, urls: (i.fields.urls || []).filter(Boolean) }));
  await Autofill.setEntries({ entries: JSON.stringify(entries) }).catch(() => {});
}
export const autofillClear = () => Autofill?.clear().catch(() => {});
export async function autofillTakePending() {
  if (!Autofill) return [];
  try { return JSON.parse((await Autofill.takePending()).items || '[]'); } catch { return []; }
}
export function onAppResume(fn) {
  if (App) App.addListener('resume', fn);
}

export function onBackButton(fn) {
  if (App) App.addListener('backButton', fn);
}

// ---------- Extensão ----------
export async function activeTab() {
  if (!isExtension) return null;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

export async function fillInTab(tabId, payload) {
  return chrome.tabs.sendMessage(tabId, { type: 'fill', ...payload });
}

export function sendBackground(msg) {
  if (!isExtension) return Promise.resolve(null);
  return chrome.runtime.sendMessage(msg);
}
