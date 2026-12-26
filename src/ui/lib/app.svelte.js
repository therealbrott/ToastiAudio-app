import { artistKeys, artistsOf } from '../../shared/artists.js';
import { lang, speak, tr } from './i18n.svelte.js';
import { untrack } from 'svelte';
import { DEFAULTS, THEMES } from '../../shared/settings.js';
import { songKey } from '../../shared/mix.js';
import { accentFrom, call, many, collator, contrast, inkOn, mix } from './util.js';

class App {
  settings = $state({ ...DEFAULTS });
  tracks = $state.raw([]);
  playlists = $state.raw([]);
  view = $state.raw({ name: 'songs' });
  query = $state('');
  toasts = $state([]);
  menu = $state.raw(null);
  ask = $state.raw(null);
  solo = $state.raw({ step: 'off' });
  web = $state.raw({ step: 'off' });
  scan = $state({ on: false, done: 0 });
  lookup = $state({ n: 0, of: 0 });
  low = $state(false);
  weak = false;
  spotify = $state(false);
  spLists = $state.raw([]);
  spWaiting = $state(false);
  yt = $state.raw({ connected: false, links: [], lists: [] });
  ytWaiting = $state(false);
  ytShown = $derived([...(this.settings.ytSignIn ? this.yt.lists : []), ...(this.settings.ytLists ? this.yt.links : [])]);
  copying = $state.raw(null);
  linking = $state.raw(null);
  update = $state.raw({ step: 'idle' });
  slice = $state.raw(null); // the update being offered
  told = new Set();
  likes = $state.raw([]);
  likeState = $state.raw({ step: 'off' });
  likedKeys = $derived(new Set(this.likes.map((t) => t.key)));
  taken = $state.raw([]);
  history = $state.raw([]);
  artAccent = $state(null);
  mini = $state(''); // '', 'app', 'card' or 'bar'
  peek = $state(false); // the small app shows what is playing in place of the list
  info = {};

  async setMini(mode) {
    if (mode === this.mini) return;
    this.menu = null; this.peek = false;
    await call('mini', mode); this.mini = mode;
    if (mode && mode !== this.settings.miniStyle) this.set({ miniStyle: mode });
    requestAnimationFrame(() => requestAnimationFrame(() => call('miniShown')));
  }
  nextMini() { const m = ['app', 'card', 'bar']; return this.setMini(m[(m.indexOf(this.mini) + 1) % 3]); }

