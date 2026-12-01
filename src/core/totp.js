// Códigos 2FA (TOTP, RFC 6238) — aceita segredo base32 ou URI otpauth://.

const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(s) {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let val = 0;
  const out = [];
  for (const c of clean) {
    const i = ALPH.indexOf(c);
    if (i < 0) throw new Error('Segredo TOTP inválido');
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function parseTotp(input) {
  const s = (input || '').trim();
  if (!s) return null;
  if (s.startsWith('otpauth://')) {
    const u = new URL(s);
    const p = u.searchParams;
    return {
      secret: p.get('secret') || '',
      algorithm: (p.get('algorithm') || 'SHA1').toUpperCase().replace('SHA', 'SHA-'),
      digits: parseInt(p.get('digits') || '6', 10),
      period: parseInt(p.get('period') || '30', 10),
      issuer: p.get('issuer') || '',
      label: decodeURIComponent(u.pathname.replace(/^\/+totp\//, '').replace(/^\/+/, '')),
    };
  }
  return { secret: s, algorithm: 'SHA-1', digits: 6, period: 30, issuer: '', label: '' };
}

export async function totpCode(input, now = Date.now()) {
  const cfg = parseTotp(input);
  if (!cfg || !cfg.secret) return null;
  const counter = Math.floor(now / 1000 / cfg.period);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) { msg[i] = c & 0xff; c = Math.floor(c / 256); }
  const key = await globalThis.crypto.subtle.importKey('raw', base32Decode(cfg.secret), { name: 'HMAC', hash: cfg.algorithm }, false, ['sign']);
  const h = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, msg));
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  const code = String(bin % 10 ** cfg.digits).padStart(cfg.digits, '0');
  const remaining = cfg.period - (Math.floor(now / 1000) % cfg.period);
  return { code, remaining, period: cfg.period };
}
