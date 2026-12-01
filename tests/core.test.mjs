import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { Vault, newItem, mergeData, matchesUrl } = await import('../src/core/vault.js');
const { parseImport, dedupe, exportCSV } = await import('../src/core/importers.js');
const { generatePassword, strength } = await import('../src/core/generator.js');
const { totpCode } = await import('../src/core/totp.js');
const { audit } = await import('../src/core/health.js');

test('criar, bloquear e desbloquear cofre', async () => {
  mem.clear();
  const v = new Vault();
  await v.create('correct horse battery staple', { iterations: 1000 });
  await v.upsertItem(newItem('login', { name: 'Gmail', fields: { username: 'a@b.pt', password: 'x1', urls: ['https://mail.google.com'] } }));
  v.lock();
  await assert.rejects(new Vault().unlock('errada'), /incorreta/);
  const v2 = await new Vault().unlock('correct horse battery staple');
  assert.equal(v2.items[0].name, 'Gmail');
  const raw = JSON.stringify(JSON.parse(mem.get('claritypass.vault')));
  assert.ok(!raw.includes('Gmail') && !raw.includes('a@b.pt'), 'nada em claro no armazenamento');
  // histórico de passwords
  const it = structuredClone(v2.items[0]); it.fields.password = 'x2';
  await v2.upsertItem(it);
  assert.equal(v2.getItem(it.id).history[0].password, 'x1');
  // mudar password mestra
  await v2.changeMasterPassword('correct horse battery staple', 'nova-password-123', 1000);
  await new Vault().unlock('nova-password-123');
  // desbloqueio por chave (sessão / biometria)
  const v3 = await new Vault().unlockWithKey(v2.exportKey());
  assert.equal(v3.items.length, 1);
});

test('fusão de dados (sincronização)', () => {
  const a = { items: [{ id: '1', name: 'A', updated: 1 }, { id: '2', name: 'B', updated: 5 }], folders: [], tombstones: {} };
  const b = { items: [{ id: '1', name: 'A2', updated: 3 }], folders: [], tombstones: { 2: Date.now() } };
  const m = mergeData(a, b);
  assert.deepEqual(m.items.map((i) => i.name), ['A2']);
});

test('importação LastPass', () => {
  const csv = `url,username,password,totp,extra,name,grouping,fav
https://www.facebook.com/,joao@mail.pt,"p,ass""1",,nota aqui,Facebook,Social,1
http://sn,,,,"NoteType:Credit Card
Language:pt-PT
Name on Card:João Silva
Type:Visa
Number:4111111111111111
Security Code:123
Start Date:,
Expiration Date:March,2028
Notes:cartão principal",Visa,Finanças,0
http://sn,,,,"Wi-Fi casa: abc123
linha 2",Nota Wifi,,0
https://x.com,me,pw,JBSWY3DPEHPK3PXP,,X &amp; Twitter,Social\\Sub,0`;
  const r = parseImport(csv, 'lastpass');
  assert.equal(r.source, 'lastpass');
  assert.equal(r.items.length, 4);
  const [fb, card, note, x] = r.items;
  assert.equal(fb.fields.password, 'p,ass"1');
  assert.equal(fb.favorite, true);
  assert.equal(fb._folder, 'Social');
  assert.equal(card.type, 'card');
  assert.equal(card.fields.number, '4111111111111111');
  assert.equal(card.fields.expMonth, '3');
  assert.equal(card.fields.expYear, '2028');
  assert.equal(card.notes, 'cartão principal');
  assert.equal(note.type, 'note');
  assert.match(note.notes, /linha 2/);
  assert.equal(x.name, 'X & Twitter');
  assert.equal(x.fields.totp, 'JBSWY3DPEHPK3PXP');
  assert.equal(x._folder, 'Social/Sub');
});

test('importação Google / Chrome', () => {
  const csv = `name,url,username,password,note
accounts.google.com,https://accounts.google.com/signin,eu@gmail.com,segredo!,
netflix.com,https://www.netflix.com/login,eu@gmail.com,n3tfl1x,conta família`;
  const r = parseImport(csv, 'google');
  assert.equal(r.source, 'google');
  assert.equal(r.items.length, 2);
  assert.equal(r.items[1].notes, 'conta família');
  assert.equal(r.items[1].fields.urls[0], 'https://www.netflix.com/login');
});

test('importação Firefox, Bitwarden JSON e dedupe', () => {
  const ff = `"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"
"https://github.com","dev","gh!","","https://github.com","{1}","1","1","1"`;
  assert.equal(parseImport(ff).source, 'firefox');
  const bw = { folders: [{ id: 'f', name: 'Trabalho' }], items: [{ type: 1, name: 'Slack', folderId: 'f', login: { username: 'u', password: 'p', uris: [{ uri: 'https://slack.com' }] } }, { type: 2, name: 'Nota', notes: 'olá' }] };
  const r = parseImport(JSON.stringify(bw));
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0]._folder, 'Trabalho');
  const d = dedupe(r.items, r.items);
  assert.equal(d.duplicates, 2);
});

test('exportação CSV volta a importar', async () => {
  mem.clear();
  const v = new Vault();
  await v.create('pw-pw-pw-pw', { iterations: 1000 });
  await v.addItems([newItem('login', { name: 'A', fields: { username: 'u', password: 'p,"q', urls: ['https://a.pt'] } }), newItem('card', { name: 'C', fields: { number: '4111' } })]);
  const r = parseImport(exportCSV(v));
  assert.equal(r.source, 'claritypass');
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].fields.password, 'p,"q');
  assert.equal(r.items[1].fields.number, '4111');
});

test('gerador e força', () => {
  const p = generatePassword({ length: 32 });
  assert.equal(p.length, 32);
  assert.match(p, /\d/); assert.match(p, /[A-Z]/); assert.match(p, /[^A-Za-z0-9]/);
  const pp = generatePassword({ mode: 'passphrase', words: 5 });
  assert.equal(pp.split('-').length, 5);
  assert.equal(generatePassword({ mode: 'pin', pinLength: 6 }).length, 6);
  assert.ok(strength('123456').score === 0);
  assert.ok(strength(p).score === 4);
});

test('TOTP (vetor RFC 6238)', async () => {
  // segredo "12345678901234567890" em base32
  const r = await totpCode('otpauth://totp/x?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8', 59000);
  assert.equal(r.code, '94287082');
});

test('auditoria e correspondência de URL', () => {
  const a = newItem('login', { fields: { password: '123456', urls: ['http://a.com'] } });
  const b = newItem('login', { fields: { password: '123456', urls: ['https://login.b.co.uk'] } });
  const r = audit([a, b]);
  assert.equal(r.weak.length, 2); assert.equal(r.reused.length, 2); assert.equal(r.insecure.length, 1);
  assert.ok(matchesUrl(b, 'https://www.b.co.uk/x'));
  assert.ok(!matchesUrl(b, 'https://c.co.uk'));
});

test('LastPass gravado no Excel (;), HTML e erro claro', () => {
  const semi = 'url;username;password;totp;extra;name;grouping;fav\r\nhttps://a.pt;eu;p,w;;;A;Pasta;0\r\n';
  const r = parseImport(semi);
  assert.equal(r.source, 'lastpass');
  assert.equal(r.items[0].fields.password, 'p,w');
  const html = '<html><body><pre>url,username,password,totp,extra,name,grouping,fav<br>https://b.pt,eu,a&amp;b,,,B,,0</pre></body></html>';
  assert.equal(parseImport(html).items[0].fields.password, 'a&b');
  assert.throws(() => parseImport('ola,mundo\n1,2'), /colunas esperadas/);
});