  // An artist's page: the songs on this PC, or what YouTube Music and Spotify have.
  openArtist(name, names = [name]) {
    const keys = artistKeys([...new Set([...names, ...this.tracks.flatMap((t) => artistsOf(t.artist))])], this.settings.joinArtists), want = new Set(names.map((n) => keys.get(n)));
    const mine = this.tracks.filter((t) => names.includes(t.artist) || artistsOf(t.artist).some((a) => want.has(keys.get(a)))).sort(sorters.artist), all = [...new Set([name, ...names, ...[...keys].filter(([, k]) => want.has(k)).map(([n]) => n)])];
    this.go('group', { title: name, back: ['songs', 'liked', 'history', 'stream', 'albums'].includes(this.view.name) ? this.view.name : 'artists', artist: all, tracks: mine, got: { mine } });
    this.view.from = 'mine'; if (!mine.length) this.artistFrom('yt');
  }
  async artistFrom(from) {
    const v = this.view, show = (tracks, busy = false) => { this.view = { ...v, from, tracks, busy }; };
    if (v.got[from]) return show(v.got[from]);
    show([], true); const now = this.view;
    const get = async (s) => (v.got[s] ||= await call('artistSongs', s, $state.snapshot(v.artist)));
    const got = await this.try(async () => {
      if (from !== 'both') return get(from);
      const [a, b] = await Promise.allSettled([get('yt'), get('spotify')]); if (a.reason && b.reason) throw a.reason;
      const seen = new Set(); return [...(a.value || []), ...(b.value || [])].filter((t) => !seen.has(songKey(t)) && seen.add(songKey(t)));
    }, tr('Could not get the songs'));
    if (got) v.got[from] = got;
    if (this.view === now) show(got || []);
  }
  go(name, extra = {}) { this.peek = false; this.view = { name, ...extra }; if (name !== 'songs') this.query = ''; if (name === 'liked') call('lookLikes'); }
  toast(text, action) {
    text = tr(text);
    const id = Math.random();
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ id, text, action });
    setTimeout(() => this.drop(id), action ? 9000 : 5000);
  }
  drop(id) { this.toasts = this.toasts.filter((t) => t.id !== id); }
  // Runs something that can fail and says so plainly.
  async try(fn, prefix) { try { return await fn(); } catch (e) { this.toast(prefix ? `${tr(prefix)}. ${tr(e.message)}` : e.message); } }

  #spTry = 0;
  async connectSpotify() {
    const id = ++this.#spTry;
    this.spWaiting = true;
    await this.try(async () => { await this.set({}, true); try { await call('spLogin'); } catch (e) { if (id === this.#spTry) throw e; return; } this.spotify = true; this.spLists = await call('spLists'); this.toast(tr('Spotify is connected')); }, tr('Spotify did not connect'));
    if (id === this.#spTry) this.spWaiting = false;
  }

  async loadYt() {
    if (!this.settings.ytLists && !this.settings.ytSignIn) return;
    const y = await call('ytNow'); this.yt = { ...y, lists: this.yt.lists };
    if (!y.connected || !this.settings.ytSignIn) return;
    const lists = await this.try(() => call('ytLists'), tr('YouTube Music playlists did not load')); if (lists) this.yt = { ...this.yt, lists };
  }
  #ytTry = 0;
  async connectYt(id, secret) {
    const n = ++this.#ytTry; this.ytWaiting = true;
    await this.try(async () => { try { await call('ytLogin', id, secret); } catch (e) { if (n === this.#ytTry) throw e; return; } await this.loadYt(); this.toast(tr('YouTube Music is connected')); }, tr('YouTube Music did not connect'));
    if (n === this.#ytTry) this.ytWaiting = false;
  }

  // Spotify songs give a Spotify link, everything else a YouTube Music one.
  async copyLink(t) {
    const sp = t.spId || (t.src === 'spotify' && t.ref);
    await this.try(async () => {
      const ref = !sp && (t.ref || await call('ytFind', { id: t.id, title: t.title, artist: t.artist, duration: t.duration }));
      if (!sp && !ref) return this.toast(tr('{0} was not found on YouTube Music', t.title));
      await call('copy', sp ? 'https://open.spotify.com/track/' + sp : 'https://music.youtube.com/watch?v=' + ref);
      this.toast(sp ? tr('Spotify link copied') : tr('YouTube Music link copied'));
    }, tr('Could not copy the link'));
  }
  async copyMix(tracks) {
    if (this.linking) return;
    this.linking = { n: 0, of: Math.min(50, tracks.length) };
    await this.try(async () => {
      const r = await call('ytMix', $state.snapshot(tracks)); await call('copy', r.url);
      this.toast(r.missing ? tr('YouTube Music link copied, without {0} it could not find', many(r.missing, 'song')) : tr('YouTube Music link copied'));
    }, tr('Could not make the link'));
    this.linking = null;
  }

  #patch = {}; #timer;
  set(patch, now = false) {
    Object.assign(this.settings, patch); Object.assign(this.#patch, patch);
    clearTimeout(this.#timer);
    const send = () => { const p = $state.snapshot(this.#patch); this.#patch = {}; return call('set', p); };
    if (now) return send();
    this.#timer = setTimeout(() => send().catch((e) => { this.toast(e.message); if ('remoteOn' in patch || 'remotePort' in patch) this.settings.remoteOn = false; }), 160);
  }
  savePlaylists(l) { this.playlists = l; call('savePlaylists', $state.snapshot(l)); }
  addTo(id, tracks) {
    const p = this.playlists.find((x) => x.id === id);
    if (!p) return;
    this.savePlaylists(this.playlists.map((x) => (x === p ? { ...p, tracks: [...p.tracks, ...tracks] } : x)));
    this.toast(tr('Added to {0}', p.name));
  }
  newPlaylist(name, tracks = [], open = true) {
    const id = 'pl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    this.savePlaylists([...this.playlists, { id, name, tracks }]);
    if (open) this.go('playlist', { id });
    return id;
  }
  liked(t) { return this.likedKeys.size > 0 && !!t && this.likedKeys.has(songKey(t)); }
  async like(tracks, on = !tracks.every((t) => this.liked(t))) {
    const r = await this.try(() => call('like', $state.snapshot(tracks), on)); if (!r) return;
    const gone = new Set(r.gone); this.likes = [...r.add, ...this.likes.filter((t) => !gone.has(t.key))];
    if (on) this.onLike?.(tracks);
    if (on && this.likeState.step === 'permission' && !this.told.has('like')) { this.told.add('like'); this.toast(tr('Liked here. Spotify needs your OK once before likes can go there too.'), { label: tr('Allow'), run: () => this.connectSpotify() }); }
  }
  // Offers an update once per version, when the window can be seen. Windows says it when it cannot.
  offer(u) {
    const s = this.settings, key = u.step + u.version;
    if (!s.updateNotice || this.told.has(key) || !(u.step === 'ready' || (u.step === 'available' && s.updates === 'ask'))) return;
    this.told.add(key);
    const show = () => { if (this.update.step === u.step && this.settings.updateNotice) this.slice = u; };
    if (!document.hidden) return show();
    call('updateNote'); document.addEventListener('visibilitychange', show, { once: true });
  }
  async installNow() { this.onLeave?.(); await this.set({}, true); await call('installUpdate'); }

  heard(t) {
    if (!this.settings.history) return;
    const x = $state.snapshot(t); this.history = [{ ...x, at: Date.now() }, ...this.history].slice(0, 1000);
    call('heard', x);
  }
  clearHistory() {
    const old = this.history; if (!old.length) return this.toast(tr('There is no history yet'));
    this.history = []; call('setHistory', []);
    this.toast(tr('History cleared'), { label: tr('Undo'), run: () => { this.history = old; call('setHistory', $state.snapshot(old)); } });
  }
  // Copies playlists in. Copying again adds what is new and keeps your own changes.
  async copyIn(fn) {
    this.copying = { n: 0, of: 0 };
    const r = await this.try(fn, tr('Could not copy your playlists'));
    this.copying = null;
    if (!r) return;
    const all = [...this.playlists]; let songs = 0;
    for (const p of r.lists) {
      const i = all.findIndex((x) => x.id === p.id), had = new Set(all[i]?.tracks.map((t) => t.id)), fresh = p.tracks.filter((t) => !had.has(t.id));
      songs += fresh.length;
      if (i < 0) all.push(p); else if (fresh.length) all[i] = { ...all[i], tracks: [...all[i].tracks, ...fresh] };
    }
    this.savePlaylists(all);
    this.toast(!r.lists.length ? tr('There were no playlists to copy') : songs ? tr('Copied {0} from {1}', many(songs, 'song'), many(r.lists.length, 'playlist')) : tr('Everything was already copied'));
    if (r.refused.length) this.toast(r.refused.length > 3 ? tr('Spotify would not share {0} and {1} more', r.refused.slice(0, 3).join(', '), r.refused.length - 3) : tr('Spotify would not share {0}', r.refused.join(', ')));
  }
  // Remembers which video a copied song turned out to be, in every playlist that has it.
  found({ id, ref, cover, coverBig }) {
    if (!this.playlists.some((p) => p.tracks.some((t) => t.id === id))) return;
    this.savePlaylists(this.playlists.map((p) => (p.tracks.some((t) => t.id === id) ? { ...p, tracks: p.tracks.map((t) => (t.id === id ? Object.assign(t, { ref, cover, coverBig }) : t)) } : p)));
  }
  night(dark) {
    const s = this.settings, name = dark ? s.nightTheme : s.dayTheme;
    if (s.followWindows && THEMES[name] && (s.theme !== name || s.bg !== THEMES[name].bg)) this.set({ theme: name, ...THEMES[name] });
  }
  took(r) { // tracks and playlists opened from files
    for (const p of r.playlists) {
      this.newPlaylist(p.name, p.tracks);
      this.toast(p.missing ? tr('Loaded {0}. {1} files could not be found.', p.name, p.missing) : tr('Loaded {0}', p.name));
    }
  }
  get still() { return this.low || this.settings.motion === 'off'; }
}
export const app = new App();

export async function boot() {
  const b = await call('boot');
  app.settings = { ...app.settings, ...b.settings };
  await speak(app.settings.uiLang);
  app.tracks = b.tracks; app.playlists = b.playlists; app.low = b.lowPower; app.weak = b.weak; app.spotify = b.spotify; app.info = b; app.scan.on = b.scanning;
  const on = window.toasti.on;
  on('tracks', (l) => { const m = new Map(app.tracks.map((t) => [t.id, t])); for (const t of l) m.set(t.id, t); app.tracks = [...m.values()]; });
  on('library', (l) => { app.tracks = l; });
  on('scan', (s) => { Object.assign(app.scan, s); if (s.error) app.toast(tr('Scan stopped. ') + tr(s.error)); });
  on('lookup', (x) => { app.lookup = x; });
  on('spotify', (v) => { app.spotify = v; app.spLists = []; });
  on('ytOut', () => { app.yt = { ...app.yt, connected: false, lists: [] }; });
  let dark = b.night;
  on('night', (v) => { dark = v; app.night(v); });
  app.solo = b.soloist; on('soloist', (s) => { app.solo = s; });
  app.web = b.web; app.mini = b.mini; on('web', (s) => { app.web = s; });
  on('taken', (l) => { app.taken = l; });
  on('copying', (x) => { app.copying = x; });
  on('linking', (x) => { if (app.linking) app.linking = x; });
  on('goto', (name, extra) => app.go(name, extra || {}));
  app.update = b.update;
  on('update', (u) => {
    app.update = u;
    app.offer(u);
    if (u.step === 'error' && u.asked) app.toast(u.error);
  });
  on('likeState', (s) => { app.likeState = s; }); on('likes', (l) => { app.likes = l; });
  call('likes').then((r) => { app.likes = r.list; app.likeState = r.state; if (app.settings.likeSpotify && b.spotify) setTimeout(() => call('syncLikes'), 4000); });
  if (['ready', 'available'].includes(b.update.step)) app.offer(b.update);
  call('history').then((l) => { app.history = l; });
  if (b.updatedFrom) app.toast(tr('Updated to {0}', b.version));
  $effect.root(() => { $effect(() => { app.settings.followWindows; app.settings.dayTheme; app.settings.nightTheme; untrack(() => app.night(dark)); }); });
  on('power', (v) => { app.low = v; });
  $effect.root(() => { $effect(paint); $effect(() => { app.settings.ytLists; app.settings.ytSignIn; untrack(() => app.loadYt()); }); });
  $effect.root(() => { $effect(() => { speak(app.settings.uiLang); }); });
  if (b.spotify) call('spLists').then((l) => { app.spLists = l; }).catch(() => {});
  return b;
}

function paint() {
  const s = app.settings, r = document.documentElement, v = (k, x) => r.style.setProperty('--' + k, x);
  const accent = (s.accentFromArt && app.artAccent) || s.accent;
  v('bg', s.bg); v('panel', s.panel); v('text', s.text); v('accent', accent); v('on-accent', inkOn(accent));
  v('link', contrast(accent, s.panel) >= 3 ? accent : mix(accent, s.text, 0.6));
  v('font', `"${s.font.replace(/["\\]/g, '')}", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`);
  v('size', s.fontSize + 'px'); v('r', s.radius + 'px'); v('row', { compact: 36, normal: 48, roomy: 60 }[s.density] + 'px');
  v('dim', s.bgDim + '%'); v('blur', (app.low ? 0 : s.bgBlur) + 'px');
  v('bg-image', s.bgImage ? `url("/media/image?p=${encodeURIComponent(s.bgImage)}")` : 'none');
  r.dataset.motion = app.low && s.motion === 'full' ? 'subtle' : s.motion;
  r.dataset.density = s.density; r.dataset.side = s.sidebarSide; r.dataset.low = app.low; r.dataset.image = !!s.bgImage;
}
export async function tint(url) {
  if (!app.settings.accentFromArt || !url) { app.artAccent = null; return; }
  app.artAccent = await accentFrom(url, app.settings.panel, app.settings.text).catch(() => null);
}
export const sorters = {
  title: (a, b) => collator.compare(a.title, b.title), artist: (a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.album, b.album) || a.disc - b.disc || a.no - b.no,
  album: (a, b) => collator.compare(a.album, b.album) || a.disc - b.disc || a.no - b.no, duration: (a, b) => a.duration - b.duration, format: (a, b) => collator.compare(a.format, b.format), added: (a, b) => a.added - b.added,
};
