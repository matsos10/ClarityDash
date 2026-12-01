// Armazenamento persistente: chrome.storage.local na extensão, localStorage nas restantes plataformas.

const chromeStore = globalThis.chrome?.storage?.local;

export const storage = {
  async get(key) {
    if (chromeStore) {
      const r = await chromeStore.get(key);
      return r[key] ?? null;
    }
    const v = globalThis.localStorage?.getItem(key);
    return v == null ? null : JSON.parse(v);
  },
  async set(key, value) {
    if (chromeStore) return chromeStore.set({ [key]: value });
    globalThis.localStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key) {
    if (chromeStore) return chromeStore.remove(key);
    globalThis.localStorage.removeItem(key);
  },
};

// Armazenamento de sessão (apenas memória; usado pela extensão para manter o cofre desbloqueado
// entre o popup e o service worker). Fora da extensão, é um simples objeto em memória.
const chromeSession = globalThis.chrome?.storage?.session;
const mem = new Map();

export const session = {
  async get(key) {
    if (chromeSession) return (await chromeSession.get(key))[key] ?? null;
    return mem.get(key) ?? null;
  },
  async set(key, value) {
    if (chromeSession) return chromeSession.set({ [key]: value });
    mem.set(key, value);
  },
  async remove(key) {
    if (chromeSession) return chromeSession.remove(key);
    mem.delete(key);
  },
};

export const isExtension = !!chromeStore;
