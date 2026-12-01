// Cofre cifrado: criação, desbloqueio, CRUD de itens, pastas, lixo, histórico e fusão (sincronização).
import {
  DEFAULT_ITERATIONS, deriveMasterBits, authHash, importAesKey, encryptJSON, decryptJSON,
  encryptBytes, decryptBytes, randomBytes, newSalt, toB64, fromB64, uuid,
} from './crypto.js';
import { storage } from './storage.js';

export const VAULT_KEY = 'claritypass.vault';
export const ITEM_TYPES = ['login', 'note', 'card', 'identity'];

export function emptyData() {
  return { items: [], folders: [], tombstones: {} };
}

export function newItem(type = 'login', patch = {}) {
  const now = Date.now();
  const base = {
    id: uuid(),
    type,
    name: '',
    folder: '',
    favorite: false,
    notes: '',
    fields: {},
    customFields: [],
    history: [],
    created: now,
    updated: now,
    lastUsed: 0,
    deleted: null,
    reprompt: false,
  };
  if (type === 'login') base.fields = { username: '', password: '', urls: [''], totp: '' };
  if (type === 'card') base.fields = { cardholder: '', brand: '', number: '', expMonth: '', expYear: '', cvv: '', pin: '' };
  if (type === 'identity') {
    base.fields = {
      title: '', firstName: '', lastName: '', email: '', phone: '', company: '',
      address1: '', address2: '', city: '', state: '', postalCode: '', country: '',
      nif: '', passport: '', idNumber: '', license: '', birthDate: '',
    };
  }
  return { ...base, ...patch, fields: { ...base.fields, ...(patch.fields || {}) } };
}

/** Funde dois conjuntos de dados (local e remoto). O item mais recente ganha. */
export function mergeData(a, b) {
  const out = emptyData();
  const tomb = { ...(a.tombstones || {}), ...(b.tombstones || {}) };
  const map = new Map();
  for (const it of [...(a.items || []), ...(b.items || [])]) {
    const cur = map.get(it.id);
    if (!cur || (it.updated || 0) > (cur.updated || 0)) map.set(it.id, it);
  }
  for (const [id, it] of map) {
    if (tomb[id] && tomb[id] >= (it.updated || 0)) continue;
    out.items.push(it);
  }
  const folders = new Map();
  for (const f of [...(a.folders || []), ...(b.folders || [])]) {
    const cur = folders.get(f.id);
    if (!cur || (f.updated || 0) > (cur.updated || 0)) folders.set(f.id, f);
  }
  for (const [id, f] of folders) if (!(tomb[id] && tomb[id] >= (f.updated || 0))) out.folders.push(f);
  // limpa marcas de eliminação com mais de 180 dias
  const limit = Date.now() - 180 * 864e5;
  for (const [id, t] of Object.entries(tomb)) if (t > limit) out.tombstones[id] = t;
  return out;
}

export class Vault {
  constructor() {
    this.record = null; // registo cifrado guardado
    this.key = null; // CryptoKey AES do cofre
    this.keyRaw = null; // bytes da chave (para a sessão da extensão / biometria)
    this.data = null; // dados em claro (só em memória)
    this.listeners = new Set();
  }

  static async exists() {
    return !!(await storage.get(VAULT_KEY));
  }

