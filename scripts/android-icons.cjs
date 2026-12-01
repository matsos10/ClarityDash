// Gera os ícones do launcher Android a partir de src/icons/icon.svg
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../src/icons/icon.svg'), 'utf8');
  const res = path.join(__dirname, '../mobile/android/app/src/main/res');
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [d, s] of Object.entries(sizes)) {
    for (const [name, radius] of [['ic_launcher', '22%'], ['ic_launcher_round', '50%'], ['ic_launcher_foreground', '0']]) {
      const size = name === 'ic_launcher_foreground' ? Math.round(s * 2.25) : s;
      await p.setViewportSize({ width: size, height: size });
      const inner = name === 'ic_launcher_foreground' ? `<div style="width:${size}px;height:${size}px;display:grid;place-items:center"><div style="width:${s * 1.3}px;height:${s * 1.3}px">${svg}</div></div>` : `<div style="width:${s}px;height:${s}px;border-radius:${radius};overflow:hidden">${svg}</div>`;
      await p.setContent(`<style>html,body{margin:0;background:transparent}svg{width:100%;height:100%;display:block}</style>${inner}`);
      const dir = path.join(res, `mipmap-${d}`);
      fs.mkdirSync(dir, { recursive: true });
      await p.screenshot({ path: path.join(dir, `${name}.png`), omitBackground: true });
    }
  }
  await b.close();
  const bg = path.join(res, 'values/ic_launcher_background.xml');
  if (fs.existsSync(bg)) fs.writeFileSync(bg, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#4F46E5</color>\n</resources>\n');
})();
