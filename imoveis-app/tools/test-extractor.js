// Testa assets/extract.js contra páginas reais guardadas (tools/fixtures/*.html.gz).
// Uso: node tools/test-extractor.js   (requer o pacote "playwright" com Chromium)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = path.join(__dirname, '..');
const ex = fs.readFileSync(path.join(root, 'app/src/main/assets/extract.js'), 'utf8');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/cases.json'), 'utf8'));

// Configuração de cada site extraída de Sources.kt (seletores e modo)
const src = fs.readFileSync(path.join(root, 'app/src/main/java/pt/imoradar/Sources.kt'), 'utf8');
function cfgFor(id) {
  const start = src.indexOf(`"${id}", `);
  const block = src.slice(start, src.indexOf(') {', start));
  const cfg = {};
  for (const k of ['card', 'link', 'title', 'price', 'location', 'allow']) {
    const m = new RegExp(k + '\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"').exec(block);
    if (m) cfg[k] = m[1].replace(/\\"/g, '"');
  }
  if (/strict = true/.test(block)) cfg.strict = true;
  const mode = /mode = Mode\.(\w+)/.exec(block);
  cfg.mode = mode ? mode[1].toLowerCase() : 'dom';
  return cfg;
}

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  for (const c of cases) {
    const html = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', c.file + '.html.gz'))).toString('utf8');
    const p = await b.newPage();
    await p.route('**/*', r => r.request().url() === c.url
      ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
      : r.abort());
    await p.goto(c.url, { waitUntil: 'domcontentloaded' });
    const o = JSON.parse(await p.evaluate(`(${ex})(${JSON.stringify(cfgFor(c.source))})`));
    const items = o.items || [];
    const frac = f => items.length ? items.filter(f).length / items.length : 0;
    const priceOk = i => i.priceNum || /\d/.test(i.price || '');
    const checks = [
      ['itens', items.length >= c.minItems, items.length],
      ['preço', !c.minWithPrice || frac(priceOk) >= c.minWithPrice, frac(priceOk).toFixed(2)],
      ['área', !c.minWithArea || frac(i => i.area || /m²|m2/.test(i.text || '')) >= c.minWithArea, frac(i => i.area || /m²|m2/.test(i.text || '')).toFixed(2)],
      ['local', !c.minWithLocation || frac(i => (i.location || '').length > 2) >= c.minWithLocation, frac(i => (i.location || '').length > 2).toFixed(2)],
      ['fim', !c.minWithEnd || frac(i => i.endDate) >= c.minWithEnd, frac(i => i.endDate).toFixed(2)],
      ['url', !c.urlPrefix || items.every(i => i.url.startsWith(c.urlPrefix)), (items.find(i => !i.url.startsWith(c.urlPrefix || '')) || {}).url || 'ok'],
      ['bloqueio', !c.expectBlocked || o.blocked === true, o.blocked],
    ];
    const bad = checks.filter(x => !x[1]);
    failed += bad.length ? 1 : 0;
    console.log(`${bad.length ? 'FALHOU' : 'ok    '} ${c.file.padEnd(11)} ` + checks.map(x => `${x[0]}=${x[2]}`).join(' '));
    if (process.env.VERBOSE) items.slice(0, 3).forEach(i => console.log('       ', JSON.stringify(i).slice(0, 300)));
    await p.close();
  }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
