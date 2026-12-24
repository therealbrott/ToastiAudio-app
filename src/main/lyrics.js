import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { net } from 'electron';
import { words } from '../shared/words.js';
import { isSynced, lyricsBeside, lyricsInside } from './tags.js';

let dir;
const misses = new Set();
const UA = 'ToastiAudio/0.1 (desktop music player)';
export const initLyrics = async (d) => { dir = d; await fs.mkdir(d, { recursive: true }); };
const slot = (t, kind) => path.join(dir, createHash('sha1').update(t.id).digest('hex') + '.' + kind);
const read = (f) => fs.readFile(f, 'utf8').then((s) => s.replace(/^\uFEFF/, ''), () => null);
const clean = (s = '') => s.replace(/\s*[([][^)\]]*(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|hd|4k|mv|m\/v)[^)\]]*[)\]]/gi, '').replace(/\s*-\s*topic$/i, '').trim();
const pack = (text, source) => ({ text, source, synced: isSynced(text) });

async function embedded(file) {
  try {
    const { parseFile } = await import('music-metadata');
    return lyricsInside(await parseFile(file, { skipCovers: true, duration: false }));
  } catch { return null; }
}

async function online(t) {
  const artist = clean(t.artist), title = clean(t.title);
  if (!title) return null;
  const get = async (route, q) => {
    const r = await net.fetch(`https://lrclib.net/api/${route}?` + new URLSearchParams(q), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`lyrics service answered ${r.status}`);
    return r.json();
  };
  if (!artist) { // only a file name to go on: every word of the match must be in it, and the length must agree
    if (!t.duration) return null;
    const mine = new Set(words(title));
    const hits = ((await get('search', { q: title })) || []).filter((x) => Math.abs(x.duration - t.duration) < 4 && [...words(x.trackName), ...words(x.artistName)].every((w) => mine.has(w)));
    const h = hits.find((x) => x.syncedLyrics) || hits[0];
    return h?.syncedLyrics || h?.plainLyrics || null;
  }
  const q = { artist_name: artist, track_name: title };
  let hit = null;
  if (t.duration) hit = await get('get', { ...q, album_name: t.album || '', duration: Math.round(t.duration) });
  if (!hit?.syncedLyrics) {
    const near = ((await get('search', q)) || []).filter((x) => !t.duration || Math.abs(x.duration - t.duration) < 6);
    hit = near.find((x) => x.syncedLyrics) || hit || near[0];
  }
  return hit?.syncedLyrics || hit?.plainLyrics || null;
}

// mode: 'files' never touches the network, 'auto' does.
export async function getLyrics(t, mode, saveBeside) {
  const own = await read(slot(t, 'user.lrc'));
  if (own) return pack(own, 'Added by you');
  let local = null;
  if (t.path) {
    const inside = await embedded(t.path);
    if (inside) local = pack(inside, 'Inside the audio file');
    if (!local?.synced) { const b = await lyricsBeside(t.path); if (b && (!local || isSynced(b.text))) local = pack(b.text, `File ${b.name}`); }
  }
  // Timed lyrics from your files win. Untimed ones are kept unless a timed version exists online.
  if (mode !== 'auto' || local?.synced) return local;
  const cached = await read(slot(t, 'web.lrc'));
  if (cached && (!local || isSynced(cached))) return pack(cached, 'LRCLIB');
  if (misses.has(t.id)) return local;
  let text;
  try { text = await online(t); } catch (e) { if (local) return local; throw e; }
  if (!text || (local && !isSynced(text))) { misses.add(t.id); return local; }
  await fs.writeFile(slot(t, 'web.lrc'), text);
  if (saveBeside && t.path) await fs.writeFile(t.path.replace(/\.[^.\\/]+$/, '') + '.lrc', text, { flag: 'wx' }).catch(() => {});
  return pack(text, 'LRCLIB');
}
export async function setLyrics(t, text) {
  if (text?.trim()) await fs.writeFile(slot(t, 'user.lrc'), text); else await fs.rm(slot(t, 'user.lrc'), { force: true });
}
export const getCaptions = async (t) => { const s = await read(slot(t, 'captions.json')); try { return JSON.parse(s); } catch { return null; } };
export const setCaptions = (t, data) => (data ? fs.writeFile(slot(t, 'captions.json'), JSON.stringify(data)) : fs.rm(slot(t, 'captions.json'), { force: true }));
