// Gerador de passwords e frases-passe + estimativa de força.
import { WORDS } from './words.js';

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/~',
};
const AMBIGUOUS = /[Il1O0o|`'"]/g;

export function randomInt(max) {
  // valor uniforme em [0, max) sem enviesamento
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}

export const DEFAULT_GEN = {
  mode: 'password', length: 20, lower: true, upper: true, digits: true, symbols: true,
  avoidAmbiguous: false, minDigits: 1, minSymbols: 1,
  words: 5, separator: '-', capitalize: true, includeNumber: true,
  pinLength: 6,
};

export function generatePassword(opts = {}) {
  const o = { ...DEFAULT_GEN, ...opts };
  if (o.mode === 'passphrase') return generatePassphrase(o);
  if (o.mode === 'pin') return Array.from({ length: o.pinLength }, () => randomInt(10)).join('');
  const clean = (s) => (o.avoidAmbiguous ? s.replace(AMBIGUOUS, '') : s);
  const sets = ['lower', 'upper', 'digits', 'symbols'].filter((k) => o[k]).map((k) => [k, clean(SETS[k])]);
  if (!sets.length) sets.push(['lower', clean(SETS.lower)]);
  const all = sets.map(([, s]) => s).join('');
  const len = Math.max(4, Math.min(128, o.length));
  const chars = [];
  // garante pelo menos um carácter de cada conjunto escolhido (+ mínimos)
  for (const [k, s] of sets) {
    const min = k === 'digits' ? Math.max(1, o.minDigits) : k === 'symbols' ? Math.max(1, o.minSymbols) : 1;
    for (let i = 0; i < min && chars.length < len; i++) chars.push(s[randomInt(s.length)]);
  }
  while (chars.length < len) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function generatePassphrase(o) {
  const n = Math.max(3, Math.min(20, o.words || 5));
  const words = Array.from({ length: n }, () => {
    const w = WORDS[randomInt(WORDS.length)];
    return o.capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  });
  if (o.includeNumber) {
    const i = randomInt(words.length);
    words[i] += randomInt(10);
  }
  return words.join(o.separator ?? '-');
}

const COMMON = new Set([
  'password', 'passw0rd', '123456', '12345678', '123456789', 'qwerty', 'abc123', 'letmein', 'welcome', 'admin',
  'iloveyou', 'monkey', 'dragon', 'football', 'benfica', 'sporting', 'porto', 'portugal', 'brasil', 'senha',
  'palavrapasse', 'master', 'sunshine', 'princess', 'qwertyuiop', '111111', '000000', '1q2w3e4r', 'azerty',
]);

/** Estimativa de força: devolve { score 0-4, bits, label, crackTime }. */
export function strength(pw) {
  if (!pw) return { score: 0, bits: 0, label: 'Vazia', crack: '—' };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  let bits = pw.length * Math.log2(pool || 1);
  const lower = pw.toLowerCase();
  if (COMMON.has(lower.replace(/[^a-z0-9]/g, ''))) bits = Math.min(bits, 10);
  if (/^(.)\1+$/.test(pw)) bits = Math.min(bits, 8);
  if (/(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|qwer|asdf|zxcv)/i.test(pw)) bits *= 0.75;
  if (/(.)\1\1/.test(pw)) bits *= 0.85;
  if (/^[A-Za-z]+\d{1,4}[!@#$%]?$/.test(pw)) bits *= 0.7;
  // frases-passe: estima por palavras
  const words = pw.split(/[-_ .]/).filter((w) => w.length >= 3);
  if (words.length >= 4 && words.every((w) => /^[A-Za-z]+\d?$/.test(w))) bits = Math.max(bits * 0.6, words.length * 10.5);
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Forte', 'Muito forte'];
  // 1e10 tentativas/s (ataque offline com GPU)
  const secs = Math.pow(2, bits) / 2 / 1e10;
  return { score, bits: Math.round(bits), label: labels[score], crack: humanTime(secs) };
}

function humanTime(s) {
  if (s < 1) return 'instantâneo';
  const units = [['séculos', 3.15e9], ['anos', 3.15e7], ['meses', 2.6e6], ['dias', 86400], ['horas', 3600], ['minutos', 60], ['segundos', 1]];
  for (const [n, v] of units) {
    if (s >= v) {
      const q = s / v;
      if (n === 'séculos' && q > 1e6) return 'milhões de séculos';
      return `${Math.round(q).toLocaleString('pt-PT')} ${n}`;
    }
  }
  return 'instantâneo';
}
