// Importação de LastPass, Google Password Manager, Chrome/Edge/Brave/Opera, Firefox, Safari/Apple,
// Bitwarden (CSV/JSON), 1Password, Dashlane, KeePass/KeePassXC, ClarityPass e CSV genérico.
import { parseCSVObjects, toCSV } from './csv.js';
import { newItem, hostOf } from './vault.js';

export const SOURCES = [
  {
    id: 'lastpass', name: 'LastPass', accept: '.csv',
    help: 'LastPass (web ou extensão) → Opções avançadas → Exportar → ficheiro CSV. Introduza a password mestra do LastPass e guarde o ficheiro "lastpass_export.csv".',
  },
  {
    id: 'google', name: 'Google Password Manager', accept: '.csv',
    help: 'Abra passwords.google.com (ou chrome://password-manager) → Definições → Exportar passwords → Transferir ficheiro. Será criado "Google Passwords.csv".',
  },
  { id: 'chrome', name: 'Chrome / Edge / Brave / Opera', accept: '.csv', help: 'Definições → Passwords (ou Gestor de passwords) → ⋮ → Exportar passwords.' },
  { id: 'firefox', name: 'Firefox', accept: '.csv', help: 'about:logins → ⋯ → Exportar inícios de sessão.' },
  { id: 'apple', name: 'Safari / Apple Passwords', accept: '.csv', help: 'Safari → Definições → Passwords → ⋯ → Exportar todas as passwords (ou app Passwords → Ficheiro → Exportar).' },
  { id: 'bitwarden', name: 'Bitwarden', accept: '.csv,.json', help: 'Bitwarden → Ferramentas → Exportar cofre → formato .json ou .csv (não cifrado).' },
  { id: '1password', name: '1Password', accept: '.csv', help: '1Password → Ficheiro → Exportar → CSV.' },
  { id: 'dashlane', name: 'Dashlane', accept: '.csv', help: 'Dashlane → Definições → Exportar dados → CSV (credentials.csv).' },
  { id: 'keepass', name: 'KeePass / KeePassXC', accept: '.csv', help: 'Base de dados → Exportar → CSV.' },
  { id: 'claritypass', name: 'Backup ClarityPass', accept: '.json,.csv', help: 'Ficheiro exportado a partir desta app (cifrado ou não).' },
  { id: 'generic', name: 'CSV genérico (deteção automática)', accept: '.csv', help: 'Qualquer CSV com colunas como name/title, url, username/login, password, notes, totp.' },
];

