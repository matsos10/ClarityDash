// Sincronização entre dispositivos através do servidor ClarityPass (só guarda o cofre cifrado).
import { deriveMasterBits, authHash, decryptJSON } from './crypto.js';
import { storage } from './storage.js';
import { mergeData, VAULT_KEY } from './vault.js';

export const SYNC_KEY = 'claritypass.sync';

async function api(base, path, { method = 'GET', body, token } = {}) {
  const res = await fetch(base.replace(/\/+$/, '') + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erro ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function getSyncConfig() {
  return (await storage.get(SYNC_KEY)) || { server: '', email: '', token: '', lastRev: 0, lastSync: 0 };
}

export async function setSyncConfig(cfg) {
  await storage.set(SYNC_KEY, cfg);
}

/** Cria conta no servidor com o cofre atual (já desbloqueado). */
export async function register(vault, server, email) {
  const res = await api(server, '/api/register', {
    method: 'POST',
    body: { email, authHash: vault.authHash, kdf: vault.record.kdf, vault: vault.record },
  });
  await setSyncConfig({ server, email, token: res.token, lastRev: res.rev, lastSync: Date.now() });
  return res;
}

/** Inicia sessão num novo dispositivo: descarrega o cofre e guarda-o localmente. */
export async function loginAndDownload(server, email, password) {
  const pre = await api(server, `/api/prelogin?email=${encodeURIComponent(email)}`);
  const bits = await deriveMasterBits(password, pre.kdf.salt, pre.kdf.iterations);
  const hash = await authHash(bits, password);
  const res = await api(server, '/api/login', { method: 'POST', body: { email, authHash: hash } });
  const remote = await api(server, '/api/vault', { token: res.token });
  await storage.set(VAULT_KEY, { ...remote.vault, rev: 0 });
  await setSyncConfig({ server, email, token: res.token, lastRev: remote.rev, lastSync: Date.now() });
  return remote.vault;
}

async function relogin(cfg, vault) {
  const res = await api(cfg.server, '/api/login', { method: 'POST', body: { email: cfg.email, authHash: vault.authHash } });
  cfg.token = res.token;
  await setSyncConfig(cfg);
}

/** Sincroniza: descarrega, funde, envia. */
export async function syncNow(vault) {
  const cfg = await getSyncConfig();
  if (!cfg.server || !cfg.email) return { skipped: true };
  if (!cfg.token && vault.authHash) await relogin(cfg, vault);
  let remote;
  try {
    remote = await api(cfg.server, '/api/vault', { token: cfg.token });
  } catch (e) {
    if (e.status === 401 && vault.authHash) {
      await relogin(cfg, vault);
      remote = await api(cfg.server, '/api/vault', { token: cfg.token });
    } else throw e;
  }
  if (remote.vault && remote.rev !== cfg.lastRev) {
    if (remote.vault.kdf?.salt !== vault.record.kdf.salt && (remote.vault.updated || 0) > (vault.record.updated || 0)) {
      // a password mestra mudou noutro dispositivo: adota o envelope de chave remoto
      vault.record.kdf = remote.vault.kdf;
      vault.record.wrappedKey = remote.vault.wrappedKey;
    }
    const other = await decryptJSON(vault.key, remote.vault.data);
    vault.data = mergeData(vault.data, other);
  }
  await vault.save({ silent: true });
  const put = await api(cfg.server, '/api/vault', {
    method: 'PUT',
    token: cfg.token,
    body: { vault: vault.record, baseRev: remote.rev, authHash: vault.authHash, kdf: vault.record.kdf },
  }).catch(async (e) => {
    if (e.status === 409) return syncNow(vault); // alguém gravou entretanto: repete
    throw e;
  });
  cfg.lastRev = put.rev;
  cfg.lastSync = Date.now();
  await setSyncConfig(cfg);
  vault.emit();
  return put;
}

export async function deleteAccount(vault) {
  const cfg = await getSyncConfig();
  await api(cfg.server, '/api/account', { method: 'DELETE', token: cfg.token });
  await storage.remove(SYNC_KEY);
}

export async function disconnect() {
  await storage.remove(SYNC_KEY);
}