  get unlocked() {
    return !!this.key;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  /** Cria um cofre novo com a password mestra. */
  async create(password, { hint = '', iterations = DEFAULT_ITERATIONS, data = null } = {}) {
    const salt = newSalt();
    const masterBits = await deriveMasterBits(password, salt, iterations);
    const masterKey = await importAesKey(masterBits);
    const raw = randomBytes(32);
    this.keyRaw = raw;
    this.key = await importAesKey(raw);
    this.data = data || emptyData();
    this.record = {
      v: 1,
      kdf: { alg: 'PBKDF2-SHA256', iterations, salt },
      hint,
      wrappedKey: await encryptBytes(masterKey, raw),
      data: null,
      rev: 0,
      updated: Date.now(),
    };
    this.authHash = await authHash(masterBits, password);
    await this.save();
    return this;
  }

  /** Desbloqueia o cofre guardado (ou um registo fornecido, p. ex. vindo do servidor). */
  async unlock(password, record = null) {
    const rec = record || (await storage.get(VAULT_KEY));
    if (!rec) throw new Error('Não existe cofre neste dispositivo.');
    const masterBits = await deriveMasterBits(password, rec.kdf.salt, rec.kdf.iterations);
    const masterKey = await importAesKey(masterBits);
    let raw;
    try {
      raw = await decryptBytes(masterKey, rec.wrappedKey);
    } catch {
      throw new Error('Password mestra incorreta.');
    }
    this.authHash = await authHash(masterBits, password);
    await this._open(rec, raw);
    return this;
  }

  /** Desbloqueia com a chave do cofre já conhecida (sessão da extensão / biometria). */
  async unlockWithKey(rawB64) {
    const rec = await storage.get(VAULT_KEY);
    if (!rec) throw new Error('Não existe cofre neste dispositivo.');
    await this._open(rec, fromB64(rawB64));
    return this;
  }

  async _open(rec, raw) {
    this.keyRaw = raw;
    this.key = await importAesKey(raw);
    this.record = rec;
    this.data = rec.data ? await decryptJSON(this.key, rec.data) : emptyData();
    this.data.tombstones ||= {};
    this.data.folders ||= [];
  }

  exportKey() {
    return toB64(this.keyRaw);
  }

  lock() {
    this.key = null;
    this.keyRaw = null;
    this.data = null;
    this.authHash = null;
    this.emit();
  }

  /** Recarrega do armazenamento se outro contexto (popup/background) gravou entretanto. */
  async refresh() {
    if (!this.key) return false;
    const stored = await storage.get(VAULT_KEY);
    if (!stored || stored.rev <= this.record.rev) return false;
    const other = stored.data ? await decryptJSON(this.key, stored.data) : emptyData();
    this.data = mergeData(this.data, other);
    this.record = { ...stored, data: this.record.data };
    this.emit();
    return true;
  }

  async save({ silent = false, bumpRev = true } = {}) {
    if (!this.key) throw new Error('Cofre bloqueado.');
    const stored = await storage.get(VAULT_KEY);
    if (stored && this.record && stored.rev > this.record.rev && stored.data) {
      try {
        const other = await decryptJSON(this.key, stored.data);
        this.data = mergeData(this.data, other);
        this.record.rev = stored.rev;
      } catch { /* registo com outra chave: sobrepõe */ }
    }
    this.record.data = await encryptJSON(this.key, this.data);
    if (bumpRev) this.record.rev = (this.record.rev || 0) + 1;
    this.record.updated = Date.now();
    await storage.set(VAULT_KEY, this.record);
    if (!silent) this.emit();
  }

  async changeMasterPassword(current, next, iterations = DEFAULT_ITERATIONS) {
    const check = new Vault();
    await check.unlock(current, this.record); // lança erro se errada
    const salt = newSalt();
    const masterBits = await deriveMasterBits(next, salt, iterations);
    const masterKey = await importAesKey(masterBits);
    this.record.kdf = { alg: 'PBKDF2-SHA256', iterations, salt };
    this.record.wrappedKey = await encryptBytes(masterKey, this.keyRaw);
    this.authHash = await authHash(masterBits, next);
    await this.save();
  }

  async destroy() {
    await storage.remove(VAULT_KEY);
    this.lock();
  }

  // ---------- Itens ----------
  get items() {
    return this.data ? this.data.items : [];
  }

  get folders() {
    return this.data ? this.data.folders : [];
  }

  getItem(id) {
    return this.items.find((i) => i.id === id) || null;
  }

  async upsertItem(item) {
    const now = Date.now();
    const idx = this.data.items.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      const prev = this.data.items[idx];
      const history = [...(item.history || prev.history || [])];
      if (prev.type === 'login' && prev.fields.password && prev.fields.password !== item.fields.password) {
        history.unshift({ password: prev.fields.password, date: now });
      }
      this.data.items[idx] = { ...item, history: history.slice(0, 20), updated: now };
    } else {
      this.data.items.push({ ...item, created: item.created || now, updated: now });
    }
    await this.save();
    return this.getItem(item.id);
  }

  async addItems(items) {
    const now = Date.now();
    for (const it of items) this.data.items.push({ ...it, updated: now });
    await this.save();
  }

  async trashItem(id) {
    const it = this.getItem(id);
    if (!it) return;
    it.deleted = Date.now();
    it.updated = Date.now();
    await this.save();
  }

  async restoreItem(id) {
    const it = this.getItem(id);
    if (!it) return;
    it.deleted = null;
    it.updated = Date.now();
    await this.save();
  }

  async purgeItem(id) {
    this.data.items = this.data.items.filter((i) => i.id !== id);
    this.data.tombstones[id] = Date.now();
    await this.save();
  }

  async emptyTrash() {
    for (const it of this.data.items.filter((i) => i.deleted)) this.data.tombstones[it.id] = Date.now();
    this.data.items = this.data.items.filter((i) => !i.deleted);
    await this.save();
  }

  async touch(id) {
    const it = this.getItem(id);
    if (!it) return;
    it.lastUsed = Date.now();
    await this.save({ silent: true, bumpRev: true });
  }

  // ---------- Pastas ----------
  async addFolder(name) {
    const f = { id: uuid(), name: name.trim(), updated: Date.now() };
    this.data.folders.push(f);
    await this.save();
    return f;
  }

  async renameFolder(id, name) {
    const f = this.data.folders.find((x) => x.id === id);
    if (!f) return;
    f.name = name.trim();
    f.updated = Date.now();
    await this.save();
  }

  async deleteFolder(id) {
    this.data.folders = this.data.folders.filter((f) => f.id !== id);
    this.data.tombstones[id] = Date.now();
    for (const it of this.data.items) if (it.folder === id) { it.folder = ''; it.updated = Date.now(); }
    await this.save();
  }

  folderByName(name, create = true) {
    const n = (name || '').trim();
    if (!n) return null;
    let f = this.data.folders.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (!f && create) {
      f = { id: uuid(), name: n, updated: Date.now() };
      this.data.folders.push(f);
    }
    return f;
  }
}

// ---------- Correspondência de URLs (autopreenchimento) ----------
export function hostOf(url) {
  if (!url) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

const MULTI_TLD = /\.(co|com|org|net|gov|edu|ac)\.[a-z]{2}$/;
export function baseDomain(host) {
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const n = MULTI_TLD.test(host) ? 3 : 2;
  return parts.slice(-n).join('.');
}

export function matchesUrl(item, url) {
  if (item.type !== 'login' || item.deleted) return false;
  const h = hostOf(url);
  if (!h) return false;
  const bd = baseDomain(h);
  return (item.fields.urls || []).some((u) => {
    const ih = hostOf(u);
    return ih && (ih === h || baseDomain(ih) === bd);
  });
}

// Exportação de bytes (para testes)
export { toB64, fromB64 };
