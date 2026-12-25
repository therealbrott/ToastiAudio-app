import { songKey } from '../shared/mix.js';

// Songs the person liked. They are kept here first, and matched with Spotify's Liked Songs when that is on.
// It works when the app opens or comes back to the front, on the Liked page and when something is liked, never on a timer.
// Each song's `sp` is its Spotify id once it is liked there too, or '' when Spotify does not have it.
let store, spotify, wanted, tell, busy = false, again = 0, last = 0, state = { step: 'off' };
const list = () => store.data.list, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (step, message) => { state = { step, message }; tell(state); };

export function initLikes(file, sp, isWanted, onChange) {
  last = Date.now(); store = file; spotify = sp; wanted = isWanted; tell = onChange;
  if (!Array.isArray(store.data?.list)) store.data = { list: [], drop: [] };
}
export const likesNow = () => ({ list: list(), state });

export function like(tracks, on) {
  let l = list().slice(); const add = [], gone = [], drop = store.data.drop.slice();
  for (const t of tracks) {
    if (typeof t?.id !== 'string' || typeof t.title !== 'string') continue;
    const key = songKey(t), was = l.filter((x) => x.id === t.id || x.key === key);
    if (on && !was.length) { const { pick, sp, sent, ...x } = t; const y = { ...x, key, at: Date.now() }; l.unshift(y); add.unshift(y); }
    if (!on && was.length) { l = l.filter((x) => !was.includes(x)); for (const x of was) { gone.push(x.key); if (x.sp && wanted()) drop.push(x.sp); } }
  }
  if (add.length || gone.length) { store.set({ ...store.data, list: l, drop }); sync(false); }
  return { add, gone };
}

// Songs liked on Spotify come in, and ones taken off there go. Usually one small request, as nothing has changed.
async function pull() {
  const started = Date.now(), seen = new Set(), all = [], known = new Set(list().map((x) => x.sp).filter(Boolean)); let whole = false, extra = 0;
  for (let o = 0; o < 10000; o += 50) {
    const r = await spotify.liked(o);
    for (const t of r.tracks) { seen.add(t.ref); all.push(t); }
    if (o === 0 && r.total === known.size + (store.data.extra || 0) && r.tracks.every((t) => known.has(t.ref))) return;
    if (!r.more) { whole = true; extra = r.total - seen.size; break; } // Spotify also counts songs that apps cannot read
    await wait(100);
  }
  const dropped = new Set(store.data.drop), mine = new Set(list().map((x) => x.sp)), byKey = new Map(list().filter((x) => !x.sp).map((x) => [x.key, x])), add = [];
  for (const t of all) {
    if (dropped.has(t.ref) || mine.has(t.ref)) continue;
    const key = songKey(t), x = byKey.get(key);
    if (x) { x.sp = t.ref; byKey.delete(key); continue; }
    add.push({ ...t, key, sp: t.ref });
  }
  const l = [...list().filter((x) => !whole || !x.sp || x.sent > started || seen.has(x.sp)), ...add].sort((a, b) => b.at - a.at);
  const changed = add.length || l.length !== list().length;
  store.set({ ...store.data, list: l, extra }); if (changed) tell(state, l);
}

export function sync(read = true) {
  if (!wanted() || !spotify.connected()) { if (state.step !== 'off') say('off'); return; }
  if (!spotify.canLike()) return say('permission');
  if (busy) { again = Math.max(again, read ? 2 : 1); return; }
  busy = true; if (read) last = Date.now(); say('working');
  (async () => {
    while (store.data.drop.length) { const ids = store.data.drop.slice(0, 40); await spotify.like(ids, false); store.set({ ...store.data, drop: store.data.drop.filter((x) => !ids.includes(x)) }); }
    if (read) await pull();
    while (wanted()) {
      const todo = list().filter((x) => x.sp === undefined && !x.live && x.src !== 'url').slice(0, 20); if (!todo.length) break;
      const ids = [];
      for (const t of todo) { if (t.src === 'spotify') { ids.push(t.ref); continue; } ids.push((await spotify.find(t))?.ref || ''); await wait(150); }
      const real = [...new Set(ids.filter(Boolean))]; if (real.length) await spotify.like(real, true);
      // One of them may have been unliked while Spotify was answering.
      const still = new Set(list()), late = [];
      todo.forEach((t, i) => { if (still.has(t)) { t.sp = ids[i]; t.sent = Date.now(); } else if (ids[i]) late.push(ids[i]); });
      store.set({ ...store.data, drop: [...store.data.drop, ...late] }); if (late.length) again ||= 1;
    }
    say('ok');
  })().catch((e) => { again = 0; say('error', e.message); }).finally(() => { busy = false; if (again) { const read = again > 1; again = 0; sync(read); } });
}
// For coming back to the app, so a song unliked on Spotify goes here too.
export function look() { if (!busy && Date.now() - last > 15000 && wanted() && spotify.connected() && spotify.canLike()) sync(); }