const decodeHtml = (s) => (s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

function pick(rec, ...keys) {
  for (const k of keys) {
    const v = rec[k.toLowerCase()];
    if (v != null && String(v).trim() !== '') return String(v);
  }
  return '';
}

function loginItem({ name, url, username, password, notes, totp, folder, favorite }) {
  const urls = (url || '').split(/[\n,]\s*(?=[a-z]+:\/\/|www\.)/i).map((u) => u.trim()).filter(Boolean);
  return newItem('login', {
    name: name || hostOf(urls[0]) || username || 'Sem nome',
    notes: notes || '',
    favorite: !!favorite,
    _folder: folder || '',
    fields: { username: username || '', password: password || '', urls: urls.length ? urls : [''], totp: totp || '' },
  });
}

// ---------- LastPass ----------
const LP_CARD = { 'name on card': 'cardholder', type: 'brand', number: 'number', 'security code': 'cvv' };
const LP_IDENT = {
  title: 'title', 'first name': 'firstName', 'last name': 'lastName', 'email address': 'email', phone: 'phone',
  'evening phone': 'phone', 'mobile phone': 'phone', company: 'company', 'address 1': 'address1', 'address 2': 'address2',
  'city / town': 'city', state: 'state', 'zip / postal code': 'postalCode', country: 'country', birthday: 'birthDate',
  'social security number': 'idNumber', 'number': 'idNumber',
};
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function parseLastPassNote(extra) {
  const lines = extra.split(/\r?\n/);
  const kv = {};
  let notesIdx = -1;
  lines.forEach((l, i) => {
    if (notesIdx >= 0) return;
    const m = l.match(/^([^:]+):(.*)$/);
    if (m) {
      const k = m[1].trim().toLowerCase();
      if (k === 'notes') { notesIdx = i; kv.notes = [m[2], ...lines.slice(i + 1)].join('\n').trim(); } else kv[k] = m[2].trim();
    }
  });
  return kv;
}

function fromLastPass(records) {
  return records.map((r) => {
    const url = decodeHtml(r.url);
    const name = decodeHtml(r.name);
    const folder = decodeHtml(r.grouping).replace(/\\/g, '/');
    const favorite = r.fav === '1';
    const extra = r.extra || '';
    if (url === 'http://sn') {
      const m = extra.match(/^NoteType:(.+)$/m);
      const type = m ? m[1].trim().toLowerCase() : '';
      if (type === 'credit card' || type === 'payment card') {
        const kv = parseLastPassNote(extra);
        const it = newItem('card', { name, favorite, _folder: folder, notes: kv.notes || '' });
        for (const [k, f] of Object.entries(LP_CARD)) if (kv[k]) it.fields[f] = kv[k];
        const exp = kv['expiration date'] || '';
        const em = exp.match(/([A-Za-z]+)\s*,\s*(\d{4})/);
        if (em) { it.fields.expMonth = String(MONTHS.indexOf(em[1].toLowerCase()) + 1 || ''); it.fields.expYear = em[2]; }
        return it;
      }
      if (type === 'address') {
        const kv = parseLastPassNote(extra);
        const it = newItem('identity', { name, favorite, _folder: folder, notes: kv.notes || '' });
        for (const [k, f] of Object.entries(LP_IDENT)) if (kv[k] && !it.fields[f]) it.fields[f] = kv[k];
        return it;
      }
      if (type) {
        // Outros tipos (Licença de condução, Passaporte, Wi-Fi, Base de dados…): guardados como nota com campos.
        const kv = parseLastPassNote(extra);
        const it = newItem('note', { name, favorite, _folder: folder, notes: kv.notes || '' });
        it.customFields = Object.entries(kv)
          .filter(([k]) => !['notetype', 'language', 'notes'].includes(k))
          .map(([k, v]) => ({ name: k.replace(/\b\w/g, (c) => c.toUpperCase()), value: v, hidden: /password|pin|code|number/i.test(k) }));
        it.customFields.unshift({ name: 'Tipo', value: m[1].trim(), hidden: false });
        return it;
      }
      return newItem('note', { name, favorite, _folder: folder, notes: extra });
    }
    return loginItem({ name, url, username: r.username, password: r.password, notes: extra, totp: r.totp, folder, favorite });
  });
}

// ---------- Bitwarden JSON ----------
function fromBitwardenJSON(json) {
  const folders = Object.fromEntries((json.folders || []).map((f) => [f.id, f.name]));
  return (json.items || []).map((b) => {
    const folder = folders[b.folderId] || '';
    const common = { name: b.name || '', notes: b.notes || '', favorite: !!b.favorite, _folder: folder };
    const custom = (b.fields || []).map((f) => ({ name: f.name || '', value: f.value || '', hidden: f.type === 1 }));
    let it;
    if (b.type === 1) {
      it = loginItem({ ...common, folder, url: (b.login?.uris || []).map((u) => u.uri).join(', '), username: b.login?.username, password: b.login?.password, totp: b.login?.totp });
    } else if (b.type === 3) {
      const c = b.card || {};
      it = newItem('card', { ...common, fields: { cardholder: c.cardholderName || '', brand: c.brand || '', number: c.number || '', expMonth: c.expMonth || '', expYear: c.expYear || '', cvv: c.code || '' } });
    } else if (b.type === 4) {
      const d = b.identity || {};
      it = newItem('identity', { ...common, fields: {
        title: d.title || '', firstName: d.firstName || '', lastName: d.lastName || '', email: d.email || '', phone: d.phone || '',
        company: d.company || '', address1: d.address1 || '', address2: d.address2 || '', city: d.city || '', state: d.state || '',
        postalCode: d.postalCode || '', country: d.country || '', idNumber: d.ssn || '', passport: d.passportNumber || '', license: d.licenseNumber || '',
      } });
    } else it = newItem('note', common);
    it.customFields = custom;
    return it;
  });
}

// ---------- Genérico (CSV) ----------
function fromGenericCSV(records, source) {
  return records.map((r) => {
    const type = pick(r, 'type').toLowerCase();
    if (source === 'bitwarden' && type === 'note') {
      return newItem('note', { name: pick(r, 'name'), notes: pick(r, 'notes'), _folder: pick(r, 'folder'), favorite: pick(r, 'favorite') === '1' });
    }
    if (source === 'claritypass' && type && type !== 'login') {
      let fields = {};
      try { fields = JSON.parse(pick(r, 'fields') || '{}'); } catch { /* ignora */ }
      return newItem(type, { name: pick(r, 'name'), notes: pick(r, 'notes'), _folder: pick(r, 'folder'), favorite: pick(r, 'favorite') === '1', fields });
    }
    let username = pick(r, 'username', 'login_username', 'login name', 'login', 'user', 'email', 'user name', 'username2');
    return loginItem({
      name: pick(r, 'name', 'title', 'account', 'item name', 'site'),
      url: pick(r, 'url', 'login_uri', 'web site', 'website', 'uri', 'urls', 'login url', 'origin', 'hostname'),
      username,
      password: pick(r, 'password', 'login_password', 'pass'),
      notes: pick(r, 'notes', 'note', 'comments', 'extra', 'comment'),
      totp: pick(r, 'totp', 'login_totp', 'otpauth', 'otp', 'otpsecret', 'otp secret', 'one-time password', '2fa'),
      folder: pick(r, 'folder', 'group', 'grouping', 'category', 'tags', 'vault'),
      favorite: ['1', 'true', 'yes'].includes(pick(r, 'favorite', 'fav').toLowerCase()),
    });
  });
}

/** Deteta a origem a partir dos cabeçalhos do CSV. */
export function detectSource(headers) {
  const h = new Set(headers);
  if (h.has('extra') && h.has('grouping') && h.has('url')) return 'lastpass';
  if (h.has('login_uri') && h.has('login_password')) return 'bitwarden';
  if (h.has('httprealm') || h.has('formactionorigin')) return 'firefox';
  if (h.has('otpsecret') || h.has('username2')) return 'dashlane';
  if (h.has('fields') && h.has('type') && h.has('folder') && h.has('updated')) return 'claritypass';
  if (h.size <= 5 && h.has('name') && h.has('url') && h.has('username') && h.has('password')) return 'google';
  return 'generic';
}

/**
 * Lê o conteúdo de um ficheiro exportado e devolve { source, items, encrypted }.
 * Se for um backup cifrado do ClarityPass, devolve { encrypted: record }.
 */
export function parseImport(text, hint = 'auto') {
  // texto copiado de uma página do LastPass (export antigo mostrado no browser)
  if (/^\s*<(!doctype|html|pre|body)/i.test(text)) {
    text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const json = JSON.parse(trimmed);
    if (json.format === 'claritypass-encrypted' && json.vault) return { source: 'claritypass', encrypted: json.vault, items: [] };
    if (json.wrappedKey && json.kdf) return { source: 'claritypass', encrypted: json, items: [] };
    if (json.format === 'claritypass') {
      return { source: 'claritypass', items: (json.items || []).map((i) => ({ ...newItem(i.type, i), _folder: (json.folders || []).find((f) => f.id === i.folder)?.name || '' })) };
    }
    if (json.encrypted) throw new Error('Este ficheiro do Bitwarden está cifrado. Exporte em formato .json (não cifrado).');
    if (json.items) return { source: 'bitwarden', items: fromBitwardenJSON(json) };
    throw new Error('Formato JSON não reconhecido.');
  }
  const { headers, records } = parseCSVObjects(text);
  if (!headers.length) throw new Error('Ficheiro vazio.');
  if (!headers.some((h) => ['password', 'login_password', 'pass', 'url', 'extra', 'name', 'title'].includes(h))) {
    throw new Error(`Não encontrei as colunas esperadas. Primeira linha lida: "${headers.join(', ').slice(0, 120)}". Confirme que é o CSV exportado (a 1.ª linha do LastPass é: url,username,password,totp,extra,name,grouping,fav).`);
  }
  let source = detectSource(headers);
  if (hint !== 'auto' && hint !== 'generic' && source === 'generic') source = hint;
  const items = source === 'lastpass' ? fromLastPass(records) : fromGenericCSV(records, source);
  return { source, items: items.filter((i) => i.name || i.fields.username || i.fields.password || i.notes) };
}

/** Remove duplicados (mesmo site + utilizador + password) face aos itens já existentes. */
export function dedupe(existing, incoming) {
  const key = (i) => i.type === 'login'
    ? `L|${hostOf(i.fields.urls?.[0])}|${i.fields.username}|${i.fields.password}`
    : `${i.type}|${i.name}|${JSON.stringify(i.fields)}|${i.notes}`;
  const seen = new Set(existing.filter((i) => !i.deleted).map(key));
  const out = [];
  let dup = 0;
  for (const it of incoming) {
    const k = key(it);
    if (seen.has(k)) { dup++; continue; }
    seen.add(k);
    out.push(it);
  }
  return { items: out, duplicates: dup };
}

/** Exporta para CSV (compatível com LastPass/Google/Bitwarden genérico). */
export function exportCSV(vault) {
  const fname = (id) => vault.folders.find((f) => f.id === id)?.name || '';
  const rows = vault.items.filter((i) => !i.deleted).map((i) => ({
    type: i.type,
    name: i.name,
    url: i.type === 'login' ? (i.fields.urls || []).filter(Boolean).join(', ') : '',
    username: i.fields.username || '',
    password: i.fields.password || '',
    totp: i.fields.totp || '',
    notes: i.notes || '',
    folder: fname(i.folder),
    favorite: i.favorite ? '1' : '0',
    fields: i.type === 'login' ? '' : JSON.stringify(i.fields),
    updated: new Date(i.updated).toISOString(),
  }));
  return toCSV(['type', 'name', 'url', 'username', 'password', 'totp', 'notes', 'folder', 'favorite', 'fields', 'updated'], rows);
}
