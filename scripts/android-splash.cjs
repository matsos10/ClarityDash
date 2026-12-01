// Substitui os ecrãs de arranque por fundo escuro + ícone ClarityPass
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../src/icons/icon.svg'), 'utf8');
  const res = path.join(__dirname, '../mobile/android/app/src/main/res');
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const d of fs.readdirSync(res).filter((x) => x.startsWith('drawable'))) {
    const f = path.join(res, d, 'splash.png');
    if (!fs.existsSync(f)) continue;
    const buf = fs.readFileSync(f);
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    const s = Math.round(Math.min(w, h) * 0.28);
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>html,body{margin:0;background:#0e1118;height:100%;display:grid;place-items:center}div{width:${s}px;height:${s}px}svg{width:100%;height:100%}</style><div>${svg}</div>`);
    await p.screenshot({ path: f });
  }
  await b.close();
})();
