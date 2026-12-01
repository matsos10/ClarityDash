// Criptografia do lado do cliente (zero-knowledge).
// PBKDF2-SHA256 deriva a chave mestra; uma chave de cofre aleatória (AES-256-GCM)
// é envolvida pela chave mestra. Nada sai do dispositivo sem estar cifrado.

const subtle = globalThis.crypto.subtle;
const te = new TextEncoder();
const td = new TextDecoder();

export const DEFAULT_ITERATIONS = 600000;

export function toB64(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function fromB64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export function newSalt() {
  return toB64(randomBytes(16));
}

/** Deriva 32 bytes da password mestra. */
export async function deriveMasterBits(password, saltB64, iterations = DEFAULT_ITERATIONS) {
  const base = await subtle.importKey('raw', te.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations },
    base,
    256
  );
  return new Uint8Array(bits);
}

/** Hash de autenticação enviado ao servidor de sincronização (nunca revela a chave). */
export async function authHash(masterBits, password) {
  const base = await subtle.importKey('raw', masterBits, 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(password.normalize('NFKC')), iterations: 1 },
    base,
    256
  );
  return toB64(bits);
}

export async function importAesKey(raw, extractable = false) {
  return subtle.importKey('raw', raw, { name: 'AES-GCM' }, extractable, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key, bytes) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: toB64(iv), ct: toB64(ct) };
}

export async function decryptBytes(key, box) {
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct));
  return new Uint8Array(pt);
}

export async function encryptJSON(key, obj) {
  return encryptBytes(key, te.encode(JSON.stringify(obj)));
}

export async function decryptJSON(key, box) {
  return JSON.parse(td.decode(await decryptBytes(key, box)));
}

export async function sha1Hex(text) {
  const h = await subtle.digest('SHA-1', te.encode(text));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function uuid() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
