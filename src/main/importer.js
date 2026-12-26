import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { plain } from '../shared/mix.js';
import { words } from '../shared/words.js';
import { artistKeys, bones } from '../shared/artists.js';
import { alike, fold } from '../shared/search.js';

// Copies playlists out of Spotify, from the connected account or from the file Spotify sends when you ask for your data.
const SAME = 3; // seconds
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 14);
const clean = (s) => words(String(s || '').replace(/ - [^-]*\b(remaster(ed)?|version|edit|mono|stereo|mix)\b.*$/i, '')).join(' ');
// Live, orchestral and remixed versions are songs of their own. Only remasters count as the same one.
const exact = (s) => plain(String(s || '').replace(/ - [^-]*\b(remaster(ed)?|mono|stereo)\b.*$/i, '').replace(/[([][^)\]]*\bremaster(ed)?\b[^)\]]*[)\]]/i, ''));
const names = (s) => String(s || '').split(/,|&|;|\bfeat\b|\band\b|\bx\b/i).map(clean).filter(Boolean);
const sameArtist = (a, b) => { const x = names(a), y = names(b); return x.some((p) => y.some((q) => p === q || (p.length > 3 && q.length > 3 && (p.includes(q) || q.includes(p))))); };
const known = (a, b) => sameArtist(a, b) || names(a).some((p) => names(b).some((q) => { const k = artistKeys([p, q]); return k.get(p) === k.get(q); }));
// Video titles often hold the artist and both alphabets: Mohamed Mounir - Ezay | محمد منير - إزاي.
const parts = (s) => [s, ...String(s || '').split(/\s[-–—l]\s|[|/]|\.{2,}/)].map(clean).filter(Boolean);
const ARABIC = /[\u0621-\u064a]/;
// Your files by the sound of their titles, for songs named in Arabic in one place and in Latin letters in the other.
const sounds = new WeakMap(), sound = (s) => { const w = clean(s).replace(/([a-z])\1+/g, '$1').replace(/(^|\s)(el|al)\s/g, '$1').split(' ').map((x) => fold(x).replace(/^ال(?=.{3})/, '')); return [w.join(' '), w.map((x) => x.replace(/(..)ه$/, '$1ت')).join(' ')].map(bones).filter((b) => b.length > 2); };
function bySound(library, s) {
  if (!s.duration) return;
  let m = sounds.get(library);
  if (m?.size0 !== library.length) { m = new Map(); m.size0 = library.length; for (const t of library) for (const b of new Set(sound(t.title))) m.has(b) ? m.get(b).push(t) : m.set(b, [t]); sounds.set(library, m); }
  const ar = ARABIC.test(s.title);
  return sound(s.title).flatMap((b) => m.get(b) || []).find((t) => t.duration && ARABIC.test(t.title) !== ar && Math.abs(t.duration - s.duration) <= SAME && known(t.artist, s.artist) && usual(s, t) && alike(clean(s.title), clean(t.title)));
}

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
  const mine = new Map(), put = (k, t) => { if (k) mine.has(k) ? mine.get(k).push(t) : mine.set(k, [t]); };
  for (const t of library) { put(exact(t.title), t); put('~' + clean(t.title), t); }
  let local = 0, online = 0;
  const out = lists.map((l) => {
    const seen = new Set(), had = new Set();
    const tracks = l.songs.map((s) => {
      const from = s.src === 'spotify' && s.ref ? { spId: s.ref } : {}; // so its Spotify link can still be copied
      const full = exact(s.title), hit = mine.get(full)?.find((t) => sameArtist(t.artist, s.artist)) || mine.get('~' + clean(s.title))?.find((t) => sameArtist(t.artist, s.artist) && t.duration && s.duration && Math.abs(t.duration - s.duration) <= SAME) || bySound(library, s);
      if (hit) return { ...hit, ...from };
      let id = 'find:' + hash(full + '|' + clean(s.artist)); if (seen.has(id) && s.ref) id += ':' + s.ref; // the same song from another album
      seen.add(id); const ref = refs[id];
      return { id, src: 'yt', ...from, ref: ref || '', title: s.title, artist: s.artist, album: s.album || '', duration: s.duration || 0, ...(covers && s.cover ? { cover: s.cover, coverBig: s.coverBig } : ref ? { cover: `https://i.ytimg.com/vi/${ref}/mqdefault.jpg`, coverBig: `https://i.ytimg.com/vi/${ref}/hqdefault.jpg` } : {}) };
    }).filter((t) => !had.has(t.id) && had.add(t.id));
    for (const t of tracks) t.src === 'local' ? local++ : online++;
    return { id: 'plsp' + hash(l.key || l.name), name: l.name, tracks };
  });
  return { lists: out, local, online };
}

const ODD = /\b(live|remix|cover|karaoke|instrumental|slowed|sped|nightcore|8d|reaction|tutorial|teaser|trailer|preview)\b|ريمكس|ريميكس|لايف|حفل|كاريوكي|كفر|بطيء/i;
const usual = (want, x) => ODD.test(want.title) || !ODD.test(x.title);
// The right length matters most: YouTube Music also has short clips under the same name and artist.
export function choose(want, found, last = true) {
  const title = clean(want.title), who = names(want.artist).filter((n) => n.length > 3), d = want.duration;
  const ok = found.filter((x) => { const t = clean(x.title); return t && title && (t === title || t.includes(title) || title.includes(t)); });
  const off = (x) => (d && x.duration ? Math.abs(x.duration - d) : 0), fits = (x) => usual(want, x);
  const closest = (l) => l.sort((a, b) => off(a) - off(b)), theirs = closest(ok.filter((x) => sameArtist(x.artist, want.artist)));
  const best = theirs.find((x) => fits(x) && off(x) <= SAME);
  if (best) return best;
  // The same song spelled another way or in the other alphabet. The artist and the length must both fit.
  const long = d ? closest(found.filter((x) => x.duration && usual(want, x) && off(x) <= SAME)) : [], named = parts(want.title);
  const near = long.find((x) => { const p = parts(x.title); return (known(x.artist, want.artist) || p.some((y) => known(y, want.artist))) && p.some((y) => named.some((n) => alike(n, y))); });
  if (near || !last) return near || null;
  // A title in the other language altogether: only from the first results, by the same artist, the same length to the second, and the only one.
  const translated = () => { const l = found.slice(0, 5).filter((x) => d && x.duration && off(x) <= 1 && fits(x) && ARABIC.test(x.title) !== ARABIC.test(want.title) && known(x.artist, want.artist)); return l.length === 1 ? l[0] : null; };
  // Then someone else's upload that names the artist, and only then the closest length there is.
  const others = closest(ok.filter((x) => d && x.duration && fits(x) && who.some((n) => clean(x.title).includes(n))));
  return others.find((x) => off(x) <= SAME) || theirs.find((x) => fits(x) && off(x) < d * 0.15) || others.find((x) => off(x) < 12) || theirs[0] || translated() || null;
}
