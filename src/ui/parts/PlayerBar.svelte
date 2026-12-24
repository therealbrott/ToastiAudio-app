<script>
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { call, clock } from '../lib/util.js';
  import Cover from './Cover.svelte';
  import Icon from './Icon.svelte';
  let drag = $state(null), hover = $state(null);
  const t = $derived(player.track), s = $derived(app.settings);
  const live = $derived(!!t?.live || !player.duration);
  const at = $derived(drag ?? player.time);
  const pct = $derived(live ? 0 : Math.min(100, (at / player.duration) * 100));
  const from = { yt: 'Playing from YouTube', spotify: 'Playing in Spotify' };
  function mini() { app.mini = !app.mini; call('mini', app.mini); }
</script>
<footer>
  <!-- The coil: glows from ember to white-hot at the playing point. -->
  <div class="coil" class:hot={player.playing} class:live style:--p="{pct}%">
    <div class="wire"></div><div class="heat"></div>{#if !live}<div class="tip"></div>{/if}
    {#if hover !== null && !live}<span class="hint" style:left="{hover * 100}%">{clock(hover * player.duration) || '0:00'}</span>{/if}
    <input type="range" min="0" max={player.duration || 1} step="0.1" value={at} disabled={live} aria-label="Position" aria-valuetext={clock(at) || '0:00'}
      oninput={(e) => (drag = +e.target.value)} onchange={(e) => { player.seek(+e.target.value); drag = null; }} onpointermove={(e) => { const r = e.currentTarget.getBoundingClientRect(); hover = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); }} onpointerleave={() => (hover = null)} />
  </div>
  <div class="bar">
    <div class="song">
      {#if t}<button class="thumb" aria-label="Show lyrics" onclick={() => app.go('lyrics')}>{#key t.id}<Cover track={t} size={96} />{/key}</button>
        <div class="names"><b dir="auto" title={t.title}>{t.title}</b><small dir="auto">{player.loading ? (player.kind === 'spotify' ? 'Opening Spotify…' : t.src === 'yt' && !t.ref ? 'Finding it on YouTube Music…' : 'Warming up…') : t.artist || from[t.src] || 'Unknown artist'}</small></div>{:else}<p class="sub">Pick a song to start.</p>{/if}
    </div>
    <div class="keys">
      <button class="icon opt" aria-pressed={s.shuffle} aria-label="Shuffle" title="Shuffle (S)" onclick={() => player.setShuffle(!s.shuffle)}><Icon name="shuffle" /></button>
      <button class="icon" aria-label="Previous" title="Previous (Ctrl+Left)" onclick={() => player.prev()}><Icon name="prev" size={24} /></button>
      <button class="lever" aria-label={player.playing ? 'Pause' : 'Play'} title="Play or pause (Space)" onclick={() => player.toggle()}><Icon name={player.playing ? 'pause' : 'play'} size={26} /></button>
      <button class="icon" aria-label="Next" title="Next (Ctrl+Right)" onclick={() => player.next()}><Icon name="next" size={24} /></button>
      <button class="icon opt rep" aria-pressed={s.repeat !== 'off'} aria-label={{ off: 'Repeat is off', all: 'Repeating the queue', one: 'Repeating this song' }[s.repeat]} title="Repeat (R)" onclick={() => player.cycleRepeat()}><Icon name="repeat" />{#if s.repeat === 'one'}<i>1</i>{/if}</button>
    </div>
    <div class="side">
      <span class="time">{t ? (t.live ? 'Live' : `${clock(at) || '0:00'} / ${clock(player.duration) || '…'}`) : ''}</span>
      <button class="icon" aria-label={s.muted ? 'Unmute' : 'Mute'} title="Mute (M)" onclick={() => app.set({ muted: !s.muted })}><Icon name={s.muted || !s.volume ? 'mute' : 'volume'} /></button>
      <input class="brown" type="range" min="0" max="1" step="0.01" value={s.muted ? 0 : s.volume} aria-label="Volume" aria-valuetext="{Math.round(s.volume * 100)}%" title="{Math.round(s.volume * 100)}%" style:--v="{(s.muted ? 0 : s.volume) * 100}%" oninput={(e) => player.volume(+e.target.value)} onwheel={(e) => player.volume(s.volume - Math.sign(e.deltaY) * .05)} />
      <button class="icon wide" aria-pressed={s.showPanel} aria-label="Now playing panel" title="Now playing panel" onclick={() => app.set({ showPanel: !s.showPanel })}><Icon name="panel" /></button>
      <button class="icon" aria-pressed={app.mini} aria-label="Mini player" title="Mini player" onclick={mini}><Icon name="mini" /></button>
    </div>
  </div>
</footer>
<style>
  footer { grid-area: bar; background: var(--panel); position: relative; }
  :global(.app.mini) footer { -webkit-app-region: drag; display: grid; align-content: space-evenly; } :global(.app.mini) footer :is(button, input, .coil) { -webkit-app-region: no-drag; }
  .coil { position: relative; height: 14px; margin-top: -5px; }
  .wire, .heat { position: absolute; left: 0; top: 5px; height: 4px; transition: height .15s, top .15s; }
  .wire { right: 0; background: color-mix(in srgb, var(--text) 18%, var(--panel)); }
  .heat { width: var(--p); background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 45%, #5a1408), var(--accent) 75%, color-mix(in srgb, var(--accent) 55%, #fff6d8)); }
  .tip { position: absolute; left: var(--p); top: 2px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; background: color-mix(in srgb, var(--accent) 40%, #fff6d8); transition: transform .15s; }
  .hot .tip { box-shadow: 0 0 10px 2px var(--accent); }
  :global([data-low='true']) .tip { box-shadow: none !important; }
  .coil:hover:not(.live) :is(.wire, .heat) { height: 8px; top: 3px; } .coil:hover .tip { transform: scale(1.5); }
  .live.hot .heat { width: 100%; opacity: .8; }
  :global([data-motion='full']) .hot .tip { animation: glow 2.4s ease-in-out infinite alternate; }
  @keyframes glow { to { opacity: .72; } }
  .coil input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .coil:focus-within .tip { outline: 2px solid var(--text); outline-offset: 2px; }
  .hint { position: absolute; bottom: 16px; transform: translateX(-50%); background: var(--text); color: var(--bg); padding: 1px 7px; border-radius: 5px; font-size: .86em; font-variant-numeric: tabular-nums; pointer-events: none; z-index: 5; }
  .bar { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px; padding: 3px 16px 11px; }
  .song { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .thumb { width: 50px; height: 50px; padding: 0; flex: none; border-radius: min(var(--r), 8px); overflow: hidden; }
  .names { min-width: 0; line-height: 1.35; }
  b, small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } b { font-weight: 600; } small { color: var(--dim-text); font-size: .92em; }
  .keys { display: flex; align-items: center; gap: 6px; }
  .lever { width: 52px; height: 44px; padding: 0; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); transition: transform .12s var(--ease); }
  .lever:hover { background: color-mix(in srgb, var(--accent) 88%, var(--text)); } .lever:active { transform: translateY(3px); }
  .rep { position: relative; } .rep i { position: absolute; right: 3px; top: 3px; font: 700 10px/13px var(--font); width: 13px; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  .side { display: flex; align-items: center; justify-content: end; gap: 4px; }
  .time { font-size: .92em; color: var(--dim-text); font-variant-numeric: tabular-nums; margin-right: 8px; white-space: nowrap; }
  /* Browning dial: bread to burnt. */
  .brown { appearance: none; width: clamp(60px, 9vw, 120px); height: 24px; background: none; cursor: pointer; }
  .brown::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(90deg, #f3d9a4, #d9923f 55%, #7a3d14) 0 / 100% no-repeat; }
  .brown::-webkit-slider-thumb { appearance: none; width: 14px; height: 18px; margin-top: -6px; border-radius: 4px; background: var(--text); }
  @media (max-width: 900px) { .time { display: none; } }
  :global(.app.mini) .wide, :global(.app.mini) .opt, :global(.app.mini) .brown, :global(.app.mini) .time { display: none; }
</style>
