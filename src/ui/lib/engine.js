import { EQ_BANDS } from '../../shared/settings.js';

const enc = encodeURIComponent;
const NATIVE = new Set(['mp3', 'flac', 'wav', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'webm', 'weba', 'mp4']);
const ext = (p) => p.split('.').pop().toLowerCase();

// Two decks feed one chain: deck > levelling > fade > pre-amp > equaliser > mono > balance > volume > analyser.
export class Engine {
  on = { time() {}, ended() {}, state() {}, error() {}, duration() {} };
  s = {};
  constructor() { this.decks = [this.#deck(), this.#deck()]; this.i = 0; }
  get cur() { return this.decks[this.i]; }
  get other() { return this.decks[1 - this.i]; }

  #deck() {
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto';
    const d = { el, track: null, want: false, decoded: false, hls: null };
    el.addEventListener('timeupdate', () => { if (d === this.cur) this.on.time(el.currentTime, el.duration); });
    el.addEventListener('durationchange', () => { if (d === this.cur && Number.isFinite(el.duration)) this.on.duration(d.track, el.duration); });
    el.addEventListener('ended', () => { if (d === this.cur) this.on.ended(); });
    el.addEventListener('playing', () => { if (d === this.cur) this.on.state('playing'); });
    el.addEventListener('waiting', () => { if (d === this.cur) this.on.state('waiting'); });
    el.addEventListener('error', () => {
      if (!d.track || !el.getAttribute('src')) return;
      if (d.track.src === 'local' && !d.decoded) { // a codec Chromium cannot read inside a familiar file type
        d.decoded = true; el.src = '/media/decoded?p=' + enc(d.track.path);
        if (d.at) el.currentTime = d.at;
        if (d.want) el.play().catch(() => {});
      } else if (d === this.cur) this.on.error(d.track);
      else d.track = null;
    });
    return d;
  }
  #graph() {
    if (this.ctx) return;
    const c = this.ctx = new AudioContext({ latencyHint: 'playback' });
    const g = () => c.createGain();
    this.pre = g(); this.monoNode = g(); this.pan = c.createStereoPanner(); this.master = g(); this.pauseGain = g();
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.maxDecibels = -8; this.analyser.minDecibels = -88;
    this.eq = EQ_BANDS.map((f, i) => { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
    for (const d of this.decks) { d.node = c.createMediaElementSource(d.el); d.level = g(); d.fade = g(); d.node.connect(d.level).connect(d.fade).connect(this.pre); }
    this.#wire(false);
    this.apply(this.s, true);
  }
  #wire(eq) {
    if (this.wired === eq) return;
    this.wired = eq;
    this.pre.disconnect(); this.eq.forEach((b) => b.disconnect());
    let n = this.pre;
    if (eq) for (const b of this.eq) n = n.connect(b);
    n.connect(this.monoNode); this.monoNode.connect(this.pan).connect(this.pauseGain).connect(this.analyser).connect(this.master).connect(this.ctx.destination);
  }
  apply(s) {
    this.s = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, 0.015);
    to(this.pre.gain, 10 ** (s.preamp / 20)); to(this.pan.pan, s.balance);
    this.monoNode.channelCount = s.mono ? 1 : 2; this.monoNode.channelCountMode = s.mono ? 'explicit' : 'max';
    this.#wire(s.eqOn);
    s.eq.forEach((v, i) => to(this.eq[i].gain, v));
    to(this.master.gain, s.muted ? 0 : s.volume ** 2);
    this.analyser.smoothingTimeConstant = s.vizSmooth / 100;
    for (const d of this.decks) { this.#rate(d); if (d.track) this.#level(d); }
    if (this.sink !== s.outputDevice) { this.sink = s.outputDevice; this.ctx.setSinkId(s.outputDevice).catch(() => { this.sink = ''; this.ctx.setSinkId('').catch(() => {}); }); }
  }
  #rate(d) { const live = d.track?.live; d.el.preservesPitch = this.s.keepPitch; d.el.defaultPlaybackRate = d.el.playbackRate = live ? 1 : this.s.speed; }
  #level(d) {
    const m = this.s.replaygain, db = m === 'off' ? 0 : (m === 'album' ? d.track.rgA ?? d.track.rgT : d.track.rgT) ?? 0;
    d.level.gain.value = Math.min(4, 10 ** (db / 20));
  }
  #load(d, track, at = 0) {
    d.hls?.destroy(); d.hls = null;
    d.track = track; d.want = false; d.at = at;
    d.decoded = track.src === 'local' && !NATIVE.has(ext(track.path));
    const direct = track.src === 'local' ? `/media/${d.decoded ? 'decoded' : 'file'}?p=${enc(track.path)}` : null;
    if (track.src === 'url' && (track.hls || /\.m3u8(\?|$)/i.test(track.url))) {
      import('hls.js').then(({ default: Hls }) => { if (d.track !== track) return; d.hls = new Hls({ xhrSetup: (_x, u) => { if (!/^https:\/\//i.test(u)) throw new Error('Blocked address'); } }); d.hls.loadSource(track.url); d.hls.attachMedia(d.el); d.hls.on(Hls.Events.ERROR, (_e, x) => { if (x.fatal && d === this.cur) this.on.error(track); }); if (d.want) d.el.play().catch(() => {}); });
    } else d.el.src = direct || '/media/stream?u=' + enc(track.url);
    if (at) d.el.currentTime = at;
    this.#rate(d); this.#level(d);
  }
  #clear(d) { d.track = null; d.want = false; d.hls?.destroy(); d.hls = null; d.el.pause(); if (d.el.getAttribute('src')) { d.el.removeAttribute('src'); d.el.load(); } }

  prepare(track) { this.#graph(); if (this.other.track !== track && !this.fading) this.#load(this.other, track); }
  // overlap > 0 crossfades out of whatever is playing now.
  async play(track, { at = 0, overlap = 0, paused = false } = {}) {
    this.#graph();
    clearTimeout(this.fading); this.fading = null;
    clearTimeout(this.pausing); this.pausing = null;
    const old = this.cur, next = this.other, t = this.ctx.currentTime;
    if (next.track !== track || at) this.#load(next, track, at);
    this.i = 1 - this.i;
    for (const d of [old, next]) d.fade.gain.cancelScheduledValues(t);
    if (overlap && old.track && !old.el.paused) {
      const n = 33, up = Float32Array.from({ length: n }, (_, k) => Math.sin((k / (n - 1)) * Math.PI / 2));
      next.fade.gain.setValueCurveAtTime(up, t, overlap); old.fade.gain.setValueCurveAtTime(up.slice().reverse(), t, overlap);
      this.fading = setTimeout(() => { this.fading = null; this.#clear(old); }, overlap * 1000 + 60);
    } else { next.fade.gain.setValueAtTime(1, t); this.#clear(old); }
    if (paused) return;
    next.want = true;
    this.pauseGain.gain.cancelScheduledValues(t); this.pauseGain.gain.setValueAtTime(1, t);
    if (this.ctx.state !== 'running') await this.ctx.resume();
    await next.el.play().catch((e) => { if (e.name === 'NotAllowedError') throw e; });
  }
  async resume() {
    const d = this.cur; d.want = true;
    clearTimeout(this.pausing); this.pausing = null;
    await this.ctx.resume();
    const t = this.ctx.currentTime, g = this.pauseGain.gain;
    g.cancelScheduledValues(t);
    if (this.s.fadePause) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + 0.25); } else g.setValueAtTime(1, t);
    if (d.track?.live) this.#load(d, d.track), d.want = true;
    await d.el.play().catch(() => {});
  }
  pause() {
    if (!this.ctx) return;
    const stop = () => { this.pausing = null; for (const d of this.decks) { d.want = false; d.el.pause(); } this.ctx.suspend(); };
    if (this.fading) { clearTimeout(this.fading); this.fading = null; this.#clear(this.other); const t = this.ctx.currentTime; this.cur.fade.gain.cancelScheduledValues(t); this.cur.fade.gain.setValueAtTime(1, t); }
    if (!this.s.fadePause) return stop();
    const t = this.ctx.currentTime, g = this.pauseGain.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.2);
    this.pausing = setTimeout(stop, 220);
  }
  stop() { if (!this.ctx) return; clearTimeout(this.fading); this.fading = null; clearTimeout(this.pausing); for (const d of this.decks) this.#clear(d); this.ctx.suspend(); }
  seek(t) { this.cur.at = t; this.cur.el.currentTime = t; }
  get time() { return this.cur.el.currentTime; }

  // System sound for the visualiser while Spotify or YouTube plays.
  async listen(on) {
    if (!on) { this.loop?.stream.getTracks().forEach((t) => t.stop()); this.loop?.ctx.close(); this.loop = null; return; }
    if (this.loop) return;
    const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: { frameRate: 1, width: 64, height: 64 } });
    const ctx = new AudioContext(), analyser = ctx.createAnalyser();
    analyser.fftSize = 2048; analyser.maxDecibels = -8; analyser.minDecibels = -88; analyser.smoothingTimeConstant = this.s.vizSmooth / 100;
    ctx.createMediaStreamSource(stream).connect(analyser);
    this.loop = { stream, ctx, analyser };
  }
}
