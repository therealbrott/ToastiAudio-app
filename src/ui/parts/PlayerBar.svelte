<script>
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { clock } from '../lib/util.js';
  import Cover from './Cover.svelte';
  import Icon from './Icon.svelte';
  let drag = $state(null), hover = $state(null);
  const t = $derived(player.track), s = $derived(app.settings);
  const live = $derived(!!t?.live || !player.duration);
  const at = $derived(drag ?? player.time);
  const pct = $derived(live ? 0 : Math.min(100, (at / player.duration) * 100));
  const from = { yt: 'Playing from YouTube', spotify: 'Playing in Spotify' };
  // The volume slice: soft white bread when quiet, golden, brown, then burnt at full volume.
  const loud = $derived(s.muted ? 0 : s.volume);
  const DONE = [[0, 255, 241, 210], [.3, 248, 217, 154], [.55, 218, 148, 66], [.75, 156, 84, 28], [.9, 84, 42, 17], [1, 28, 20, 17]];
  const shade = (n, k = 1) => { const i = Math.max(1, DONE.findIndex((d) => d[0] >= n)), a = DONE[i - 1], b = DONE[i], f = (n - a[0]) / (b[0] - a[0]); return `rgb(${[1, 2, 3].map((c) => Math.round((a[c] + (b[c] - a[c]) * f) * k)).join(' ')})`; };
  const done = $derived(loud >= .98 ? 'burnt' : loud >= .8 ? 'very dark' : loud >= .55 ? 'toasted' : loud >= .25 ? 'golden' : 'bread');
  let turned = 0;
  function wheel(e) {
    const w = s.mouseWheel, up = e.deltaY < 0; if (w === 'none' || !e.deltaY) return;
    if (w !== 'volume') { if (Date.now() - turned < (w === 'song' ? 400 : 120)) return; turned = Date.now(); }
    player.command({ volume: up ? 'louder' : 'quieter', seek: up ? 'forward' : 'back', song: up ? 'prev' : 'next' }[w]);
  }
