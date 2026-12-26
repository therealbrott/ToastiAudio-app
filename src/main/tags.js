import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { extOf } from './formats.js';

export function fromName(file) {
  const base = path.basename(file).replace(/\.[^.]+$/, '').replace(/_/g, ' ')
    .replace(/^(y2mate|yt1s|ytmp3|savefrom|snapsave|snapinsta)[\w.]*\s*-\s*/i, '').replace(/\s*\(?\b\d{2,3} ?kbps\)?\s*/i, ' ').replace(/ {2,}/g, ' ').trim();
  const name = base.replace(/^\d{1,3}[\s.)-]+(?=\D)/, '') || base;
  const m = /^(.{2,60}?)\s+[-–—]\s+(.+)$/.exec(name);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: name };
}

// Download sites often write their own name into the tags.
const SITE = /^(www\.)?[\w-]+\.(com|io|net|org|is|cc|co|me|to)\b/i;
const real = (s) => (s && !SITE.test(s) && !/^(youtube|unknown( artist| album)?|various)$/i.test(s.trim()) ? s : '');

// music-metadata skips Ogg length unless it reads the whole file. The last page already holds it.
async function oggLength(file, size, rate) {
  const h = await fs.open(file);
  try {
    const n = Math.min(size, 65536), b = Buffer.alloc(n);
    await h.read(b, 0, n, size - n);
    const i = b.lastIndexOf('OggS');
    return i < 0 || i + 14 > n ? 0 : Number(b.readBigInt64LE(i + 6)) / rate;
  } finally { await h.close(); }
}

const ART = /^(cover|folder|front|album|albumart)\.(jpe?g|png)$/i;
const artDirs = new Map();
const folderArt = (dir) => { if (!artDirs.has(dir)) artDirs.set(dir, fs.readdir(dir).then((l) => l.some((n) => ART.test(n)), () => false)); return artDirs.get(dir); };

export const isSynced = (s) => /^\s*\[\d{1,3}:\d{2}/m.test(s);
const stamp = (s) => `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]`;

// Lyrics stored inside a file, under any tag name that mentions them.
export function lyricsInside(meta) {
  let plain = '';
  for (const l of meta.common.lyrics || []) {
    if (l.syncText?.length && l.timeStampFormat !== 1) return l.syncText.map((x) => stamp((x.timestamp || 0) / 1000) + x.text.trim()).join('\n');
    const text = typeof l === 'string' ? l : l.text || '';
    if (isSynced(text)) return text;
    plain ||= text.trim();
  }
  for (const t of Object.values(meta.native).flat()) {
    if (!/lyric|©lyr/i.test(t.id)) continue;
    const text = typeof t.value === 'string' ? t.value : t.value?.text || '';
    if (isSynced(text)) return text;
    plain ||= text.trim();
  }
  return plain || null;
}

function fromTtml(x) {
  const secs = (v) => (/s$/.test(v) ? parseFloat(v) : v.split(':').reduce((n, p) => n * 60 + parseFloat(p), 0));
  return [...x.matchAll(/<p\b[^>]*\bbegin="([^"]+)"[^>]*>([\s\S]*?)<\/p>/g)]
    .map((m) => stamp(secs(m[1])) + m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()).join('\n');
}

// Lyrics in a file beside the song, or in a "lyrics" folder next to it.
export async function lyricsBeside(file) {
  const dir = path.dirname(file), base = path.basename(file).replace(/\.[^.]+$/, '');
  for (const d of [dir, path.join(dir, 'lyrics')]) {
    for (const e of ['.lrc', '.ttml', '.txt']) {
      let s; try { s = (await fs.readFile(path.join(d, base + e), 'utf8')).replace(/^\uFEFF/, ''); } catch { continue; }
      if (e === '.ttml') s = fromTtml(s);
      if (s.trim()) return { text: s, name: base + e };
    }
  }
  return null;
}

export async function readTrack(file, stat) {
  const guess = fromName(file);
  const t = {
    id: 'f:' + file, src: 'local', path: file, title: guess.title, artist: guess.artist, album: '', albumArtist: '', year: 0,
    genre: '', no: 0, disc: 0, duration: 0, format: extOf(file).toUpperCase(), bitrate: 0, rgT: null, rgA: null,
    ly: 0, yt: '', hasArt: false, guess: true, mtime: Math.round(stat.mtimeMs), size: stat.size, added: Date.now(),
  };
  let words = null;
  try {
    const meta = await parseFile(file, { duration: false }), { common: c, format: f } = meta;
    if (c.title && !/^(y2mate|snapinsta)/i.test(c.title)) { t.guess = false; t.title = c.title; t.artist = real(c.artist || c.artists?.join(', ')) || guess.artist; }
    else if (real(c.artist)) t.artist = c.artist;
    t.album = real(c.album);
    t.albumArtist = real(c.albumartist);
    t.year = c.year || 0;
    t.genre = c.genre?.[0] || '';
    t.no = c.track?.no || 0;
    t.disc = c.disk?.no || 0;
    t.duration = f.duration && Number.isFinite(f.duration) ? f.duration : 0;
    if (!t.duration && /^(opus|ogg|oga|spx)$/i.test(t.format)) t.duration = await oggLength(file, stat.size, /opus/i.test(f.codec || t.format) ? 48000 : f.sampleRate || 44100);
    if (!(t.duration > 0 && t.duration < 1e6)) t.duration = 0;
    t.bitrate = Math.round((f.bitrate || 0) / 1000);
    t.rgT = c.replaygain_track_gain?.dB ?? null;
    t.rgA = c.replaygain_album_gain?.dB ?? null;
    // Files tagged by a download site usually carry its logo as the cover.
    const branded = [c.title, c.artist, c.album, c.albumartist, ...(c.comment || []).map((x) => x?.text || x)].some((x) => typeof x === 'string' && /\b[\w-]{3,}\.(com|net|org|info|me)\b/i.test(x) && !/youtu|soundcloud|bandcamp/i.test(x));
    t.hasArt = !!c.picture?.length && !branded;
    const link = Object.values(meta.native).flat().find((x) => /^(purl|comment)$/i.test(x.id) && typeof x.value === 'string')?.value || '';
    t.yt = /(?:v=|youtu\.be\/)([\w-]{11})/.exec(link)?.[1] || '';
    words = lyricsInside(meta);
  } catch { /* unreadable tags: the file name is good enough */ }
  t.dirArt = !t.hasArt && await folderArt(path.dirname(file)); // settleArt decides who may use it
  if (!words || !isSynced(words)) words = (await lyricsBeside(file))?.text || words;
  t.ly = !words ? 0 : isSynced(words) ? 2 : 1;
  return t;
}
