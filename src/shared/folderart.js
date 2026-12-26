import { firstArtist } from './mix.js';

// A cover.jpg belongs to an album folder. In a folder of mixed songs it is only one song's picture, so nobody gets it.
// Songs carry dirArt when only their folder has a picture. Gives back the songs whose hasArt changed.
export function settleArt(tracks) {
  const dirs = new Map(), changed = [];
  const dir = (t) => t.path.slice(0, Math.max(t.path.lastIndexOf('\\'), t.path.lastIndexOf('/')));
  for (const t of tracks) if (t.dirArt) dirs.set(dir(t), []);
  if (!dirs.size) return changed;
  for (const t of tracks) if (t.path) dirs.get(dir(t))?.push(t);
  for (const l of dirs.values()) {
    const most = (of) => { const n = new Map(); for (const t of l) { const k = of(t); if (k) n.set(k, (n.get(k) || 0) + 1); } const [k, c] = [...n].sort((a, b) => b[1] - a[1])[0] || []; return c >= l.length * 0.8 ? (t) => of(t) === k : null; };
    const fits = most((t) => (t.found ? '' : (t.album || '').toLowerCase())) || most(firstArtist) || (() => false);
    for (const t of l) if (t.dirArt && t.hasArt !== fits(t)) { t.hasArt = fits(t); changed.push(t); }
  }
  return changed;
}
