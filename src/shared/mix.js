// The same song under different names, so a like or a repeat is spotted wherever it plays from.
export const plain = (s) => (String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[([](feat|ft|with|official|lyric|audio|video|visuali)[^)\]]*[)\]]/g, ' ').replace(/['’`]/g, '').match(/[\p{L}\p{N}]+/gu) || []).join(' ');
export const firstArtist = (t) => plain(String(t.artist || '').split(/,|&|;| x | feat\.? | ft\.? /i)[0]);
export const songKey = (t) => plain(t.title) + '|' + firstArtist(t);

export const random = (tracks, rnd = Math.random) => { const a = tracks.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// A shuffle that feels random: each artist is spread over the whole list, and songs heard lately come later.
export function spread(tracks, { after = null, recent = new Set(), rnd = Math.random } = {}) {
  const by = new Map(), out = [];
  for (const t of random(tracks, rnd)) { const k = firstArtist(t) || t.id; by.has(k) ? by.get(k).push(t) : by.set(k, [t]); }
  for (const [who, l] of by) {
    const start = rnd() / l.length;
    l.forEach((t, i) => { const at = start + (i + (rnd() - 0.5) * 0.4) / l.length; out.push({ t, who, at: recent.size && recent.has(songKey(t)) ? 0.5 + at / 2 : at }); });
  }
  out.sort((a, b) => a.at - b.at);
  let last = after && firstArtist(after);
  for (let i = 0; i < out.length; i++) {
    if (out[i].who === last) for (let j = i + 1; j < Math.min(out.length, i + 40); j++) if (out[j].who !== last) { [out[i], out[j]] = [out[j], out[i]]; break; }
    last = out[i].who;
  }
  return out.map((x) => x.t);
}
