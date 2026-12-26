<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { art, fits, many } from '../lib/util.js';
  import Cover from './Cover.svelte';
  import TrackList from './TrackList.svelte';
  import Visualizer from './Visualizer.svelte';
  const t = $derived(player.track), s = $derived(app.settings);
  const video = $derived(t?.src === 'yt' && s.ytView === 'video');
  const viz = $derived((app.mini === 'app' ? app.peek : s.showPanel) && s.visualizer !== 'off' && fits(s.vizFor, t) && !app.low && (player.kind === 'engine' || (player.kind && s.loopback)));
  const place = $derived(!viz || (!art(t) && !player.playing) ? null : video || s.vizPlace === 'below' ? 'below' : !art(t) ? 'fill' : s.vizPlace === 'over' ? 'over' : 'below');
  const left = $derived(player.queue.slice(player.index + 1));
</script>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><clipPath id="slice" clipPathUnits="objectBoundingBox"><path d="M.13 1C.09 1 .08.98.08.95V.45C-.04.38-.02.19.12.1.32-.03.68-.03.88.1c.14.09.16.28.04.35V.95C.92.98.91 1 .87 1z" /></clipPath></svg>
<aside aria-label={tr('Now playing')} class:shut={!s.showPanel}>
  {#if t?.src === 'yt'}<div class="view" role="group" aria-label={tr('Show this song as')}>{#each [['music', tr('Music')], ['video', tr('Video')]] as [k, l] (k)}<button aria-pressed={s.ytView === k} onclick={() => app.set({ ytView: k })}>{l}</button>{/each}</div>{/if}
  <div class="slot" class:video class:pop={s.popArt && s.motion !== 'off'}>
    {#if player.ytUsed}<iframe class:hide={!video} title={tr('YouTube player')} src="http://127.0.0.1:{app.info.ytPort}/yt" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" {@attach (el) => player.attach(el)}></iframe>{/if}
    {#if !video && t}{#key t.id}<div class="toast {s.coverShape}" class:spin={player.playing}><Cover track={t} size={640} /></div>{/key}{#if place === 'fill' || place === 'over'}<Visualizer {place} />{/if}{:else if !t}<div class="empty"><svg viewBox="0 0 100 100" width="55%"><path d="M22 90V46C8 42 5 24 18 15c17-11 47-11 64 0 13 9 10 27-4 31v44z" fill="none" stroke="var(--line)" stroke-width="4" /></svg></div>{/if}
  </div>
  <div class="mouth"></div>
  {#if t}
    <div class="names"><h2 dir="auto">{t.title}</h2><p class="sub" dir="auto">{[t.artist, t.album].filter(Boolean).join(', ')}</p></div>
    {#if place === 'below'}<Visualizer {place} />{/if}
  {/if}
  <div class="next"><h3>{tr('Up next')}</h3><span class="sub">{left.length ? many(left.length, 'song') : ''}</span>{#if player.queue.length}<button onclick={() => player.clear()}>{tr('Clear')}</button>{/if}</div>
  {#if s.showPanel || app.mini === 'app'}<TrackList tracks={left} columns={false} onmove={(a, b) => player.move(a + player.index + 1, b + player.index + 1)} onremove={(idx) => { for (const i of [...idx].reverse()) player.remove(i + player.index + 1); }} jump={(i) => player.jump(i + player.index + 1)} />{/if}
</aside>
<style>
  aside { grid-area: now; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; background: var(--panel); }
  aside.shut { visibility: hidden; }
  .view { display: flex; align-self: center; margin: 10px 0 2px; padding: 3px; gap: 2px; background: var(--soft); border-radius: 99px; flex: none; } .view button { background: none; border-radius: 99px; min-height: 26px; padding: 1px 16px; font-size: .92em; color: var(--dim-text); } .view button[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .slot { position: relative; width: calc(100% - 40px); max-width: 38vh; aspect-ratio: 1; margin: 14px auto 0; flex: none; overflow: hidden; display: grid; place-items: center; }
  .slot.video { width: 100%; max-width: none; aspect-ratio: auto; height: 210px; margin-top: 8px; }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; } iframe.hide { visibility: hidden; }
  .toast { width: 100%; height: 100%; border-radius: calc(var(--r) + 2px) calc(var(--r) + 2px) 0 0; overflow: hidden; }
  .pop .toast { animation: pop .62s cubic-bezier(.2, 1.35, .4, 1) both; }
  :global([data-motion='subtle']) .pop .toast { animation: fade .25s both; }
  @keyframes pop { from { transform: translateY(102%); } 60% { transform: translateY(-1.5%); } }
  @keyframes fade { from { opacity: 0; } }
  .slice { clip-path: url(#slice); }
  .round, .vinyl { border-radius: 50%; }
  .vinyl { width: 94%; height: 94%; padding: 19%; background: radial-gradient(circle, transparent 0 4%, #0000 5%), repeating-radial-gradient(circle, #161616 0 2px, #242424 3px 4px); }
  .vinyl > :global(*) { border-radius: 50%; }
  :global([data-motion='full']) .vinyl { animation: pop .62s cubic-bezier(.2, 1.35, .4, 1) both, spin 5s linear infinite .62s !important; animation-play-state: running, paused !important; }
  :global([data-motion='full']) .vinyl.spin { animation-play-state: running, running !important; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .empty { width: 100%; display: grid; place-items: center; }
  .mouth { height: 5px; margin: 0 12px; border-radius: 3px; background: color-mix(in srgb, var(--text) 22%, var(--panel)); flex: none; }
  .names { padding: 13px 20px 8px; flex: none; }
  .names h2, .names p { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .next { display: flex; align-items: center; gap: 10px; padding: 8px 20px 6px; flex: none; } .next span { flex: 1; font-size: .92em; } .next button { min-height: 28px; padding: 2px 10px; }
</style>
