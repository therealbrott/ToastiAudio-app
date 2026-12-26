// Search and playlists only. Playback uses YouTube's own embedded player.
let client;
const yt = () => (client ||= import('youtubei.js').then(({ Innertube }) => Innertube.create({ retrieve_player: false, generate_session_locally: true })).catch((e) => { client = null; throw e; }));
const secs = (s) => String(s || '').split(':').reduce((n, x) => n * 60 + (+x || 0), 0);
const art = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
export const make = (id, title, artist, duration, album = '') => ({ id: 'yt:' + id, src: 'yt', ref: id, title: title || id, artist: (artist || '').replace(/ - Topic$/, ''), album, duration: duration || 0, cover: art(id), coverBig: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });

export const warm = () => { yt().catch(() => {}); };
export async function search(q, kind = 'song') {
  const r = await (await yt()).music.search(q, { type: kind });
  const items = (kind === 'song' ? r.songs : r.videos)?.contents || r.contents?.flatMap((c) => c.contents || []) || [];
  return { tracks: items.filter((x) => x.id).map((x) => make(x.id, x.title, (x.artists || x.authors || []).map((a) => a.name).join(', ') || x.author?.name, x.duration?.seconds, x.album?.name)), lists: [] };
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
