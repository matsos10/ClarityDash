#!/usr/bin/env node
// Servidor ClarityPass: sincronização do cofre cifrado + alojamento da versão web.
// Sem dependências. O servidor nunca vê passwords: guarda apenas o cofre cifrado e um hash do hash de autenticação.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '8787', 10);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const WEB_DIR = path.resolve(process.env.WEB_DIR || path.join(__dirname, '..', 'src'));
const TOKEN_TTL = 30 * 864e5;
const MAX_BODY = 20 * 1024 * 1024;

fs.mkdirSync(path.join(DATA_DIR, 'users'), { recursive: true });

const emailId = (email) => crypto.createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');
const userFile = (id) => path.join(DATA_DIR, 'users', `${id}.json`);
const readUser = (id) => { try { return JSON.parse(fs.readFileSync(userFile(id), 'utf8')); } catch { return null; } };
const writeUser = (id, u) => {
  const tmp = `${userFile(id)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(u));
  fs.renameSync(tmp, userFile(id));
};

function hashAuth(authHash, salt = crypto.randomBytes(16).toString('base64')) {
  const h = crypto.scryptSync(String(authHash), salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64');
  return { salt, h };
}
function verifyAuth(authHash, stored) {
  const { h } = hashAuth(authHash, stored.salt);
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(stored.h));
}
const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');

// limitação de tentativas de login por IP+email
const attempts = new Map();
function rateLimited(key) {
  const now = Date.now();
  const a = (attempts.get(key) || []).filter((t) => now - t < 15 * 60e3);
  attempts.set(key, a);
  return a.length >= 10;
}

function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Pedido demasiado grande'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('JSON inválido'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function issueToken(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  user.tokens = (user.tokens || []).filter((t) => t.exp > now).slice(-20);
  user.tokens.push({ h: tokenHash(token), exp: now + TOKEN_TTL });
  return token;
}

function authUser(req) {
  const m = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  if (!m) return null;
  const email = req.headers['x-user'];
  const th = tokenHash(m[1]);
  // procura pelo índice de tokens
  const idx = readIndex();
  const id = idx[th] || (email ? emailId(email) : null);
  if (!id) return null;
  const user = readUser(id);
  if (!user || !(user.tokens || []).some((t) => t.h === th && t.exp > Date.now())) return null;
  return { id, user };
}

const indexFile = path.join(DATA_DIR, 'tokens.json');
function readIndex() { try { return JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { return {}; } }
function indexToken(token, id) {
  const idx = readIndex();
  idx[tokenHash(token)] = id;
  fs.writeFileSync(indexFile, JSON.stringify(idx));
}

const validEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length < 200;
const validVault = (v) => v && v.kdf && v.wrappedKey && v.data && typeof v.data.ct === 'string';

async function handleApi(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  const ip = req.socket.remoteAddress;

  if (route === 'GET /api/health') return send(res, 200, { ok: true });

  if (route === 'GET /api/prelogin') {
    const u = readUser(emailId(url.searchParams.get('email') || ''));
    if (!u) return send(res, 404, { error: 'Conta não encontrada.' });
    return send(res, 200, { kdf: u.kdf });
  }

  if (route === 'POST /api/register') {
    const b = await readBody(req);
    if (!validEmail(b.email) || typeof b.authHash !== 'string' || !validVault(b.vault)) return send(res, 400, { error: 'Dados inválidos.' });
    const id = emailId(b.email);
    if (readUser(id)) return send(res, 409, { error: 'Já existe uma conta com este email.' });
    const user = { email: b.email.trim().toLowerCase(), auth: hashAuth(b.authHash), kdf: b.vault.kdf, vault: b.vault, rev: 1, created: Date.now(), tokens: [] };
    const token = issueToken(user);
    writeUser(id, user);
    indexToken(token, id);
    return send(res, 200, { token, rev: user.rev });
  }

  if (route === 'POST /api/login') {
    const b = await readBody(req);
    const key = `${ip}|${b.email}`;
    if (rateLimited(key)) return send(res, 429, { error: 'Demasiadas tentativas. Tente daqui a 15 minutos.' });
    const id = emailId(b.email || '');
    const user = readUser(id);
    if (!user || typeof b.authHash !== 'string' || !verifyAuth(b.authHash, user.auth)) {
      attempts.get(key).push(Date.now());
      return send(res, 401, { error: 'Email ou password mestra incorretos.' });
    }
    const token = issueToken(user);
    writeUser(id, user);
    indexToken(token, id);
    return send(res, 200, { token, rev: user.rev });
  }

  const auth = authUser(req);
  if (!auth) return send(res, 401, { error: 'Sessão expirada. Inicie sessão novamente.' });
  const { id, user } = auth;

  if (route === 'GET /api/vault') return send(res, 200, { vault: user.vault, rev: user.rev });

  if (route === 'PUT /api/vault') {
    const b = await readBody(req);
    if (!validVault(b.vault)) return send(res, 400, { error: 'Cofre inválido.' });
    if (b.baseRev !== user.rev) return send(res, 409, { error: 'Conflito: o cofre mudou noutro dispositivo.', rev: user.rev });
    // mudança de password mestra: atualiza o hash de autenticação
    if (b.kdf && b.kdf.salt !== user.kdf.salt && typeof b.authHash === 'string') {
      user.kdf = b.kdf;
      user.auth = hashAuth(b.authHash);
    }
    user.vault = b.vault;
    user.rev += 1;
    user.updated = Date.now();
    writeUser(id, user);
    return send(res, 200, { rev: user.rev });
  }

  if (route === 'DELETE /api/account') {
    fs.rmSync(userFile(id), { force: true });
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Não encontrado.' });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(WEB_DIR, path.normalize(p));
  if (!file.startsWith(WEB_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; connect-src *; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
  });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') return send(res, 204, {});
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    return send(res, e.status || 500, { error: e.status ? e.message : 'Erro interno.' });
  }
});

server.listen(PORT, () => console.log(`ClarityPass a correr em http://localhost:${PORT}  (dados: ${DATA_DIR})`));
export default server;
