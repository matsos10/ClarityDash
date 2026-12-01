// Auditoria de segurança: passwords fracas, reutilizadas, antigas, sem 2FA, sites HTTP e fugas de dados (HIBP).
import { strength } from './generator.js';
import { sha1Hex } from './crypto.js';

export function audit(items) {
  const logins = items.filter((i) => i.type === 'login' && !i.deleted && i.fields.password);
  const byPw = new Map();
  for (const i of logins) {
    const arr = byPw.get(i.fields.password) || [];
    arr.push(i);
    byPw.set(i.fields.password, arr);
  }
  const yearAgo = Date.now() - 365 * 864e5;
  const weak = [];
  const reused = [];
  const old = [];
  const insecure = [];
  for (const i of logins) {
    if (strength(i.fields.password).score < 2) weak.push(i);
    if (byPw.get(i.fields.password).length > 1) reused.push(i);
    const changed = i.history?.[0]?.date ? i.updated : i.created;
    if ((changed || i.updated) < yearAgo) old.push(i);
    if ((i.fields.urls || []).some((u) => /^http:\/\//i.test(u))) insecure.push(i);
  }
  const total = logins.length;
  const bad = new Set([...weak, ...reused].map((i) => i.id)).size;
  const score = total ? Math.round(((total - bad) / total) * 100 - old.length / total * 10) : 100;
  return { total, weak, reused, old, insecure, score: Math.max(0, Math.min(100, score)) };
}

/** Verifica se uma password apareceu em fugas de dados (k-anonimato: só os 5 primeiros caracteres do SHA-1 saem do dispositivo). */
export async function pwnedCount(password, cache = new Map()) {
  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  let body = cache.get(prefix);
  if (!body) {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { 'Add-Padding': 'true' } });
    if (!res.ok) throw new Error(`HIBP ${res.status}`);
    body = await res.text();
    cache.set(prefix, body);
  }
  for (const line of body.split('\n')) {
    const [s, c] = line.trim().split(':');
    if (s === suffix) return parseInt(c, 10);
  }
  return 0;
}
