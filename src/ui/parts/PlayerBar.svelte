<script>
  import { tr } from '../lib/i18n.svelte.js';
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
  // The volume slice. It starts as the same slice as in ToastiMedia, its sister app, and burns in its own way.
  const loud = $derived(s.muted ? 0 : s.volume);
  const DONE = [[0, 251, 239, 213], [.3, 239, 203, 142], [.6, 203, 132, 57], [.75, 156, 84, 28], [.9, 84, 42, 17], [1, 28, 20, 17]];
  const mix = (a, b, f) => a.map((c, i) => c + (b[i] - c) * f), css = (c) => `rgb(${c.map(Math.round).join(' ')})`;
  const toast = (n) => { n = Math.min(1, Math.max(0, n)); const i = Math.max(1, DONE.findIndex((d) => d[0] >= n)), a = DONE[i - 1], b = DONE[i]; return mix(a.slice(1), b.slice(1), (n - a[0]) / (b[0] - a[0])); };
  const crust = $derived(css(mix(mix(toast(loud + .3), [138, 78, 30], .55), toast(loud).map((c) => c * .62), Math.min(1, Math.max(0, (loud - .6) / .3)))));
  const SLICE = 'M50 8C78 8 94 18 94 34 94 44 88 49 84 52V84Q84 92 76 92H24Q16 92 16 84V52C12 49 6 44 6 34 6 18 22 8 50 8Z';
  const done = $derived(loud >= .98 ? 'burnt' : loud >= .8 ? tr('very dark') : loud >= .55 ? 'toasted' : loud >= .25 ? 'golden' : 'bread');
  let turned = 0;
  function wheel(e) {
    const w = s.mouseWheel, up = e.deltaY < 0; if (w === 'none' || !e.deltaY) return;
    if (w !== 'volume') { if (Date.now() - turned < (w === 'song' ? 400 : 120)) return; turned = Date.now(); }
    player.command({ volume: up ? 'louder' : 'quieter', seek: up ? 'forward' : 'back', song: up ? 'prev' : 'next' }[w]);
  }
