// Constrói: dist/web, dist/extension-chrome, dist/extension-firefox (+ .zip)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const src = path.join(root, 'src');
const cp = (a, b) => fs.cpSync(a, b, { recursive: true, filter: (f) => !f.endsWith('icon-1024.png') });

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

// Web / PWA
cp(src, path.join(dist, 'web'));

// Extensões
for (const target of ['chrome', 'firefox']) {
  const out = path.join(dist, `extension-${target}`);
  cp(path.join(root, 'extension'), out);
  cp(src, path.join(out, 'app'));
  fs.rmSync(path.join(out, 'app', 'sw.js'));
  fs.rmSync(path.join(out, 'app', 'manifest.webmanifest'));
  const html = path.join(out, 'app', 'index.html');
  fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace(/\s*<link rel="manifest"[^>]*>/, ''));
  if (target === 'firefox') {
    const mf = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    mf.background = { scripts: ['background.js'], type: 'module' };
    mf.permissions = mf.permissions.filter((p) => p !== 'offscreen');
    mf.browser_specific_settings = { gecko: { id: 'claritypass@claritydash', strict_min_version: '115.0' } };
    delete mf.commands._execute_action;
    mf.commands._execute_action = { suggested_key: { default: 'Ctrl+Shift+Y' } };
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(mf, null, 2));
    fs.rmSync(path.join(out, 'offscreen.html'));
    fs.rmSync(path.join(out, 'offscreen.js'));
  }
  try {
    execSync(`cd "${out}" && zip -qr "../claritypass-${target}-extension.zip" .`);
  } catch {
    console.warn('zip não disponível — pasta criada sem .zip');
  }
}
console.log('Build concluído em dist/');
