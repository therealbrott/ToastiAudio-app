import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { nativeImage, net } from 'electron';
import ffmpegStatic from 'ffmpeg-static';
import { MIME, extOf, isAudio } from './formats.js';
import { localOk } from './safe.js';

// ffmpeg goes by content, not by name. Formats that can point at other files or addresses are left out on purpose.
const FORMATS = 'aac,ac3,eac3,adx,aea,aiff,alaw,amr,amrnb,amrwb,ape,asf,asf_o,au,caf,dsf,dts,dtshd,flac,gsm,iff,libgme,libopenmpt,matroska,mlp,mov,mp3,mpc,mpc8,mpeg,ogg,oma,rm,shn,tak,truehd,tta,voc,w64,wav,wv';
const input = (file) => ['-format_whitelist', FORMATS, '-protocol_whitelist', 'file', '-i', 'file:' + file];

const FFMPEG = ffmpegStatic.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
const hash = (s) => createHash('sha1').update(s).digest('hex');
let cacheDir, getLimitMB, trackOf;
const jobs = new Map();

export function initMedia(dir, limitMB, findTrack) {
  cacheDir = dir; getLimitMB = limitMB; trackOf = findTrack;
  fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'covers'), { recursive: true });
}

function ffmpeg(args, { stdout = false } = {}) {
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { windowsHide: true, stdio: ['ignore', stdout ? 'pipe' : 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
  p.finished = new Promise((ok, no) => {
    p.on('error', no);
    p.on('close', (c) => (c === 0 ? ok() : no(new Error(err.trim() || `ffmpeg exited with ${c}`))));
  });
  p.finished.catch(() => {});
  return p;
}

async function trimAudioCache(keep) {
  const dir = path.join(cacheDir, 'audio');
  const files = [];
  for (const n of await fsp.readdir(dir)) {
    const f = path.join(dir, n);
    try { const s = await fsp.stat(f); files.push({ f, size: s.size, at: s.atimeMs }); } catch {}
  }
  let total = files.reduce((n, x) => n + x.size, 0);
  const limit = getLimitMB() * 1e6;
  for (const x of files.sort((a, b) => a.at - b.at)) {
    if (total <= limit) break;
    if (x.f === keep || x.f.endsWith('.part')) continue;
    try { await fsp.unlink(x.f); total -= x.size; } catch {}
  }
}

// Decodes once to FLAC in the cache, so seeking works for every format.
export async function decoded(file) {
  const st = await fsp.stat(file);
  const out = path.join(cacheDir, 'audio', hash(file + st.mtimeMs) + '.flac');
  if (fs.existsSync(out)) { const now = new Date(); fsp.utimes(out, now, now).catch(() => {}); return out; }
  if (!jobs.has(out)) {
    jobs.set(out, (async () => {
      try {
        await ffmpeg(['-y', ...input(file), '-vn', '-map', '0:a:0', '-ac', '2', '-c:a', 'flac', '-compression_level', '0', '-f', 'flac', out + '.part']).finished;
        await fsp.rename(out + '.part', out);
        trimAudioCache(out).catch(() => {});
        return out;
      } catch (e) { fsp.unlink(out + '.part').catch(() => {}); throw e; }
      finally { jobs.delete(out); }
    })());
  }
  return jobs.get(out);
}

async function serve(file, type, req) {
  const { size } = await fsp.stat(file);
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  let start = 0, end = size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(+m[2], end); } else start = Math.max(0, size - +m[2]);
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    status = 206;
  }
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1) };
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status, headers });
}