</script>
<footer class:own={s.barColor === 'theme'} class:bread={s.barColor === 'bread'} onwheel={wheel} onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }} onauxclick={(e) => { if (e.button === 1 && s.mouseMiddle !== 'none') player.command(s.mouseMiddle); }}>
  <!-- Bread: raw dough ahead, a baguette that grows as the song plays, hot at the front. Heat: dull red to white-hot. Both cool when paused. -->
  <div class="coil" class:hot={player.playing} class:live dir="ltr" style:--p="{pct}%">
    <div class="wire"></div><div class="heat"></div>{#if !live}<div class="tip"></div>{/if}
    {#if hover !== null && !live}<span class="hint" style:left="{hover * 100}%">{clock(hover * player.duration) || '0:00'}</span>{/if}
    <input type="range" min="0" max={player.duration || 1} step="0.1" value={at} disabled={live} aria-label={tr('Position')} aria-valuetext={clock(at) || '0:00'}
      oninput={(e) => (drag = +e.target.value)} onchange={(e) => { player.seek(+e.target.value); drag = null; }} onpointermove={(e) => { const r = e.currentTarget.getBoundingClientRect(); hover = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); }} onpointerleave={() => (hover = null)} />
  </div>
  <div class="bar">
    <div class="song">
      {#if t}<button class="thumb" aria-label={tr('Show lyrics')} onclick={() => app.go('lyrics')}>{#key t.id}<Cover track={t} size={96} />{/key}</button>
        <div class="names"><b dir="auto" title={t.title}>{t.title}</b><small dir="auto">{player.loading ? (player.kind === 'spotify' ? tr('Opening Spotify…') : t.src === 'yt' && !t.ref ? tr('Finding it on YouTube Music…') : tr('Warming up…')) : t.artist || tr(from[t.src]) || tr('Unknown artist')}</small></div>{@const on = app.liked(t)}<button class="icon heart" class:on aria-pressed={on} aria-label={tr('Like this song')} title={on ? tr('Take out of your liked songs (Shift+L)') : tr('Add to your liked songs (Shift+L)')} onclick={() => app.like([t], !on)}><Icon name={on ? 'liked' : 'heart'} size={19} /></button>{:else}<p class="sub">{tr('Pick a song to start.')}</p>{/if}
    </div>
    <div class="keys" dir="ltr">
      <button class="icon opt shuf" aria-pressed={s.shuffle} aria-label={!s.shuffle ? tr('Shuffle is off') : s.smart ? tr('Smart shuffle is on') : tr('Shuffle is on')} title={!s.shuffle ? tr('Shuffle (S)') : s.smart ? tr('Smart shuffle is on. Press to turn it off (S)') : tr('Shuffle is on. Press for smart shuffle (S)')} onclick={() => player.nextShuffle()}><Icon name="shuffle" />{#if s.shuffle && s.smart}<i><Icon name="spark" size={11} /></i>{/if}</button>
      <button class="icon" aria-label={tr('Previous')} title={tr('Previous (Ctrl+Left)')} onclick={() => player.prev()}><Icon name="prev" size={24} /></button>
      <button class="lever" aria-label={player.playing ? tr('Pause') : tr('Play')} title={tr('Play or pause (Space)')} onclick={() => player.toggle()}><Icon name={player.playing ? 'pause' : 'play'} size={26} /></button>
      <button class="icon" aria-label={tr('Next')} title={tr('Next (Ctrl+Right)')} onclick={() => player.next()}><Icon name="next" size={24} /></button>
      <button class="icon opt rep" aria-pressed={s.repeat !== 'off'} aria-label={{ off: tr('Repeat is off'), all: tr('Repeating the queue'), one: tr('Repeating this song') }[s.repeat]} title={tr('Repeat (R)')} onclick={() => player.cycleRepeat()}><Icon name="repeat" />{#if s.repeat === 'one'}<i>1</i>{/if}</button>
    </div>
    <div class="side">
      <span class="time" dir={t?.live ? undefined : 'ltr'}>{t ? (t.live ? tr('Live') : `${clock(at) || '0:00'} / ${clock(player.duration) || '…'}`) : ''}</span>
      <button class="icon" aria-label={s.muted || !s.volume ? tr('Unmute') : tr('Mute')} title={tr('Mute (M)')} onclick={() => player.mute()}><Icon name={s.muted || !s.volume ? 'mute' : 'volume'} /></button>
      <span class="vol" dir="ltr" style:--n={loud}>
        <input class="dial" type="range" min="0" max="1" step="0.01" value={s.muted ? 0 : s.volume} aria-label={tr('Volume')} aria-valuetext="{Math.round(s.volume * 100)}%" title="{Math.round(s.volume * 100)}%{s.barColor === 'bread' ? `, ${tr(done)}` : ''}" style:--v="{(s.muted ? 0 : s.volume) * 100}%" style:--n={s.muted ? 0 : s.volume} oninput={(e) => player.volume(+e.target.value)} onwheel={(e) => { e.stopPropagation(); player.volume(s.volume - Math.sign(e.deltaY) * .05); }} />
        {#if s.barColor === 'bread'}<svg class="slice" class:burnt={done === 'burnt'} viewBox="0 0 100 100" aria-hidden="true">
          <defs><radialGradient id="crumb"><stop stop-color={css(toast(loud - .12))} /><stop offset=".6" stop-color={css(toast(loud))} /><stop offset="1" stop-color={css(toast(loud + .1))} /></radialGradient></defs>
          <path fill={crust} d={SLICE} />
          <path fill="url(#crumb)" d={SLICE} transform="translate(10 10.2) scale(.8)" />
          <g transform="translate(3 7) scale(2.9)"><g fill="#120c0a" opacity={Math.max(0, (loud - .7) / .3) * .75}><ellipse cx="11" cy="9" rx="4" ry="2.300" /><ellipse cx="20.500" cy="15" rx="4.200" ry="3" /><ellipse cx="11.500" cy="21" rx="3.200" ry="2.400" /></g>
          {#if done === 'burnt'}<g class="embers" fill="#ff6a1a"><circle cx="8.500" cy="14" r=".9" /><circle cx="16" cy="10.500" r=".7" /><circle cx="22.500" cy="21.500" r="1" /><circle cx="15" cy="24" r=".7" /></g>
            <g class="smoke"><path d="M9-1c-3-3 3-5 0-9" /><path d="M16-2c3-3-3-5 0-10" /><path d="M23-1c-3-3 3-5 0-9" /></g>{/if}</g>
        </svg>{/if}
      </span>
      {#if !app.mini}<button class="icon wide" aria-pressed={s.showPanel} aria-label={tr('Now playing panel')} title={tr('Now playing panel')} onclick={() => app.set({ showPanel: !s.showPanel })}><Icon name="panel" /></button>
      <button class="icon" aria-label={tr('Mini player')} title={tr('Mini player')} onclick={() => player.command('mini')}><Icon name="mini" /></button>{/if}
    </div>
  </div>
</footer>
<style>
  footer { grid-area: bar; background: var(--panel); position: relative; --cold: color-mix(in srgb, var(--text) 18%, var(--panel)); --h1: #a81c0a; --h2: #ec3f12; --h3: #ff8a1f; --h4: #ffdf94; --halo: #ff5a1a; }
  footer.own { --h1: color-mix(in srgb, var(--accent) 45%, #5a1408); --h2: color-mix(in srgb, var(--accent) 80%, #5a1408); --h3: var(--accent); --h4: color-mix(in srgb, var(--accent) 45%, #fff6d8); --halo: var(--accent); }
  /* Small windows: a slim bar, a card under the cover, or the top of the small app. */
  :global(.app.small) footer { background: none; } :global(.app.small) .bar { gap: 6px 12px; padding: 4px 12px 10px; } :global(.app.small) .coil { margin-top: 0; }
  :global(.app.mini) footer { display: grid; align-content: space-evenly; } :global(.app.mini) .bar { padding: 0 14px 6px; }
  :global(.app.small:not(.mini)) .bar { grid-template-columns: minmax(0, 1fr) auto auto; } :global(.app.small:not(.mini)) .side { display: contents; }
  :global(.app.compact) .bar { grid-template-areas: 'song song time' 'keys mute vol'; } :global(.app.card) .bar { grid-template-areas: 'song song song' 'keys keys keys' 'time mute vol'; }
  :global(.app.small:not(.mini)) .song { grid-area: song; } :global(.app.small:not(.mini)) .keys { grid-area: keys; justify-content: start; } :global(.app.small:not(.mini)) .time { grid-area: time; display: block; margin: 0; } :global(.app.small:not(.mini)) .vol { grid-area: vol; margin: 0; }
  :global(.app.small) .dial { width: 86px; } :global(.app.card) .thumb { display: none; } :global(.app.card) :is(.song, .names) { justify-content: center; text-align: center; } :global(.app.card.small:not(.mini)) .keys { justify-content: center; } :global(.app.compact) .time { justify-self: end; } :global(.app.card) .names { width: 100%; }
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
  .shuf { position: relative; } .shuf i { position: absolute; right: 2px; top: 3px; line-height: 0; }
  .heart { margin-inline-start: -4px; } .heart.on { color: var(--link); }
  .rep { position: relative; } .rep i { position: absolute; right: 3px; top: 3px; font: 700 10px/13px var(--font); width: 13px; border-radius: 50%; background: var(--accent); color: var(--on-accent); }
  .side { display: flex; align-items: center; justify-content: end; gap: 4px; }
  .time { font-size: .92em; color: var(--dim-text); font-variant-numeric: tabular-nums; margin-inline-end: 8px; white-space: nowrap; }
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
  .bread .dial::-webkit-slider-runnable-track { height: 8px; border-radius: 4px; background: linear-gradient(90deg, transparent var(--v), var(--cold) 0), linear-gradient(90deg, #fbefd5, #efcb8e 30%, #cb8439 60%, #9c541c 75%, #542a11 90%, #1c1411); }
  .bread .dial::-webkit-slider-thumb { width: 30px; height: 30px; margin-top: -11px; background: none; border: 0; box-shadow: none; }
  .slice { position: absolute; left: calc(var(--n) * (100% - 30px)); width: 30px; height: 30px; overflow: visible; pointer-events: none; filter: drop-shadow(0 1px 2px #0007); transition: transform .15s; }
  .vol:hover .slice { transform: translateY(-2px) rotate(-4deg); }
  .bread .dial:focus-visible { outline: none; } .dial:focus-visible + .slice { outline: 2px solid var(--text); outline-offset: 2px; border-radius: 6px; }
  .smoke { fill: none; stroke: color-mix(in srgb, var(--text) 55%, transparent); stroke-width: 1.8; stroke-linecap: round; }
  :global([data-motion='full'][data-low='false']) .smoke path { animation: smoke 2.2s ease-out infinite; } .smoke path:nth-child(2) { animation-delay: .7s !important; } .smoke path:nth-child(3) { animation-delay: 1.4s !important; }
  :global([data-motion='full'][data-low='false']) .embers { animation: glow 1.1s ease-in-out infinite alternate; }
  @keyframes smoke { from { opacity: 0; transform: translateY(4px); } 35% { opacity: 1; } to { opacity: 0; transform: translateY(-5px); } }
  @media (max-width: 900px) { .time { display: none; } }
  :global(.app.mini) :is(.opt, .time) { display: none; }
</style>
