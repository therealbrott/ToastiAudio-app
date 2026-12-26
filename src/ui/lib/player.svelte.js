import { untrack } from 'svelte';
import { app, tint } from './app.svelte.js';
import { lang, tr } from './i18n.svelte.js';
import { Engine } from './engine.js';
import { art, call, fits } from './util.js';
import { firstArtist, random, songKey, spread } from '../../shared/mix.js';

const engine = new Engine();
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

// Ten silent seconds. Windows lists whichever page plays sound, so while YouTube's page does, this keeps ToastiAudio's own name, art and buttons in front.
function hush() {
  const n = 80000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
  new Uint8Array(b.buffer, 44).fill(128);
  const el = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); el.loop = true; return el;
}

class Player {
  queue = $state.raw([]);
  index = $state(-1);
  playing = $state(false);
  loading = $state(false);
  time = $state(0);
  duration = $state(0);
  sleepAt = $state(0); // 0 off, -1 after this song
  ytUsed = $state(false);
  history = [];
  original = null;
  engine = engine;
  frame = null;
  spBad = 0;
  #nope = new Set(); #sized = new Set(); #mixing = 0;
  #run = 0; #poll = null; #mark = { time: 0, at: 0 }; #failed = 0; #yt = { tries: [] }; #asked = null; #sleep;