const FOLDER_ART = ['cover', 'folder', 'front', 'album', 'albumart'];
async function rawCover(file) {
  const t = trackOf(file);
  if (t?.artUrl) try { const r = await net.fetch(t.artUrl, { signal: AbortSignal.timeout(10000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); } catch { if (!t.hasArt) throw new Error('offline'); }
  if (t && !t.hasArt) return null; // whatever is in the file or folder is not this song's picture
  try {
    const { parseFile, selectCover } = await import('music-metadata');
    const pic = selectCover((await parseFile(file, { duration: false })).common.picture);
    if (pic?.data?.length) return Buffer.from(pic.data);
  } catch {}
  try {
    const dir = path.dirname(file);
    const art = (await fsp.readdir(dir)).find((n) => /\.(jpe?g|png)$/i.test(n) && FOLDER_ART.includes(n.replace(/\.[^.]+$/, '').toLowerCase()));
    if (art) return await fsp.readFile(path.join(dir, art));
  } catch {}
  return null;
}
export const forgetArt = (file) => Promise.all([96, 320, 512, 640].flatMap((s) => ['none', 'jpg'].map((e) => fsp.rm(path.join(cacheDir, 'covers', `${hash(file)}-${s}.${e}`), { force: true }))));

let active = 0; const waiting = [];
async function limited(fn) {
  if (active >= 4) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

// Returns a cached, resized JPEG path, or null when the file has no art.
export async function cover(file, size) {
  if (!localOk(file)) return null;
  const base = path.join(cacheDir, 'covers', `${hash(file)}-${size}`);
  if (fs.existsSync(base + '.jpg')) return base + '.jpg';
  if (fs.existsSync(base + '.none')) return null;
  return limited(async () => {
    let raw; try { raw = await rawCover(file); } catch { return null; } // no internet: ask again next time
    let img = raw && nativeImage.createFromBuffer(raw);
    if (!img || img.isEmpty()) { await fsp.writeFile(base + '.none', ''); return null; }
    const { width, height } = img.getSize();
    if (Math.max(width, height) > size) img = img.resize(width > height ? { width: size, quality: 'good' } : { height: size, quality: 'good' });
    await fsp.writeFile(base + '.jpg', img.toJPEG(84));
    return base + '.jpg';
  });
}

export async function clearCache() {
  for (const d of ['audio', 'covers']) {
    const dir = path.join(cacheDir, d);
    for (const n of await fsp.readdir(dir)) await fsp.unlink(path.join(dir, n)).catch(() => {});
  }
}

export async function handleMedia(url, req) {
  const p = url.searchParams.get('p') || '';
  if (url.pathname !== '/media/stream' && !localOk(p)) return new Response(null, { status: 403 });
  switch (url.pathname) {
    case '/media/file':
      if (!isAudio(p)) return new Response(null, { status: 403 });
      return serve(p, MIME[extOf(p)] || 'application/octet-stream', req);
    case '/media/decoded':
      if (!isAudio(p)) return new Response(null, { status: 403 });
      return serve(await decoded(p), 'audio/flac', req);
    case '/media/cover': {
      const f = isAudio(p) && await cover(p, Math.min(1024, +url.searchParams.get('s') || 96));
      if (!f) return new Response(null, { status: 404 });
      return new Response(await fsp.readFile(f), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=86400' } });
    }
    case '/media/image': { // user-picked background
      if (!/\.(jpe?g|png|webp|gif|avif)$/i.test(p)) return new Response(null, { status: 403 });
      return new Response(await fsp.readFile(p));
    }
    case '/media/pcm': { // 16 kHz mono floats for captions
      if (!isAudio(p)) return new Response(null, { status: 403 });
      const proc = ffmpeg([...input(p), '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', 'pipe:1'], { stdout: true });
      return new Response(Readable.toWeb(proc.stdout), { headers: { 'Content-Type': 'application/octet-stream' } });
    }
    case '/media/stream': { // same-origin proxy so the equaliser works on radio
      const u = url.searchParams.get('u') || '';
      if (!/^https?:\/\//i.test(u)) return new Response(null, { status: 400 });
      const headers = {};
      if (req.headers.get('range')) headers.Range = req.headers.get('range');
      const r = await net.fetch(u, { headers, signal: req.signal, bypassCustomProtocolHandlers: true });
      const h = new Headers();
      // This answer comes from a stranger but appears to come from the app, so it may only ever be sound.
      const type = r.headers.get('content-type') || '';
      h.set('Content-Type', /^(audio|video)\/(?!.*mpegurl)[\w.+-]+|^application\/ogg/i.exec(type)?.[0] || 'application/octet-stream');
      h.set('X-Content-Type-Options', 'nosniff'); h.set('Content-Security-Policy', "sandbox; default-src 'none'");
      for (const k of ['content-length', 'content-range', 'accept-ranges']) if (r.headers.get(k)) h.set(k, r.headers.get(k));
      return new Response(r.body, { status: r.status, headers: h });
    }
  }
  return new Response(null, { status: 404 });
}
