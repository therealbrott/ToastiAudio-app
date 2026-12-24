import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extOf, isAudio } from './formats.js';
import { fromName, readTrack } from './tags.js';
import { build } from './importer.js';
import { localOk } from './safe.js';

const unxml = (s) => s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');

export function parsePlaylist(text, ext) {
  const out = [];
  if (ext === 'pls') {
    const rows = {};
    for (const m of text.matchAll(/^(File|Title|Length)(\d+)=(.*)$/gim)) (rows[m[2]] ||= {})[m[1].toLowerCase()] = m[3].trim();
    for (const r of Object.values(rows)) if (r.file) out.push({ loc: r.file, title: r.title, duration: Math.max(0, +r.length || 0) });
  } else if (ext === 'xspf') {
    for (const m of text.matchAll(/<track>([\s\S]*?)<\/track>/gi)) {
      const g = (t) => { const x = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(m[1]); return x ? unxml(x[1].trim()) : ''; };
      let loc = g('location');
      if (loc && !/^[a-z]+:\/\//i.test(loc)) try { loc = decodeURIComponent(loc); } catch {}
      if (loc) out.push({ loc, title: g('title'), artist: g('creator'), album: g('album'), duration: (+g('duration') || 0) / 1000 });
    }
  } else if (ext === 'cue') {
    for (const m of text.matchAll(/^\s*FILE\s+"?(.+?)"?\s+\w+\s*$/gim)) out.push({ loc: m[1] });
  } else {
    let info = {};
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      const m = /^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)$/i.exec(line);
      if (m) info = { duration: Math.max(0, +m[1]), title: m[2].trim() };
      else if (line && !line.startsWith('#')) { out.push({ loc: line, ...info }); info = {}; }
    }
  }
  return out;
}

const decode = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); } };

export async function loadPlaylist(file, known) {
  const items = parsePlaylist(decode(await fs.readFile(file)), extOf(file));
  const tracks = [], wanted = []; let missing = 0;
  for (const it of items) {
    if (/^https?:/i.test(it.loc)) {
      const yt = /(?:youtu\.be\/|[?&]v=)([\w-]{11})/.exec(it.loc);
      if (yt && /youtu/.test(it.loc)) tracks.push({ id: 'yt:' + yt[1], src: 'yt', ref: yt[1], title: it.title || yt[1], artist: it.artist || '', duration: it.duration || 0, cover: `https://i.ytimg.com/vi/${yt[1]}/mqdefault.jpg` });
      else if (/^https:\/\/music\.youtube\.com\/search\?q=/.test(it.loc)) { const cut = (it.title || '').indexOf(' - '); wanted.push({ at: tracks.length, title: it.title.slice(cut + 3), artist: cut > 0 ? it.title.slice(0, cut) : it.artist || '' }); }
      else tracks.push({ id: 'u:' + it.loc, src: 'url', url: it.loc, title: it.title || it.loc, artist: it.artist || '', duration: it.duration || 0 });
      continue;
    }
    let p = it.loc;
    try { if (/^file:/i.test(p)) p = fileURLToPath(p); } catch { missing++; continue; }
    p = path.resolve(path.dirname(file), p);
    if (!isAudio(p) || !localOk(p)) { missing++; continue; }
    if (known.has(p)) { tracks.push(known.get(p)); continue; }
    try { const st = await fs.stat(p); tracks.push(await readTrack(p, st)); } catch { missing++; }
  }
  for (const [n, w] of wanted.entries()) tracks.splice(w.at + n, 0, build([{ name: 'x', songs: [w] }], [], {}).lists[0].tracks[0]);
  return { name: path.basename(file).replace(/\.[^.]+$/, ''), tracks, missing };
}

export function toM3u(tracks) {
  const lines = ['#EXTM3U'];
  for (const t of tracks) {
    const loc = t.src === 'local' ? t.path : t.src === 'yt' ? (t.ref ? `https://music.youtube.com/watch?v=${t.ref}` : 'https://music.youtube.com/search?q=' + encodeURIComponent(`${t.artist} ${t.title}`)) : t.src === 'spotify' ? `https://open.spotify.com/track/${t.ref}` : t.url;
    lines.push(`#EXTINF:${Math.round(t.duration || -1)},${[t.artist, t.title].filter(Boolean).join(' - ').replace(/[\r\n]+/g, ' ')}`, loc);
  }
  return lines.join('\r\n') + '\r\n';
}
export { fromName };
