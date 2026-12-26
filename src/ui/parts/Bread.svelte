<script>
  import { tr } from '../lib/i18n.svelte.js';
  // The update notice, shaped like a slice of toast. It is only loaded when there is something to say.
  import { app } from '../lib/app.svelte.js';
  import { call, many } from '../lib/util.js';
  const u = app.slice, auto = u.step === 'ready';
  let left = $state(5), held = $state(false);
  const close = () => { app.slice = null; };
  function yes() { close(); auto ? app.installNow() : call('getUpdate'); }
  $effect(() => { if (!auto) return; const i = setInterval(() => { if (held || document.hidden) return; if (--left <= 0) { clearInterval(i); yes(); } }, 1000); return () => clearInterval(i); });
</script>
<svelte:window onkeydown={(e) => { if (e.key === 'Escape') close(); }} />
<div class="slice" class:still={app.low} role="alertdialog" tabindex="-1" aria-labelledby="up-t" aria-describedby="up-d" onpointerenter={() => (held = true)} onpointerleave={() => (held = false)} onfocusin={() => (held = true)} onfocusout={() => (held = false)}>
  <svg viewBox="0 0 330 340" aria-hidden="true"><defs><radialGradient id="up-g" cy=".48"><stop stop-color="#fbeacb" /><stop offset=".62" stop-color="#f3cf93" /><stop offset="1" stop-color="#d9923f" /></radialGradient></defs>
    <path fill="#8a4e1e" d="M165 12C255 12 318 42 318 92 318 122 304 138 290 148V304Q290 328 266 328H64Q40 328 40 304V148C26 138 12 122 12 92 12 42 75 12 165 12Z" />
    <path fill="url(#up-g)" d="M165 23C246 23 306 50 306 92 306 116 293 130 278 141V302Q278 316 264 316H66Q52 316 52 302V141C37 130 24 116 24 92 24 50 84 23 165 23Z" />
    <g fill="#c9853a" opacity=".5"><ellipse cx="72" cy="70" rx="7" ry="4" /><ellipse cx="262" cy="84" rx="6" ry="4" /><ellipse cx="64" cy="250" rx="4" ry="6" /><ellipse cx="267" cy="226" rx="4" ry="7" /><ellipse cx="206" cy="42" rx="6" ry="3" /></g></svg>
  <div class="words">
    <h2 id="up-t">{auto ? tr('Fresh update!') : tr('Fresh out of the toaster')}</h2>
    <p id="up-d">{auto ? tr('Version {0} is baked. ToastiAudio restarts in {1} and picks up where you were.', u.version, many(left, 'second')) : tr('ToastiAudio {0} is out.', u.version)}</p>
    {#if auto}<div class="bar"><div style:transform="scaleX({left / 5})"></div></div>{/if}
    <div class="acts"><button class="yes" onclick={yes}>{auto ? tr('Update now') : tr('Update')}</button><button onclick={close}>{auto ? tr('Cancel') : tr('Not now')}</button></div>
    <button class="more" onclick={() => { close(); app.go('settings', { section: 'updates' }); if (app.mini && app.mini !== 'app') app.setMini(''); }}>{tr('Turn this off in Settings')}</button>
  </div>
</div>
<style>
  .slice { position: fixed; inset-inline-end: 14px; bottom: 92px; z-index: 48; width: min(330px, calc(100vw - 12px)); aspect-ratio: 33 / 34; color: #3a210c; outline: 0; animation: up .7s cubic-bezier(.2, 1.35, .4, 1) both; }
  .still { animation: none; } @keyframes up { from { transform: translateY(130%) rotate(-5deg); } }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .words { position: absolute; inset: 17% 17% 8%; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 7px; font-size: 14px; } p { text-wrap: balance; }
  h2 { font-size: 20px; } .bar { width: 100%; height: 8px; flex: none; border-radius: 8px; background: #3a210c26; overflow: hidden; } .bar div { height: 100%; background: #a3490a; transform-origin: 0 50%; }
  .acts { margin-top: auto; flex-wrap: nowrap; } .acts button { background: #3a210c1f; font-weight: 600; white-space: nowrap; } .acts button:hover { background: #3a210c33; } .acts .yes { background: #4a2509; color: #fff3dc; } .acts .yes:hover { background: #2f1604; }
  .more { background: none; min-height: 24px; padding: 0 6px; font-size: 12.5px; text-decoration: underline; text-underline-offset: 2px; }
  :focus-visible { outline-color: #1d4ed8; }
  /* The slim bar has no room for a whole slice, so it gets the crumbs. */
  @media (max-height: 260px) { .slice { inset: 0; width: auto; aspect-ratio: auto; background: #f3cf93; animation: none; } svg, .bar { display: none; } .words { inset: 34px 12px 6px; flex-flow: row wrap; justify-content: center; gap: 4px 10px; font-size: 12.5px; } h2 { display: none; } p { flex: 1 0 100%; } .acts { margin: 0; } .acts button { min-height: 28px; } }
</style>
