import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// Phone remote: a small page plus a JSON API, reachable only on the local network and only with the pairing token.
let server = null, token = '', last = {}, port = 0;
const clients = new Set(), fails = new Map();
const CMDS = new Set(['toggle', 'next', 'prev', 'seek', 'volume', 'shuffle', 'repeat', 'jump', 'play', 'queue']);

export const newToken = () => randomBytes(24).toString('base64url');
const ok = (t) => { const a = Buffer.from(String(t || '')), b = Buffer.from(token); return a.length === b.length && b.length > 0 && timingSafeEqual(a, b); };

export function addresses() {
  const all = Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ n, ip: a.address })));
  const score = (a) => (/virtual|vethernet|wsl|vmware|hyper|docker|vpn|tailscale|radmin|hamachi/i.test(a.n) ? 2 : 0) + (/^192\.168\./.test(a.ip) ? 0 : 1);
  return all.sort((a, b) => score(a) - score(b)).map((a) => a.ip);
}

export function pushState(s) {
  last = s;
  const line = `data: ${JSON.stringify(s)}\n\n`;
  for (const c of clients) c.write(line);
}

export async function startRemote({ page, port: p, tok, onCommand, onSearch, onCover, host = '0.0.0.0' }) {
  await stopRemote();
  token = tok; port = p;
  const html = fs.readFileSync(page);
  const json = (res, code, body) => res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
  const s = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'GET' && u.pathname === '/') {
        res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' https: data:; frame-ancestors 'none'");
        return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'no-referrer' }).end(html);
      }
      if (!u.pathname.startsWith('/api/')) return json(res, 404, {});
      const who = req.socket.remoteAddress, f = fails.get(who);
      if (f && f.n > 20 && Date.now() < f.until) return json(res, 429, { error: 'Too many tries' });
      if (!ok(req.headers['x-token'] || u.searchParams.get('t'))) {
        fails.set(who, { n: (f?.n || 0) + 1, until: Date.now() + 60e3 });
        return json(res, 401, { error: 'Scan the code again' });
      }
      fails.delete(who);
      if (u.pathname === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(last)}\n\n`);
        clients.add(res);
        const beat = setInterval(() => res.write(': hi\n\n'), 20000);
        return res.on('close', () => { clients.delete(res); clearInterval(beat); });
      }
      if (u.pathname === '/api/search') return json(res, 200, onSearch(String(u.searchParams.get('q') || '').slice(0, 100)));
      if (u.pathname === '/api/cover') {
        const file = await onCover(u.searchParams.get('id'));
        if (!file) return json(res, 404, {});
        return res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600' }).end(fs.readFileSync(file));
      }
      if (u.pathname === '/api/cmd' && req.method === 'POST') {
        let body = '';
        for await (const c of req) { body += c; if (body.length > 4000) return json(res, 413, {}); }
        const { cmd, value } = JSON.parse(body);
        if (!CMDS.has(cmd)) return json(res, 400, { error: 'Unknown command' });
        onCommand(cmd, value);
        return json(res, 200, { ok: true });
      }
      json(res, 404, {});
    } catch { if (!res.headersSent) json(res, 400, { error: 'Bad request' }); else res.end(); }
  });
  await new Promise((yes, no) => { s.once('error', no); s.listen(p, host, yes); });
  server = s;
}
export async function stopRemote() {
  if (!server) return;
  for (const c of clients) c.end();
  clients.clear();
  const s = server; server = null;
  s.closeAllConnections();
  await new Promise((r) => s.close(r));
}
export const remoteUrl = (ip) => `http://${ip}:${port}/#${token}`;
export const remoteRunning = () => !!server;
