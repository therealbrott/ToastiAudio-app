import { net } from 'electron';
import { fromName } from './tags.js';

// Finds the album and art for songs whose files lack them, by title and artist. Files are never changed.
import { words } from '../shared/words.js';
const within = (need, have) => (need.length ? need.filter((w) => have.has(w)).length / need.length : 0);
const NOISE = /\b(official|video|audio|lyrics?|music|hd|hq|4k|remaster(ed)?|visuali[sz]er|mv|topic)\b/gi;

export function pickMatch(t, results) {
  const mine = new Set([...words(t.artist), ...words(t.title), ...words(fromName(t.path).title), ...words(fromName(t.path).artist)]);
  const title = words(t.title.replace(NOISE, ' '));
  let best = null, score = 0;
  for (const r of results) {
    const rt = words(r.title_short || r.title), ra = words(r.artist?.name), gap = t.duration ? Math.abs(r.duration - t.duration) : 10;
    if (!r.album?.title || !rt.length) continue;
    const a = within(ra, mine), b = within(rt, mine), c = within(title, new Set([...rt, ...ra]));
    if (a < 0.5 || b < 0.99 || gap > 25 || (c < 0.5 && gap > 4)) continue;
    // Same words but a live cut or karaoke version is not the same album.
    if (/karaoke|tribute|made famous|cover version/i.test(`${r.title} ${r.album.title} ${r.artist?.name}`)) continue;
    const s = a + b + c - gap / 40;
    if (s > score) { score = s; best = r; }
  }
  return best;
}

let running = false;
export async function findAlbums({ tracks, enabled, onFound, onProgress, onSave }) {
  if (running) return;
  running = true;
  const todo = tracks.filter((t) => !t.looked && (!t.album || !t.hasArt) && t.title);
  const query = async (q) => {
    const r = await net.fetch('https://api.deezer.com/search?limit=8&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    if (j.error?.code === 4) { await new Promise((s) => setTimeout(s, 5000)); return query(q); }
    if (!r.ok || j.error) throw new Error('lookup failed');
    return j.data || [];
  };
  let batch = [], bad = 0, i = 0;
  const flush = () => { if (batch.length) { onFound(batch); onSave(); } batch = []; };
  try {
    for (const t of todo) {
      if (!enabled()) break;
      if (++i % 10 === 0) onProgress(i, todo.length);
      const started = Date.now(), title = t.title.replace(NOISE, ' ').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/["|]/g, ' ').replace(/ +/g, ' ').trim();
      try {
        let hit = null;
        if (t.artist) hit = pickMatch(t, await query(`artist:"${t.artist.split(/,|&| x /i)[0].replace(/"/g, '').trim()}" track:"${title}"`));
        hit ||= pickMatch(t, await query(`${t.artist} ${title}`.trim()));
        if (!hit && t.artist && / - /.test(title)) hit = pickMatch(t, await query(title)); // uploader's name in the artist tag
        t.looked = Date.now(); bad = 0;
        if (hit) {
          if (!t.album) { t.album = hit.album.title; t.albumArtist ||= hit.artist.name; t.found = true; }
          // "Artist - Title" uploaded by someone else: the artist tag holds the uploader's name.
          const uploader = t.artist && within(words(hit.artist.name), new Set(words(t.artist))) === 0 && within(words(hit.artist.name), new Set(words(t.title))) === 1;
          if (t.guess || uploader) { t.title = hit.title; t.artist = hit.artist.name; } // the file only had a name
          if (!t.artist) t.artist = hit.artist.name;
          if (!t.hasArt) t.artUrl = hit.album.cover_xl || hit.album.cover_big || '';
        }
        if (!t.hasArt && !t.artUrl && t.yt) t.artUrl = `https://i.ytimg.com/vi/${t.yt}/hqdefault.jpg`;
        if (t.artUrl || hit) batch.push(t);
      } catch { if (++bad > 4) break; } // offline: try again next time
      if (batch.length >= 12) flush();
      await new Promise((r) => setTimeout(r, Math.max(0, 260 - (Date.now() - started))));
    }
  } finally { flush(); onSave(); onProgress(0, 0); running = false; }
}
