import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { words } from '../shared/words.js';

// Copies playlists out of Spotify, from the connected account or from the file Spotify sends when you ask for your data.
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 14);
const clean = (s) => words(String(s || '').replace(/ - [^-]*\b(remaster(ed)?|version|edit|mono|stereo|mix)\b.*$/i, '')).join(' ');
const names = (s) => String(s || '').split(/,|&|;|\bfeat\b|\band\b|\bx\b/i).map(clean).filter(Boolean);
const sameArtist = (a, b) => { const x = names(a), y = names(b); return x.some((p) => y.some((q) => p === q || (p.length > 3 && q.length > 3 && (p.includes(q) || q.includes(p))))); };

export function unzip(buf, want = /\.json$/i) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('That zip file is damaged');
  const out = new Map();
  for (let i = 0, p = buf.readUInt32LE(end + 16), n = buf.readUInt16LE(end + 10); i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('That zip file is damaged');
    const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (want.test(name)) {
      const from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(from, from + size);
      out.set(path.posix.basename(name), how === 8 ? inflateRawSync(raw, { maxOutputLength: 200e6 }) : raw);
    }
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}

export function readExport(json) {
  const song = (title, artist, album) => (title && artist ? { title, artist, album: album || '' } : null);
  const lists = [];
  if (Array.isArray(json?.playlists)) for (const p of json.playlists) {
    const songs = (p.items || []).map((x) => { const t = x.track || x.localTrack; return t && song(t.trackName, t.artistName, t.albumName); }).filter(Boolean);
    if (songs.length) lists.push({ name: p.name || 'Playlist', songs });
  }
  if (Array.isArray(json?.tracks)) {
    const songs = json.tracks.map((t) => song(t.track, t.artist, t.album)).filter(Boolean);
    if (songs.length) lists.push({ name: 'Liked Songs', songs });
  }
  return lists;
}
export async function readFiles(files) {
  const lists = [];
  for (const f of files) {
    const buf = await fs.readFile(f);
    const parts = /\.zip$/i.test(f) ? [...unzip(buf).values()] : [buf];
    for (const b of parts) { let j; try { j = JSON.parse(b.toString('utf8')); } catch { continue; } lists.push(...readExport(j)); }
  }
  if (!lists.length) throw new Error('No playlists in that file. Pick the zip from Spotify, or Playlist1.json and YourLibrary.json from inside it.');
  return lists;
}

// Your own files come first. The rest are looked up on YouTube Music when they are first played.
export function build(lists, library, refs, covers = false) {
  const mine = new Map();
  for (const t of library) { const k = clean(t.title); if (k) mine.has(k) ? mine.get(k).push(t) : mine.set(k, [t]); }
  let local = 0, online = 0;
  const out = lists.map((l) => {
    const seen = new Set();
    const tracks = l.songs.map((s) => {
      const hit = mine.get(clean(s.title))?.find((t) => sameArtist(t.artist, s.artist));
      if (hit) return hit;
      const id = 'find:' + hash(clean(s.title) + '|' + clean(s.artist)), ref = refs[id];
      return { id, src: 'yt', ref: ref || '', title: s.title, artist: s.artist, album: s.album || '', duration: s.duration || 0, ...(covers && s.cover ? { cover: s.cover, coverBig: s.coverBig } : ref ? { cover: `https://i.ytimg.com/vi/${ref}/mqdefault.jpg`, coverBig: `https://i.ytimg.com/vi/${ref}/hqdefault.jpg` } : {}) };
    }).filter((t) => !seen.has(t.id) && seen.add(t.id));
    for (const t of tracks) t.src === 'local' ? local++ : online++;
    return { id: 'plsp' + hash(l.key || l.name), name: l.name, tracks };
  });
  return { lists: out, local, online };
}

export function choose(want, found) {
  const title = clean(want.title);
  const ok = found.filter((x) => { const t = clean(x.title); return t && title && (t === title || t.includes(title) || title.includes(t)); });
  const near = (x) => !want.duration || !x.duration || Math.abs(x.duration - want.duration) < 12;
  return ok.find((x) => sameArtist(x.artist, want.artist) && near(x)) || ok.find((x) => sameArtist(x.artist, want.artist)) || null;
}