  get track() { return this.queue[this.index] || null; }
  get kind() { const s = this.track?.src; return s === 'yt' || s === 'spotify' ? s : s ? 'engine' : null; }
  // Exact position, for lyrics.
  now() {
    if (this.kind === 'engine') return engine.time;
    return this.playing ? this.#mark.time + (performance.now() - this.#mark.at) / 1000 : this.#mark.time;
  }
  #setMark(t) { this.#mark = { time: t, at: performance.now() }; this.time = t; this.#place(t); }
  // Tells Windows where the song is, only when its own guess would be off.
  #place(at, force) {
    const d = this.duration, rate = (this.kind !== 'spotify' && app.settings.speed) || 1, p = this.placed, now = performance.now();
    if (!force && p && p.d === d && p.rate === rate && Math.abs(p.at + (this.playing ? (now - p.now) / 1000 * rate : 0) - at) < 1.2) return;
    this.placed = { at, now, d, rate };
    try { d > 0 && !this.track?.live ? navigator.mediaSession.setPositionState({ duration: d, playbackRate: rate, position: Math.min(Math.max(0, at), d) }) : navigator.mediaSession.setPositionState(); } catch {}
  }

  start(b) {
    Object.assign(engine.on, {
      time: (t, d) => this.#tick(t, d),
      duration: (t, d) => { if (!t || t !== this.track) return; this.duration = d; if (t.src === 'local' && !t.duration) { t.duration = d; call('setDuration', t.id, d); } },
      ended: () => { if (this.kind === 'engine') this.next(true); },
      state: (s) => { if (this.kind !== 'engine') return; this.loading = s === 'waiting'; if (s === 'playing') this.#failed = 0; },
      error: (t) => this.#fail(t, 'could not be played'),
    });
    window.addEventListener('message', (e) => { if (this.frame && e.source === this.frame.contentWindow && e.data?.yt) this.#ytEvent(e.data); });
    window.toasti.on('remote', (c, v) => this.command(c, v));
    window.toasti.on('open', (r) => { app.took(r); if (r.tracks.length) this.play(r.tracks, 0); });
    if (b.queue?.tracks?.length) {
      this.queue = b.queue.tracks; this.index = Math.min(b.queue.index, b.queue.tracks.length - 1); this.duration = this.track?.duration || 0; this.#setMark(b.queue.time || 0);
      if (!app.settings.rememberSong) { this.index = 0; this.duration = this.track.duration || 0; this.#setMark(0); }
      this.cold = true;
      if (app.settings.autoplay || b.resume) setTimeout(() => { if (this.cold) this.toggle(true); }); // the sound engine gets its settings first
    }
    app.onLike = (l) => { if (l.length === 1) this.#closer(l[0]); }; app.onLeave = () => this.save();
    const ms = navigator.mediaSession;
    for (const [k, f] of [['play', () => this.toggle(true)], ['pause', () => this.toggle(false)], ['nexttrack', () => this.next()], ['previoustrack', () => this.prev()], ['seekto', (d) => this.seek(d.seekTime)], ['seekforward', () => this.skip(1)], ['seekbackward', () => this.skip(-1)], ['stop', () => this.toggle(false)]]) try { ms.setActionHandler(k, f); } catch {}
    $effect.root(() => {
      $effect(() => { engine.apply({ ...app.settings, eq: [...app.settings.eq], eqOn: app.settings.eqOn && fits(app.settings.eqFor, this.track) }); });
      $effect(() => { const v = app.settings.muted ? 0 : app.settings.volume, k = this.kind; if (k === 'yt') this.#toYt({ cmd: 'volume', v: v * 100 }); if (k === 'spotify') { clearTimeout(this.vt); this.vt = setTimeout(() => call('spVolume', v), 250); } });
      $effect(() => { app.settings.spotifyPlayer; this.spBad = 0; });
      $effect(() => { if (app.web.step === 'ready' || app.solo.step === 'ready') this.spBad = 0; });
      // While the last song plays, the similar ones that follow are already in the queue to see and change.
      $effect(() => {
        const s = app.settings, on = s.similar && s.repeat === 'off', t = this.track, last = !!t && this.index === this.queue.length - 1, go = on && last && this.playing;
        clearTimeout(this.mt);
        untrack(() => {
          if (!on && this.queue.some((x, i) => i > this.index && x.more)) this.queue = this.queue.filter((x, i) => i <= this.index || !x.more);
          if (go && !t.live && this.#asked !== t) this.mt = setTimeout(() => this.#ahead(t), 1500);
        });
      });
      // YouTube's sound does not pass through the engine, so Windows does the balance for it.
      $effect(() => { const yt = this.kind === 'yt', b = yt ? app.settings.balance : 0; this.track; clearTimeout(this.lt); if (b === (this.leaned ??= app.info.lean || 0) || !this.playing || this.loading) return; this.lt = setTimeout(() => this.#lean(b), 200); });
      $effect(() => { const v = app.settings.speed; if (this.kind === 'yt') this.#toYt({ cmd: 'rate', v }); });
      $effect(() => { const want = app.settings.loopback && app.settings.visualizer !== 'off' && fits(app.settings.vizFor, this.track) && !app.low && this.playing && (this.kind === 'yt' || this.kind === 'spotify'); engine.listen(want).catch(() => {}); });
      $effect(() => {
        // The Spotify app shows its own songs to Windows. Its hidden players leave that to ToastiAudio.
        const t = this.track, on = this.playing, solo = ['solo', 'web'].includes(app.settings.spotifyPlayer) || !!t?.instead;
        call('playing', on, t ? [t.title, t.artist].filter(Boolean).join(tr(' by ')) : '', t && { id: t.id, title: t.title, artist: t.artist, album: t.album, path: t.path });
        ms.playbackState = on ? 'playing' : 'paused';
        if (!t) { ms.metadata = null; this.carded = ''; } else if (this.kind !== 'spotify' || solo) this.#card(t);
        untrack(() => this.#place(this.now(), true));
        if (this.kind === 'yt' || (solo && this.kind === 'spotify')) { this.quiet ||= hush(); on ? this.quiet.play().catch(() => {}) : this.quiet.pause(); } else if (this.quiet) { this.quiet.pause(); this.quiet.removeAttribute('src'); this.quiet.load(); this.quiet = null; }
      });
      $effect(() => { if (app.settings.taskbarProgress) call('progress', this.duration ? Math.round((this.time / this.duration) * 100) / 100 : 0, !this.playing); });
      $effect(() => { call('screenOn', app.settings.screenOn && this.playing && app.view.name === 'lyrics' && !app.mini); });
      $effect(() => { app.settings.accentFromArt; tint(art(this.track, 96)); });
      $effect(() => { if (this.time >= 15 && this.playing && this.fresh) { this.fresh = false; const t = this.track; if (t) untrack(() => app.heard(t)); } });
      $effect(() => { this.queue; this.index; this.playing; app.settings.remember; app.settings.rememberSong; clearTimeout(this.st); this.st = setTimeout(() => this.save(), 800); });
      $effect(() => { this.queue; this.index; this.playing; app.settings.volume; app.settings.muted; app.settings.shuffle; app.settings.repeat; app.settings.bg; app.settings.accent; if (app.settings.remoteOn) this.share(); });
    });
    setInterval(() => { if (this.playing) { this.save(); if (app.settings.remoteOn) this.share(); } }, 10000);
  }
  // Windows takes web art as it is, but art from this PC only as a blob.
  async #card(t) {
    const key = t.id + art(t, 320);
    if (this.carded === key) return;
    this.carded = key;
    const meta = (artwork) => { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || '', artwork }); };
    const url = art(t, 320);
    if (/^https:/.test(url)) return meta([{ src: url }]);
    meta([]);
    if (!url) return;
    const r = await fetch(url).catch(() => null);
    if (!r?.ok || this.carded !== key) return;
    URL.revokeObjectURL(this.cardUrl); this.cardUrl = URL.createObjectURL(await r.blob());
    if (this.carded === key) meta([{ src: this.cardUrl, type: 'image/jpeg' }]);
  }
  save() {
    const { remember: all, rememberSong: song } = app.settings, t = this.track;
    call('saveQueue', all ? { tracks: this.queue, index: song ? this.index : 0, time: song ? this.now() : 0 } : song && t ? { tracks: [t], index: 0, time: this.now() } : null);
  }
  share() {
    const ar = lang.rtl;
    const s = app.settings, slim = (t) => t && { id: t.id, title: t.title, artist: t.artist, duration: t.duration || 0, cover: /^https:/.test(t.cover || '') ? t.cover : '' };
    call('remoteState', { ar, track: this.track && { ...slim(this.track), duration: this.duration || this.track.duration || 0 }, playing: this.playing, time: this.now(), speed: s.speed, volume: s.muted ? 0 : s.volume, shuffle: s.shuffle, repeat: s.repeat, next: this.queue.slice(this.index + 1, this.index + 21).map((t, k) => ({ ...slim(t), i: this.index + 1 + k })), theme: { bg: s.bg, panel: s.panel, text: s.text, accent: s.accent } });
  }

  play(tracks, i = 0) {
    if (!tracks.length) return;
    this.original = null; this.#nope.clear();
    if (app.settings.shuffle) {
      this.original = tracks;
      const rest = tracks.slice(); const [first] = rest.splice(i, 1);
      this.queue = [first, ...this.#mix(rest, first)]; this.index = 0;
    } else { this.queue = tracks.slice(); this.index = i; }
    this.#failed = 0;
    this.#open();
  }
  playNext(tracks) { if (this.index < 0) return this.play(tracks); const q = this.queue.slice(); q.splice(this.index + 1, 0, ...tracks); this.queue = q; if (this.original) this.original = [...this.original, ...tracks]; }
  // Songs you add go before the similar ones that were only lined up to keep the music going.
  add(tracks) { if (this.index < 0) return this.play(tracks); const k = this.queue.findIndex((t, i) => i > this.index && t.more), at = k < 0 ? this.queue.length : k; this.queue = [...this.queue.slice(0, at), ...tracks, ...this.queue.slice(at)]; if (this.original) this.original = [...this.original, ...tracks]; }
  jump(i) { if (i >= 0 && i < this.queue.length) { this.index = i; this.#open(); } }
  remove(i) {
    const q = this.queue.slice(); q.splice(i, 1);
    if (i === this.index) { this.queue = q; if (q.length) { this.index = Math.min(i, q.length - 1); this.playing ? this.#open() : this.#halt(); } else this.clear(); return; }
    if (i < this.index) this.index--;
    this.queue = q;
  }
  move(from, to) {
    const cur = this.track, q = this.queue.slice(); const [t] = q.splice(from, 1); q.splice(to, 0, t);
    this.queue = q;
    this.index = from === this.index ? to : q.indexOf(cur);
  }
  clear() { this.#run++; this.#halt(); this.queue = []; this.index = -1; this.playing = false; this.duration = 0; this.#setMark(0); }
  #mix(tracks, after) {
    if (app.settings.shuffleStyle === 'random') return random(tracks);
    const since = Date.now() - 12 * 3600e3, recent = new Set(); for (const t of app.history) { if (t.at < since || recent.size >= 60) break; recent.add(songKey(t)); }
    return spread(tracks, { after, recent });
  }
  // Off, shuffle, smart shuffle, and round again.
  nextShuffle() { const s = app.settings; this.setShuffle(!s.shuffle || !s.smart, s.shuffle && !s.smart); }
  setShuffle(on, smart = false) {
    const was = app.settings.shuffle;
    app.set({ shuffle: on, smart: on && smart });
    if (this.index < 0) return;
    const cur = this.track;
    if (!smart) { const q = this.queue.filter((t, i) => i <= this.index || !t.pick); if (q.length !== this.queue.length) this.queue = q; }
    if (on && !was) { this.original = this.queue; this.queue = [...this.queue.slice(0, this.index + 1), ...this.#mix(this.queue.slice(this.index + 1), cur)]; }
    else if (!on && this.original) {
      const q = this.original.slice(), key = songKey(cur); let i = q.indexOf(cur); if (i < 0) i = q.findIndex((t) => songKey(t) === key);
      if (i >= 0) q[i] = cur; else { const before = this.queue.slice(0, this.index).findLast((t) => q.includes(t)); i = q.indexOf(before) + 1; q.splice(i, 0, cur); } // the song playing was a suggestion
      this.queue = q; this.index = i; this.original = null;
    }
    if (smart) this.#suggest();
  }
  get #smart() { const s = app.settings; return s.shuffle && s.smart && this.index >= 0; }
  #alike(t) { return !t || t.live || t.src === 'url' ? [] : call('similar', $state.snapshot(t)).catch(() => []); }
  // Songs from that list that are not already around.
  #fresh(l, n) {
    if (app.settings.smartAdds !== 'new' || !l.length) return [];
    const had = new Set([...this.queue, ...app.history.slice(0, 60)].map(songKey)), out = [];
    for (const t of random(l.slice(0, 15))) { const k = songKey(t); if (out.length >= n || had.has(k) || this.#nope.has(firstArtist(t))) continue; had.add(k); out.push({ ...t, pick: true }); }
    return out;
  }
  // Smart shuffle: one new song after every three of yours, looked up a few songs ahead with one small request each.
  async #suggest() {
    if (!this.#smart || app.settings.smartAdds !== 'new') return;
    const run = ++this.#mixing;
    for (let n = 0; n < 2; n++) {
      const q = this.queue; let at = this.index;
      for (let i = q.length - 1; i > at; i--) if (q[i].pick) { at = i; break; }
      if (at - this.index > 5) return;
      const own = q.slice(at + 1, at + 4); if (!own.length && at !== this.index) return;
      const spot = own.at(-1) || q[at], l = await this.#alike(own.length ? own[Math.floor(Math.random() * own.length)] : q[at]);
      if (run !== this.#mixing || !this.#smart) return;
      const i = this.queue.indexOf(spot), [t] = i >= this.index ? this.#fresh(l, 1) : [];
      if (!t) return;
      this.queue = [...this.queue.slice(0, i + 1), t, ...this.queue.slice(i + 1)];
    }
  }
  // A liked song brings similar ones forward, from the queue and new.
  async #closer(seed) {
    if (!this.#smart) return;
    const l = await this.#alike(seed); if (!this.#smart) return;
    const keys = new Set(l.map(songKey)), who = new Set([firstArtist(seed), ...l.map(firstArtist)]), rest = this.queue.slice(this.index + 1), me = songKey(seed);
    const near = rest.filter((t) => !t.pick && songKey(t) !== me && (keys.has(songKey(t)) || who.has(firstArtist(t)))).slice(0, 2), fresh = this.#fresh(l, 2), up = [];
    for (let i = 0; i < 2; i++) up.push(...[near[i], fresh[i]].filter(Boolean));
    if (up.length) this.queue = [...this.queue.slice(0, this.index + 1), ...up, ...rest.filter((t) => !near.includes(t))];
  }
  #after() { // where playback goes on its own
    if (this.index + 1 < this.queue.length) return this.index + 1;
    return app.settings.repeat === 'all' && this.queue.length ? 0 : -1;
  }
  next(auto = false, overlap = 0) {
    if (!auto && this.track?.pick && this.now() < 30 && !app.liked(this.track)) { // not that artist, then
      const who = firstArtist(this.track); this.#nope.add(who); this.queue = this.queue.filter((t, i) => i <= this.index || !t.pick || firstArtist(t) !== who);
    }
    if (auto && this.sleepAt === -1) { this.sleepAt = 0; this.#halt(); this.playing = false; this.#setMark(0); this.cold = true; return; }
    if (auto && app.settings.repeat === 'one') return this.#open();
    const i = this.#after();
    if (i < 0) { if (auto && app.settings.similar && this.track && !this.track.live) return this.#more(); if (auto) { this.#halt(); this.playing = false; this.#setMark(0); this.cold = true; } return; }
    this.index = i; this.#open({ overlap });
  }
  async #ahead(t) {
    this.#asked = t;
    const l = await call('similar', $state.snapshot(t)).catch(() => []), s = app.settings;
    if (this.track?.id !== t.id || this.index !== this.queue.length - 1 || !s.similar || s.repeat !== 'off') return false;
    const had = new Set(this.queue.map(songKey)), fresh = l.filter((x) => !had.has(songKey(x)) && had.add(songKey(x))).map((x) => ({ ...x, more: true }));
    if (!fresh.length) return false;
    this.queue = [...this.queue, ...fresh]; if (this.original) this.original = [...this.original, ...fresh];
    return true;
  }
  async #more() {
    const t = this.track, run = this.#run;
    this.loading = true;
    const got = await this.#ahead(t);
    if (run !== this.#run) return;
    if (got) { this.index++; return this.#open(); }
    this.#halt(); this.playing = this.loading = false; this.#setMark(0); this.cold = true;
  }
  prev() { if (app.settings.prevRestarts && this.now() > 3 || this.index <= 0) return this.seek(0); this.index--; this.#open(); }

  #halt(keep) {
    clearInterval(this.#poll); this.#poll = null;
    if (keep !== 'engine') engine.stop();
    if (keep !== 'yt' && this.ytUsed) this.#toYt({ cmd: 'stop' });
    if (keep !== 'spotify' && this.spLive) { this.spLive = false; call('spPause').catch(() => {}); }
  }
  async #open({ at = 0, overlap = 0 } = {}) {
    let t = this.track;
    const run = ++this.#run;
    if (!t) return;
    if (t.src === 'spotify' && !t.instead && (app.settings.spotifyPlayer === 'here' || Date.now() < this.spBad)) {
      const swapped = await call('spSwap', $state.snapshot(t)).catch(() => null);
      if (run !== this.#run) return;
      if (swapped) { const q = this.queue.slice(); q[this.index] = t = swapped; this.queue = q; }
    }
    this.#suggest();
    const kind = this.kind;
    this.cold = false; this.fresh = at < 1; this.#halt(kind);
    // YouTube's player holds a lot of memory, so it goes once other music has been on for a while.
    clearTimeout(this.yd); if (kind !== 'yt' && this.ytUsed) this.yd = setTimeout(() => { if (this.kind !== 'yt') { this.ytUsed = false; this.frame = null; } }, 45e3);
    this.playing = true; this.loading = kind !== 'engine' || t.src === 'url'; this.duration = t.duration || 0; this.#setMark(at);
    try {
      if (kind === 'engine') await engine.play(t, { at, overlap });
      else if (kind === 'yt') {
        if (!t.ref) {
          engine.stop(); if (this.ytUsed) this.#toYt({ cmd: 'stop' });
          const ref = await call('ytFind', { id: t.id, title: t.title, artist: t.artist, duration: t.duration });
          if (run !== this.#run) return;
          if (!ref) return this.#instead(t, at, 'was not found on YouTube Music');
          t.ref = ref; t.cover = `https://i.ytimg.com/vi/${ref}/mqdefault.jpg`; t.coverBig = `https://i.ytimg.com/vi/${ref}/hqdefault.jpg`; app.found(t);
          if (!this.playing) { this.cold = true; this.loading = false; return; }
          this.queue = this.queue.slice();
        }
        this.ytUsed = true; if (!app.settings.showPanel) app.set({ showPanel: true }); this.#yt = { tries: [t.ref] }; this.#toYt({ cmd: 'load', id: t.ref, at, play: true }); this.#toYt({ cmd: 'volume', v: app.settings.muted ? 0 : app.settings.volume * 100 }); }
      else { await call('spPlay', t.ref, at * 1000, !!t.instead); if (run !== this.#run) return; this.spLive = true; this.loading = false; this.#failed = 0; this.#setMark(at); this.#watchSpotify(run); }
      // Looks up the next copied song early, so it starts without a wait.
      const n = this.queue[this.#after()];
      if (n?.src === 'yt' && !n.ref) call('ytFind', { id: n.id, title: n.title, artist: n.artist, duration: n.duration }).catch(() => {});
    } catch (e) { if (run === this.#run) { if (kind === 'spotify') {
      if (t.instead) return this.#noSpotify(t, e.message);
      // Songs never just stop here: YouTube Music or your own file takes over, for ten minutes before Spotify is tried again.
      if (Date.now() >= this.spBad) { this.spBad = Date.now() + 6e5; app.toast(tr('{0}. Playing from YouTube Music instead.', tr(e.message))); return this.#open({ at }); }
      app.toast(e.message); this.playing = this.loading = false; this.cold = true; } else this.#fail(t, 'could not be played'); } }
  }
  // YouTube Music does not have it, so Spotify plays it when an account is connected.
  async #instead(t, at, why) {
    const run = this.#run, s = app.spotify ? await call('spInstead', $state.snapshot(t)).catch(() => null) : null;
    if (run !== this.#run) return;
    if (!s) return this.#fail(t, why);
    const q = this.queue.slice(); q[this.index] = { ...t, ...s, src: 'spotify', instead: true }; this.queue = q;
    if (this.playing) return this.#open({ at });
    this.cold = true; this.loading = false;
  }
  #noSpotify(t, why) {
    if (!/^Sign in to Spotify's web/.test(why)) return this.#fail(t, 'is not on YouTube Music, and Spotify could not play it');
    app.toast(tr("{0} is only on Spotify. Sign in to Spotify's web player once and ToastiAudio can play it.", t.title), { label: tr('Sign in'), run: () => app.try(() => call('webOpen')) });
    this.#fail(t, '');
  }
  async #lean(b, again = true) {
    if (await call('lean', b).catch(() => false)) { this.leaned = b; return; }
    if (again) this.lt = setTimeout(() => this.#lean(b, false), 1500); // the sound had not started yet
  }
  #fail(t, why) {
    if (t !== this.track) return;
    if (why) app.toast(tr(`{0} ${why}`, t.title));
    this.loading = false;
    if (++this.#failed >= 4 || this.#after() < 0) { this.playing = false; this.cold = true; this.#halt(); return; }
    this.next();
  }
  #tick(t, d) {
    if (this.kind !== 'engine') return;
    this.time = t; this.#place(t);
    if (!Number.isFinite(d) || !this.playing || app.settings.repeat === 'one' || this.sleepAt === -1) return;
    const i = this.#after(), n = this.queue[i], left = (d - t) / app.settings.speed;
    if (!n || n.src !== 'local' || i === this.index) return;
    const x = Math.min(app.settings.crossfade, d / 3);
    if (left < x + 12) engine.prepare(n);
    if (x > 0 && left <= x && left > 0.2) this.next(true, Math.max(0.3, left - 0.1));
  }

  toggle(want = !this.playing) {
    if (!this.track) { if (app.tracks.length && want) this.play(app.tracks, 0); return; }
    if (want === this.playing) return;
    if (want && this.cold) return this.#open({ at: this.time });
    const k = this.kind;
    if (k !== 'engine') this.#setMark(this.now());
    this.playing = want;
    if (k === 'engine') want ? engine.resume() : engine.pause();
    else if (k === 'yt') this.#toYt({ cmd: want ? 'play' : 'pause' });
    else { const run = this.#run; call(want ? 'spResume' : 'spPause').catch((e) => { app.toast(e.message); this.playing = !want; }); if (want) this.#watchSpotify(run); else clearInterval(this.#poll); }
  }
  seek(t) {
    if (!this.track || this.track.live) return;
    t = Math.max(0, this.duration ? Math.min(t, this.duration - 0.2) : t);
    this.#setMark(t);
    if (this.cold) return;
    if (this.kind === 'engine') engine.seek(t);
    else if (this.kind === 'yt') this.#toYt({ cmd: 'seek', at: t });
    else { clearTimeout(this.seeking); this.seeking = setTimeout(() => call('spSeek', t).catch((e) => app.toast(e.message)), 150); }
    if (app.settings.remoteOn) this.share();
  }
  skip(dir) { this.seek(this.now() + dir * app.settings.skipSeconds); }
  volume(v) { v = Math.min(1, Math.max(0, v)); app.set({ volume: v, muted: false, ...(v >= 0.1 ? { lastVolume: v } : {}) }); }
  // Silent also means turned down to nothing, so this always brings sound back.
  mute() { const s = app.settings; s.muted || !s.volume ? app.set({ muted: false, volume: s.volume || s.lastVolume }) : app.set({ muted: true }); }
  cycleRepeat() { app.set({ repeat: { off: 'all', all: 'one', one: 'off' }[app.settings.repeat] }); }
  sleep(min) {
    clearTimeout(this.#sleep);
    this.sleepAt = min > 0 ? Date.now() + min * 60e3 : min;
    if (min > 0) this.#sleep = setTimeout(() => { this.sleepAt = 0; this.toggle(false); }, min * 60e3);
  }
  command(c, v) {
    const num = Number.isFinite(v);
    ({ toggle: () => this.toggle(), next: () => this.next(), prev: () => this.prev(), seek: () => num && this.seek(v), volume: () => num && this.volume(v), louder: () => this.volume(app.settings.volume + 0.05), quieter: () => this.volume(app.settings.volume - 0.05),
      mute: () => this.mute(), forward: () => this.skip(1), back: () => this.skip(-1), lyrics: () => app.go(app.view.name === 'lyrics' ? 'songs' : 'lyrics'), mini: () => app.setMini(app.mini ? '' : app.settings.miniStyle),
      shuffle: () => this.nextShuffle(), like: () => this.track && app.like([this.track]), repeat: () => this.cycleRepeat(), jump: () => Number.isInteger(v) && this.jump(v), play: () => { this.playNext([v]); if (this.track !== v) this.next(); }, queue: () => this.add([v]) })[c]?.();
  }

  // Browser extensions only reach pages opened after them.
  freshYt() { if (!this.ytUsed) return; const on = this.kind === 'yt' && this.playing, at = this.now(); this.ytUsed = false; this.frame = null; if (this.kind === 'yt') { this.playing = false; this.cold = true; this.#setMark(at); if (on) setTimeout(() => this.toggle(true), 100); } }
  #toYt(m) { this.frame?.contentWindow ? this.frame.contentWindow.postMessage(m, new URL(this.frame.src).origin) : (this.ytWait ||= []).push(m); }
  attach(frame) {
    frame.addEventListener('load', () => { this.frame = frame; const w = this.ytWait || []; this.ytWait = null; w.forEach((m) => this.#toYt(m)); }, { once: true });
  }
  async #ytEvent(m) {
    if (this.kind !== 'yt') return;
    if (m.duration > 0) this.#rightLength(m.duration);
    if (m.type === 'time') { this.duration = m.duration || this.duration; this.#setMark(m.time); }
    if (m.type === 'state') {
      if (m.duration) this.duration = m.duration;
      if (m.state === 1) { this.playing = true; this.loading = false; this.#failed = 0; }
      if (m.state === 2) { this.#setMark(this.now()); this.playing = false; }
      if (m.state === 3) this.loading = true;
      if (m.state === 0) this.next(true);
    }
    if (m.type === 'error') {
      const t = this.track, run = this.#run;
      if (m.code === 'offline') return this.#fail(t, 'needs an internet connection');
      if (app.settings.ytRetry && this.#yt.tries.length < 4) {
        const r = await call('ytSearch', `${t.artist} ${t.title}`, this.#yt.tries.length % 2 ? 'song' : 'video').catch(() => null);
        if (run !== this.#run) return;
        const key = (s) => s.toLowerCase().replace(/[([].*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        const alt = r?.tracks.sort((a, b) => Math.abs(a.duration - t.duration) - Math.abs(b.duration - t.duration)).find((x) => !this.#yt.tries.includes(x.ref) && key(x.title).includes(key(t.title)) && (!t.duration || Math.abs(x.duration - t.duration) < 25));
        if (alt) { this.#yt.tries.push(alt.ref); return this.#toYt({ cmd: 'load', id: alt.ref, play: true }); }
      }
      this.#instead(t, 0, 'is not allowed to play outside YouTube');
    }
  }
  // A match of the wrong length is looked up once more, which also mends ones saved by older versions.
  async #rightLength(d) {
    const t = this.track, run = this.#run, y = this.#yt;
    if (y.checked || !t.id.startsWith('find:') || !t.duration || this.#sized.has(t.id)) return;
    y.checked = true; // one try each time it plays
    this.#sized.add(t.id);
    if (y.tries.length > 1 || Math.abs(d - t.duration) < 12) return;
    const ref = await call('ytFind', { id: t.id, title: t.title, artist: t.artist, duration: t.duration, again: true }).catch(() => { this.#sized.delete(t.id); return null; });
    if (run !== this.#run || !ref || ref === t.ref || y.tries.includes(ref)) return;
    t.ref = ref; t.cover = `https://i.ytimg.com/vi/${ref}/mqdefault.jpg`; t.coverBig = `https://i.ytimg.com/vi/${ref}/hqdefault.jpg`; app.found(t);
    this.queue = this.queue.slice(); y.tries.push(ref); this.duration = t.duration; this.#setMark(0); this.#toYt({ cmd: 'load', id: ref, play: this.playing });
  }
  #watchSpotify(run) {
    clearInterval(this.#poll);
    let last = performance.now(), busy = false, early = 0;
    this.#poll = setInterval(async () => {
      if (run !== this.#run) return clearInterval(this.#poll);
      const t = this.now(); this.time = Math.min(t, this.duration || t);
      const ending = this.duration && t >= this.duration - 0.4, gap = performance.now() - last;
      if (busy || !(gap > 6000 || (ending && gap > 700))) return;
      busy = true;
      try {
        const s = await call('spState');
        if (run !== this.#run || !this.playing) return;
        const mine = s.ref === this.track.ref || s.from === this.track.ref;
        if (ending && (!mine || !s.playing || s.time < 2)) return this.next(true);
        if (!mine || !s.playing) { if (++early < 2) return; clearInterval(this.#poll); this.#setMark(mine ? s.time : t); this.playing = false; if (!mine) { this.cold = true; this.spLive = false; } return; }
        early = 0; this.#setMark(s.time);
      } catch (e) { app.toast(e.message); await sleepMs(4000); } finally { busy = false; last = performance.now(); }
    }, 500);
  }
}
export const player = new Player();
