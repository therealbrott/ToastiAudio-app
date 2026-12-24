<script>
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  let { place = 'below' } = $props();
  let canvas;
  $effect(() => {
    const { visualizer: kind, vizFps, vizBands: n, accent } = app.settings, color = app.artAccent || accent, on = player.playing; place;
    const c = canvas.getContext('2d'), dpr = Math.min(2, devicePixelRatio), w = (canvas.width = canvas.clientWidth * dpr), h = (canvas.height = canvas.clientHeight * dpr);
    let raf, last = 0, quiet = 0, data, freq;
    const heat = c.createLinearGradient(0, h, 0, 0); heat.addColorStop(0, color); heat.addColorStop(1, '#ffe9b8');
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 1000 / vizFps - 2) return;
      last = now;
      const a = player.kind === 'engine' ? player.engine.analyser : player.engine.loop?.analyser;
      if (!a) return;
      const size = a.frequencyBinCount; if (data?.length !== size) { data = new Uint8Array(size); freq = null; }
      c.clearRect(0, 0, w, h);
      if (kind === 'wave') {
        a.getByteTimeDomainData(data); c.beginPath();
        for (let i = 0; i < size; i += 4) c.lineTo((i / size) * w, (data[i] / 255) * h);
        c.strokeStyle = color; c.lineWidth = 2 * dpr; c.stroke();
      } else {
        a.getByteFrequencyData(data);
        // Bars are spaced by pitch, so bass and treble get equal room.
        if (!freq) { const hz = a.context.sampleRate / 2; freq = Array.from({ length: n + 1 }, (_, i) => Math.max(1, Math.round((35 * (16000 / 35) ** (i / n) / hz) * size))); }
        const v = []; for (let i = 0; i < n; i++) { let m = 0; for (let k = freq[i]; k <= Math.max(freq[i], freq[i + 1] - 1); k++) m = Math.max(m, data[k]); v.push((m / 255) ** 1.6); }
        if (kind === 'bars') { const g = w / n; c.fillStyle = heat; for (let i = 0; i < n; i++) { const y = Math.max(2 * dpr, v[i] * h); c.fillRect(i * g + g * .15, h - y, g * .7, y); } }
        else { const e = v.slice(0, Math.ceil(n / 3)).reduce((x, y) => x + y, 0) / Math.ceil(n / 3); c.beginPath(); c.moveTo(0, h / 2); for (let i = 0; i < n; i++) { const x = ((i + .5) / n) * w; c.lineTo(x, h / 2 + (i % 2 ? 1 : -1) * v[i] * h * .46); } c.lineTo(w, h / 2); c.strokeStyle = color; c.lineWidth = (1.5 + e * 3) * dpr; c.lineJoin = 'round'; if (!app.low) { c.shadowColor = color; c.shadowBlur = e * 22 * dpr; } c.stroke(); c.shadowBlur = 0; }
      }
      if (!on && ++quiet > 40) cancelAnimationFrame(raf);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  });
</script>
<canvas class={place} bind:this={canvas} aria-hidden="true"></canvas>
<style>
  .below { width: calc(100% - 40px); height: 58px; margin: 0 20px 4px; flex: none; }
  .fill, .over { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; pointer-events: none; } .fill { height: 100%; background: var(--panel); } .over { height: 42%; }
</style>