</script>
<footer class:own={s.barColor === 'theme'} class:bread={s.barColor === 'bread'} onwheel={wheel} onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }} onauxclick={(e) => { if (e.button === 1 && s.mouseMiddle !== 'none') player.command(s.mouseMiddle); }}>
  <!-- Bread: raw dough ahead, a baguette that grows as the song plays, hot at the front. Heat: dull red to white-hot. Both cool when paused. -->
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
      <span class="vol" style:--n={loud}>
        <input class="dial" type="range" min="0" max="1" step="0.01" value={s.muted ? 0 : s.volume} aria-label="Volume" aria-valuetext="{Math.round(s.volume * 100)}%" title="{Math.round(s.volume * 100)}%{s.barColor === 'bread' ? `, ${done}` : ''}" style:--v="{(s.muted ? 0 : s.volume) * 100}%" style:--n={s.muted ? 0 : s.volume} oninput={(e) => player.volume(+e.target.value)} onwheel={(e) => { e.stopPropagation(); player.volume(s.volume - Math.sign(e.deltaY) * .05); }} />
        {#if s.barColor === 'bread'}<svg class="slice" class:burnt={done === 'burnt'} viewBox="0 0 32 30" aria-hidden="true">
          <path fill={shade(loud, .62)} d="M7 1.5h18c4 0 6.5 2.4 6.5 5.6 0 2.3-1.2 3.9-3 4.8v13.6c0 2-1.300 3-3 3h-19c-1.700 0-3-1-3-3V11.900c-1.800-.900-3-2.500-3-4.800C.500 3.900 3 1.500 7 1.500Z" />
          <path fill={shade(loud)} d="M7.500 4h17c2.700 0 4.300 1.300 4.300 3.200 0 1.700-1.100 2.700-2.800 3.200v14.400c0 .900-.500 1.300-1.300 1.300H7.300c-.800 0-1.300-.400-1.300-1.300V10.400C4.300 9.900 3.200 8.900 3.200 7.200 3.200 5.300 4.800 4 7.500 4Z" />
          <g fill="#120c0a" opacity={Math.max(0, (loud - .7) / .3) * .75}><ellipse cx="11" cy="9" rx="4" ry="2.300" /><ellipse cx="20.500" cy="15" rx="4.200" ry="3" /><ellipse cx="11.500" cy="21" rx="3.200" ry="2.400" /></g>
          {#if done === 'burnt'}<g class="embers" fill="#ff6a1a"><circle cx="8.500" cy="14" r=".9" /><circle cx="16" cy="10.500" r=".7" /><circle cx="22.500" cy="21.500" r="1" /><circle cx="15" cy="24" r=".7" /></g>
            <g class="smoke"><path d="M9-1c-3-3 3-5 0-9" /><path d="M16-2c3-3-3-5 0-10" /><path d="M23-1c-3-3 3-5 0-9" /></g>{/if}
        </svg>{/if}
      </span>
      <button class="icon wide" aria-pressed={s.showPanel} aria-label="Now playing panel" title="Now playing panel" onclick={() => app.set({ showPanel: !s.showPanel })}><Icon name="panel" /></button>
      <button class="icon" aria-pressed={app.mini} aria-label="Mini player" title="Mini player" onclick={() => player.command('mini')}><Icon name="mini" /></button>
    </div>
  </div>
</footer>
<style>
  footer { grid-area: bar; background: var(--panel); position: relative; --cold: color-mix(in srgb, var(--text) 18%, var(--panel)); --h1: #a81c0a; --h2: #ec3f12; --h3: #ff8a1f; --h4: #ffdf94; --halo: #ff5a1a; }
  footer.own { --h1: color-mix(in srgb, var(--accent) 45%, #5a1408); --h2: color-mix(in srgb, var(--accent) 80%, #5a1408); --h3: var(--accent); --h4: color-mix(in srgb, var(--accent) 45%, #fff6d8); --halo: var(--accent); }
  :global(.app.mini) footer { -webkit-app-region: drag; display: grid; align-content: space-evenly; } :global(.app.mini) footer :is(button, input, .coil) { -webkit-app-region: no-drag; }
  .coil { position: relative; height: 16px; margin-top: -6px; container-type: inline-size; }
  .wire, .heat { position: absolute; left: 0; top: 5px; height: 6px; transition: height .15s, top .15s, filter .9s, box-shadow .9s; }
  .wire { right: 0; background: var(--cold); }
  .heat { width: var(--p); background: linear-gradient(90deg, var(--h1), var(--h2) 30%, var(--h3) 68%, var(--h4)) 0 / 100cqw 100% no-repeat; filter: brightness(.72) saturate(.85); }
  .hot .heat { filter: none; box-shadow: 0 0 9px color-mix(in srgb, var(--halo) 70%, transparent); }
  .tip { position: absolute; left: var(--p); top: 2px; width: 12px; height: 12px; margin-left: -6px; border-radius: 50%; background: color-mix(in srgb, var(--h4) calc(35% + var(--p) * .65), var(--h3)); transition: transform .15s, box-shadow .9s; }
  .hot .tip { box-shadow: 0 0 12px 3px var(--halo); }
  :global([data-low='true']) footer :is(.tip, .heat, .dial::-webkit-slider-thumb) { box-shadow: none !important; }
  .coil:hover:not(.live) :is(.wire, .heat) { height: 10px; top: 3px; } .coil:hover .tip { transform: scale(1.5); }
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
  /* Heat dial: the louder, the hotter. */
  .dial { appearance: none; width: clamp(60px, 9vw, 120px); height: 24px; background: none; cursor: pointer; }
  .dial::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(90deg, transparent var(--v), var(--cold) 0), linear-gradient(90deg, var(--h1), var(--h2) 30%, var(--h3) 68%, var(--h4)); }
  .dial::-webkit-slider-thumb { appearance: none; width: 14px; height: 18px; margin-top: -6px; border-radius: 4px; background: var(--text); box-shadow: 0 0 calc(var(--n) * 14px) calc(var(--n) * 3px) var(--halo); }
  .bread { --cold: color-mix(in srgb, #c9a366 42%, var(--panel)); --cuts: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 14' preserveAspectRatio='none'%3E%3Cg transform='rotate(-24 18 7)'%3E%3Cpath d='M6 7.9Q18 3 30 7.9Q18 12.6 6 7.9' fill='%237a3a10'/%3E%3Cpath d='M6 7Q18 2.6 30 7Q18 10.6 6 7' fill='%23fbdf9f'/%3E%3C/g%3E%3C/svg%3E") 0 0 / 36px 100%; --crust: linear-gradient(#e9ab55, #cf8234 45%, #8f4a17); }
  .bread .coil { height: 20px; margin-top: -8px; }
  .bread .wire { top: 7px; height: 6px; border-radius: 3px; }
  .bread .heat { top: 3px; height: 14px; min-width: 14px; border-radius: 7px; background: var(--cuts), var(--crust); filter: none; box-shadow: none; overflow: hidden; }
  .bread .heat::after { content: ''; position: absolute; inset: 0 0 0 auto; width: min(100%, 90px); background: linear-gradient(90deg, transparent, #ff6a1aa0 60%, #ffc766); opacity: .25; transition: opacity .9s; }
  .bread .hot .heat::after { opacity: 1; }
  .bread .tip { top: 4px; margin-left: -9px; background: #ffe9ad; }
  .bread .live .heat { width: 100%; opacity: .55; } .bread .live.hot .heat { opacity: 1; }
  .bread .coil:hover:not(.live) .wire { top: 6px; height: 8px; } .bread .coil:hover:not(.live) .heat { top: 1px; height: 18px; border-radius: 9px; }
  .vol { position: relative; display: grid; align-items: center; }
  .bread .vol { margin: 0 8px 0 2px; }
  .bread .dial { height: 32px; }
  .bread .dial::-webkit-slider-runnable-track { height: 8px; border-radius: 4px; background: linear-gradient(90deg, transparent var(--v), var(--cold) 0), linear-gradient(90deg, #fff1d2, #f8d99a 30%, #da9442 55%, #9c541c 75%, #542a11 90%, #1c1411); }
  .bread .dial::-webkit-slider-thumb { width: 30px; height: 28px; margin-top: -10px; background: none; border: 0; box-shadow: none; }
  .slice { position: absolute; left: calc(var(--n) * (100% - 30px)); width: 30px; height: 28px; overflow: visible; pointer-events: none; filter: drop-shadow(0 1px 2px #0007); transition: transform .15s; } .slice path { transition: fill .15s; }
  .vol:hover .slice { transform: translateY(-2px) rotate(-4deg); }
  .bread .dial:focus-visible { outline: none; } .dial:focus-visible + .slice { outline: 2px solid var(--text); outline-offset: 2px; border-radius: 6px; }
  .smoke { fill: none; stroke: color-mix(in srgb, var(--text) 55%, transparent); stroke-width: 1.8; stroke-linecap: round; }
  :global([data-motion='full'][data-low='false']) .smoke path { animation: smoke 2.2s ease-out infinite; } .smoke path:nth-child(2) { animation-delay: .7s !important; } .smoke path:nth-child(3) { animation-delay: 1.4s !important; }
  :global([data-motion='full'][data-low='false']) .embers { animation: glow 1.1s ease-in-out infinite alternate; }
  @keyframes smoke { from { opacity: 0; transform: translateY(4px); } 35% { opacity: 1; } to { opacity: 0; transform: translateY(-5px); } }
  @media (max-width: 900px) { .time { display: none; } }
  :global(.app.mini) .wide, :global(.app.mini) .opt, :global(.app.mini) .vol, :global(.app.mini) .time { display: none; }
</style>
