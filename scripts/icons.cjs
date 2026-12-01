// Gera os PNG a partir de src/icons/icon.svg (usa o Chromium do Playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../src/icons/icon.svg'), 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const s of [16, 32, 48, 128, 192, 512, 1024]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{width:${s}px;height:${s}px;display:block}</style>${svg}`);
    await p.screenshot({ path: path.join(__dirname, `../src/icons/icon-${s}.png`), omitBackground: true });
  }
  await b.close();
})();
