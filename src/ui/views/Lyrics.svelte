<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { words } from '../lib/words.svelte.js';
  import { lineAt } from '../lib/lrc.js';
  import { call } from '../lib/util.js';
  import Icon from '../parts/Icon.svelte';
  let box = $state(), at = $state(-1), held = 0;
  const t = $derived(player.track), s = $derived(app.settings);
  $effect(() => {
    if (!words.synced) { at = -1; return; }
    const { lines } = words, off = s.lyricsOffset;
    const step = () => { const i = lineAt(lines, player.now() + off + 0.12); if (i !== at) at = i; };
    step(); const id = setInterval(step, 120); return () => clearInterval(id);
  });
  $effect(() => {
    const el = box?.querySelector(`[data-l="${at}"]`);
    if (!el || Date.now() - held < 3500) return;
    box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.38 + el.offsetHeight / 2, behavior: s.motion === 'off' ? 'auto' : 'smooth' });
  });
  $effect(() => { t; if (box) box.scrollTop = 0; });
  const add = () => app.try(async () => { if (await call('pickLyrics', $state.snapshot(t))) words.load(); }, tr('Could not read that file'));
  const type = () => { app.ask = { title: tr('Paste lyrics'), big: true, hint: tr('Plain words, or LRC lines such as [00:12.50] with the time first'), value: '', button: tr('Save lyrics'), done: (v) => app.try(async () => { await call('setLyrics', $state.snapshot(t), v); words.load(); }) }; };
</script>
<div class="tools">
  <span class="sub">{words.source ? tr('Source: {0}', tr(words.source)) : ''}</span>
  {#if t && !t.live}
    {#if words.source === 'Added by you'}<button onclick={() => app.try(async () => { await call('setLyrics', $state.snapshot(t), ''); words.load(); })}>{tr('Remove mine')}</button>{/if}
    {#if words.source === 'Auto captions' && !words.cap.on}<button onclick={() => words.redo()}>{tr('Listen again')}</button>{/if}
    <button onclick={add}>{tr('Add a file')}</button><button onclick={type}>{tr('Paste')}</button>
  {/if}
  <button class="icon" aria-label={tr('Lyrics settings')} title={tr('Lyrics settings')} onclick={() => app.go('settings', { section: 'lyrics' })}><Icon name="settings" /></button>
</div>
{#if words.cap.on}<div class="cap" role="status"><span>{words.cap.step}{words.cap.device ? ' ' + (words.cap.device === 'webgpu' ? tr('on your graphics card') : tr('on your processor')) : ''}{words.cap.lang ? ' ' + tr('in {0}', words.cap.lang) : ''}, {Math.round(words.cap.done * 100)}%</span><progress value={words.cap.done}></progress><button onclick={() => words.stopCaptions()}>{tr('Stop')}</button></div>{/if}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="page lyr" class:synced={words.synced} bind:this={box} onwheel={() => (held = Date.now())} style:font-size="{s.lyricsSize}px" style:text-align={s.lyricsAlign}>
  {#if words.lines.length}
    {#each words.lines as l, i (i)}
      {#if l.t === null}<p dir="auto">{l.text || '\u00a0'}</p>
      {:else}<button dir="auto" data-l={i} class:now={i === at} class:past={i < at} onclick={() => { held = 0; player.seek(l.t); }}>{l.text || '♪'}</button>{/if}
    {/each}
  {:else}
    <div class="empty">
      {#if !t}<h2>{tr('Play a song to see its lyrics')}</h2>
      {:else if words.state === 'loading'}<h2>{tr('Finding lyrics…')}</h2>
      {:else if words.error}<h2>{tr('Could not reach the lyrics service')}</h2><p class="sub">{tr(words.error)}</p><button class="main" onclick={() => words.load()}>{tr('Try again')}</button>
      {:else if s.lyrics === 'off'}<h2>{tr('Lyrics are off')}</h2><button class="main" onclick={() => app.set({ lyrics: 'auto' }, true)}>{tr('Turn on lyrics')}</button>
      {:else if !words.cap.on}<h2>{tr('No lyrics for this one')}</h2><p class="sub">{t.src === 'local' ? tr('Add a file, paste them in, or let this PC listen and write captions.') : tr('Add a file or paste them in.')}</p>{#if t.src === 'local'}<button class="main" onclick={() => (s.captions ? words.caption() : app.go('settings', { section: 'lab' }))}>{s.captions ? tr('Make captions') : tr('Set up auto captions')}</button>{/if}{/if}
    </div>
  {/if}
</div>
<style>
  .tools, .cap { display: flex; align-items: center; gap: 8px; padding: 10px 20px; flex: none; } .tools span { flex: 1; }
  .cap { background: var(--panel); } progress { flex: 1; height: 6px; accent-color: var(--accent); }
  .lyr { position: relative; font-family: var(--head); line-height: 1.32; padding: 6vh 7% 45vh; }
  .lyr p { margin: .22em 0; } .lyr > button { display: block; width: 100%; padding: .24em .3em; min-height: 0; text-align: inherit; background: none; font: inherit; color: var(--dim-text); opacity: .62; transition: color .25s, opacity .25s, transform .35s var(--ease); transform-origin: 0 50%; overflow-wrap: anywhere; }
  .lyr > button:hover { opacity: 1; } .lyr > button.now { color: var(--link); opacity: 1; } .lyr > button.past { opacity: .5; }
  :global([data-motion='full']) .lyr > button.now { transform: scale(1.04); }
  .empty { font-family: var(--font); font-size: var(--size); text-align: center; display: grid; gap: 12px; justify-items: center; padding-top: 12vh; }
</style>
