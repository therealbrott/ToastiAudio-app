import { lang, tr } from './i18n.svelte.js';
import { app } from './app.svelte.js';
import { parseLrc } from './lrc.js';
import { player } from './player.svelte.js';
import { call } from './util.js';

// Lyrics for the current song, falling back to captions made on this PC.
class Words {
  lines = $state.raw([]);
  synced = $state(false);
  source = $state('');
  state = $state('idle'); // idle, loading, ready, none, error
  error = $state('');
  cap = $state({ on: false, step: '', done: 0, device: '', lang: '' });
  #worker = null; #for = null; #token = 0;

  watch() {
    $effect(() => { const t = player.track, mode = app.settings.lyrics, c = app.settings.captions; void c; this.load(t, mode); });
  }
  async load(t = player.track, mode = app.settings.lyrics) {
    const n = ++this.#token;
    if (this.#for !== t?.id) this.stopCaptions();
    this.lines = []; this.source = ''; this.synced = false; this.error = '';
    if (!t || t.live) { this.state = 'none'; return; }
    this.state = 'loading';
    let r = null;
    try { r = await call('lyrics', $state.snapshot(t)); } catch (e) { this.error = e.message; }
    if (n !== this.#token) return;
    if (r) { const l = parseLrc(r.text); this.lines = l; this.synced = l.some((x) => x.t !== null); this.source = r.source; this.state = 'ready'; return; }
    this.state = this.error ? 'error' : 'none';
    if (mode === 'off' || !app.settings.captions || t.src !== 'local') return;
    const saved = await call('getCaptions', $state.snapshot(t));
    if (n !== this.#token) return;
    if (saved?.length) return this.#show(saved, 'Auto captions');
    this.caption(t);
  }
  #show(lines, source) { this.lines = lines; this.synced = true; this.source = source; this.state = lines.length ? 'ready' : 'none'; }

  async caption(t = player.track) {
    if (!t || t.src !== 'local' || this.#for === t.id) return;
    this.stopCaptions();
    this.#for = t.id;
    this.cap = { on: true, step: tr('Reading the song'), done: 0, device: '', lang: '' };
    try {
      const buf = await (await fetch('/media/pcm?p=' + encodeURIComponent(t.path))).arrayBuffer();
      if (this.#for !== t.id) return;
      const audio = new Float32Array(buf, 0, Math.floor(buf.byteLength / 4));
      if (audio.length < 16000) throw new Error(tr('This file has no readable sound'));
      this.#worker ||= new Worker(new URL('./captions.worker.js', import.meta.url), { type: 'module' });
      this.#worker.onmessage = ({ data: m }) => {
        if (this.#for !== t.id) return;
        if (m.type === 'download') { this.cap.step = m.got < m.of ? tr('Downloading the caption model') : tr('Starting the caption model'); this.cap.done = m.got / m.of; }
        if (m.type === 'device') { this.cap.device = m.device; this.cap.step = tr('Listening to the song'); this.cap.done = 0; }
        if (m.type === 'language' && m.language) this.cap.lang = new Intl.DisplayNames([lang.rtl ? 'ar' : 'en'], { type: 'language' }).of(m.language);
        if (m.type === 'lines') { this.cap.done = m.done; if (m.lines.length) this.#show(m.lines, 'Auto captions'); }
        if (m.type === 'done') { call('setCaptions', $state.snapshot(t), m.lines); this.cap.on = false; this.#for = null; if (!m.lines.length) this.state = 'none'; this.#rest(); }
        if (m.type === 'error') this.#stop(tr('Captions stopped. ') + tr(m.message));
      };
      this.#worker.onerror = (e) => this.#stop(tr('Captions stopped. ') + (tr(e.message) || tr('The caption model could not start')));
      const s = app.settings;
      this.#worker.postMessage({ type: 'run', audio, model: s.captionModel, device: s.captionDevice, language: s.captionLang }, [audio.buffer]);
    } catch (e) { if (this.#for === t.id) this.#stop(tr('Captions stopped. ') + tr(e.message)); }
  }
  #stop(msg) { app.toast(msg); this.#for = null; this.cap.on = false; this.#worker?.terminate(); this.#worker = null; }
  // Frees the model's memory after a minute without work.
  #rest() { clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.#for) { this.#worker?.terminate(); this.#worker = null; } }, 60000); }
  stopCaptions() { if (!this.#for) return; this.#for = null; this.cap.on = false; this.#worker?.postMessage({ type: 'cancel' }); this.#rest(); }
  async redo() { const t = player.track; if (!t) return; await call('setCaptions', $state.snapshot(t), null); this.lines = []; this.state = 'none'; this.caption(t); }
}
export const words = new Words();
