import { artistKeys, byArtist } from '../shared/artists.js';
import { songKey } from '../shared/mix.js';
import { finder } from '../shared/search.js';

// Search and playlists only. Playback uses YouTube's own embedded player.
let client;
const yt = () => (client ||= import('youtubei.js').then(({ Innertube }) => Innertube.create({ retrieve_player: false, generate_session_locally: true })).catch((e) => { client = null; throw e; }));
const secs = (s) => String(s || '').split(':').reduce((n, x) => n * 60 + (+x || 0), 0);
const art = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
export const make = (id, title, artist, duration, album = '') => ({ id: 'yt:' + id, src: 'yt', ref: id, title: title || id, artist: (artist || '').replace(/ - Topic$/, ''), album, duration: duration || 0, cover: art(id), coverBig: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });

export const warm = () => { yt().catch(() => {}); };
const song = (x) => make(x.id, x.title?.toString?.(), (x.artists || x.authors || []).map((a) => a.name).join(', ') || x.author?.name, x.duration?.seconds, x.album?.name);
const songsIn = (r, kind) => ((kind === 'song' ? r.songs : r.videos)?.contents || r.contents?.flatMap?.((c) => c.contents || []) || []).filter((x) => x.id).map(song);
const look = async (q, kind) => songsIn(await (await yt()).music.search(q, { type: kind }), kind);
let typing = null; // the search on screen, so its next page can follow
// The next songs of that search. YouTube gives twenty at a time. After the last song come the videos.
export async function more(q) {
  const s = typing; if (s?.q !== q) return { tracks: [], more: false };
  for (let i = 0; i < 4; i++) {
    let l;
    if (s.page?.has_continuation) { s.page = await s.page.getContinuation(); l = (s.page.contents?.contents || []).filter((x) => x.id).map(song); }
    else if (s.kind === 'song') { const page = await (await yt()).music.search(q, { type: 'video' }); s.kind = 'video'; s.page = page; l = songsIn(page, 'video'); }
    else return { tracks: [], more: false };
    const tracks = l.filter((t) => !s.seen.has(t.id) && s.seen.add(t.id));
    if (tracks.length) return { tracks, more: true };
  }
  return { tracks: [], more: false };
}
export async function search(q, kind = 'song', typed = false) {
  const page = await (await yt()).music.search(q, { type: kind }), tracks = songsIn(page, kind), f = finder(q, 1), fits = (t) => f(`${t.title}\n${t.artist}`, t);
  // Some songs were only ever uploaded as a video. When no song has the words, videos that do come first.
  if (typed && kind === 'song' && !tracks.some(fits)) { const more = (await look(q, 'video').catch(() => [])).filter((t) => fits(t) && !tracks.some((x) => x.id === t.id)); tracks.unshift(...more); }
  if (typed) typing = { q, kind, page, seen: new Set(tracks.map((t) => t.id)) };
  return { tracks, lists: [], more: true };
}
// Everything YouTube Music has by one artist: the songs, then videos of songs that are not among them.
export async function artist(names) {
  const y = await yt(), same = (n) => names.some((x) => { const k = artistKeys([x, n]); return k.get(x) === k.get(n); });
  for (const name of names.slice(0, 3)) {
    const hit = (await y.music.search(name, { type: 'artist' })).artists?.contents?.find((a) => same(a.name));
    if (!hit) continue;
    const page = await y.music.getArtist(hit.id), more = page.sections.map((s) => s.header?.more_content?.endpoint?.payload?.browseId).find((x) => /^VLOLAK/.test(x));
    const [all, clips, found] = await Promise.all([page.getAllSongs().catch(() => null), more ? y.music.getPlaylist(more.slice(2)).then((l) => l.items, () => []) : [], look(hit.name, 'video').catch(() => [])]);
    const songs = (all?.contents || page.sections.find((s) => s.type === 'MusicShelf')?.contents || []).filter((x) => x.id).map(song), have = new Set(songs.map(songKey));
    const shelf = page.sections.filter((s) => s.type === 'MusicCarouselShelf').flatMap((s) => s.contents).filter((x) => x.item_type === 'video');
    const videos = [...clips, ...shelf].filter((x) => x.id).map(song).concat(found).map((t) => ({ ...t, artist: t.artist || hit.name })).filter(byArtist([...names, hit.name]));
    return [...songs, ...videos.filter((t) => !have.has(songKey(t)) && have.add(songKey(t)))];
  }
  return (await search(names[0])).tracks.filter(byArtist(names));
}
export async function similar(id) {
  const p = await (await yt()).music.getUpNext(id, true);
  return (p.contents || []).filter((x) => x.video_id && x.video_id !== id).slice(0, 25).map((x) => make(x.video_id, x.title?.toString?.(), x.artists?.map((a) => a.name).join(', ') || x.author, x.duration?.seconds, x.album?.name));
}
export async function playlist(id) {
  let p = await (await yt()).getPlaylist(id);
  const name = p.info?.title || 'YouTube playlist', tracks = [];
  for (let page = 0; page < 50; page++) {
    for (const v of p.items || []) {
      const vid = v.id || v.content_id;
      if (!/^[\w-]{11}$/.test(vid || '')) continue;
      const meta = v.metadata;
      const badge = JSON.stringify(v.content_image?.overlays || '').match(/"text":"((?:\d+:)?\d+:\d\d)"/)?.[1];
      tracks.push(make(vid, v.title?.toString?.() || meta?.title?.toString?.(), v.author?.name || meta?.metadata?.metadata_rows?.[0]?.metadata_parts?.[0]?.text?.toString?.(), v.duration?.seconds || secs(badge)));
    }
    if (!p.has_continuation) break;
    p = await p.getContinuation();
  }
  return { name, tracks };
}
export async function single(id) {
  const { net } = await import('electron');
  const r = await net.fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  if (!r.ok) throw new Error('YouTube could not find that video');
  const j = await r.json();
  return make(id, j.title, j.author_name, 0);
}
