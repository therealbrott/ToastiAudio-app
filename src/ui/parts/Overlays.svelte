<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  let w = $state(0), h = $state(0);
  const place = (el) => { el.querySelector('button')?.focus(); };
  const keys = (e) => { if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); const b = [...e.currentTarget.querySelectorAll('button')]; b[(b.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length].focus(); };
  function submit(e) { e.preventDefault(); const v = app.ask.value.trim(); if (!v) return; const f = app.ask.done; app.ask = null; f(v); }
</script>
<svelte:window onpointerdown={(e) => { if (app.menu && !e.target.closest('.menu')) app.menu = null; }} onblur={() => (app.menu = null)} />
{#if app.menu}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="menu" role="menu" onkeydown={keys} bind:offsetWidth={w} bind:offsetHeight={h} style:left="{Math.min(app.menu.x, innerWidth - w - 8)}px" style:top="{Math.max(8, Math.min(app.menu.y, innerHeight - h - 8))}px" {@attach place}>
    <p dir="auto">{app.menu.title}</p>
    {#each app.menu.items as it, i (i)}{#if it}<button role="menuitem" onclick={() => { app.menu = null; it.run(); }}>{it.label}</button>{:else}<hr />{/if}{/each}
  </div>
{/if}
{#if app.ask}
  <div class="shade" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) app.ask = null; }}>
    <form class="ask" onsubmit={submit} role="dialog" aria-modal="true" aria-label={app.ask.title}>
      <h2>{app.ask.title}</h2>
      {#if app.ask.big}<textarea rows="12" aria-label={app.ask.title} placeholder={app.ask.hint} bind:value={app.ask.value} {@attach (el) => el.focus()}></textarea>{:else}<input type="text" aria-label={tr('Name')} bind:value={app.ask.value} {@attach (el) => { el.focus(); el.select(); }} />{/if}
      <div class="acts"><button class="main">{app.ask.button}</button><button type="button" onclick={() => (app.ask = null)}>{tr('Cancel')}</button></div>
    </form>
  </div>
{/if}
{#if app.settings.barColor === 'bread' && !app.settings.breadAsked && !app.mini && !app.ask}
  <div class="bread" role="dialog" aria-label={tr('Your bars are bread now')}>
    <h2>{tr('Your bars are bread now')}</h2>
    <p>{tr("The progress and volume bars bake like a baguette as they fill. It's optional. If you keep it, you can still turn it off later in Settings, under Theme.")}</p>
    <div class="acts"><button class="main" onclick={() => app.set({ breadAsked: true })}>{tr('Keep the bread')}</button><button onclick={() => app.set({ barColor: 'theme', breadAsked: true })}>{tr('Turn it off')}</button></div>
  </div>
{/if}
{#if app.slice}{#await import('./Bread.svelte') then m}<m.default />{/await}{/if}
<div class="toasts" role="status">{#each app.toasts as t (t.id)}<div class="note"><span>{t.text}</span>{#if t.action}<button onclick={() => { t.action.run(); app.drop(t.id); }}>{t.action.label}</button>{/if}</div>{/each}</div>
<style>
  .menu { position: fixed; z-index: 60; min-width: 210px; max-width: 320px; max-height: 70vh; overflow-y: auto; padding: 6px; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) + 3px); box-shadow: 0 8px 28px #0007; animation: in .13s var(--ease); }
  .menu p { padding: 4px 11px 7px; color: var(--dim-text); font-size: .9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .menu button { display: block; width: 100%; text-align: start; background: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .menu button:is(:hover, :focus) { background: var(--soft); }
  hr { border: 0; border-top: 1px solid var(--line); margin: 5px 0; }
  .shade { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; background: #0009; }
  .ask { width: min(460px, 90vw); display: grid; gap: 14px; padding: 22px; background: var(--panel); border-radius: calc(var(--r) + 5px); animation: in .18s var(--ease); }
  .bread { position: fixed; z-index: 44; left: 50%; bottom: 104px; translate: -50%; width: min(430px, 92vw); display: grid; gap: 12px; padding: 20px 22px; background: var(--panel); border: 1px solid var(--line); border-radius: calc(var(--r) + 5px); box-shadow: 0 8px 28px #0007; animation: up .4s cubic-bezier(.2, 1.4, .4, 1); }
  .toasts { position: fixed; z-index: 45; left: 50%; bottom: 96px; transform: translateX(-50%); display: grid; gap: 8px; justify-items: center; pointer-events: none; }
  .note { display: flex; align-items: center; gap: 12px; max-width: min(560px, 90vw); padding: 10px 16px; background: var(--text); color: var(--bg); border-radius: 14px 14px 5px 5px; pointer-events: auto; animation: up .4s cubic-bezier(.2, 1.4, .4, 1); overflow-wrap: anywhere; }
  .note button { background: color-mix(in srgb, var(--bg) 18%, transparent); min-height: 28px; }
  @keyframes in { from { opacity: 0; transform: scale(.97); } } @keyframes up { from { transform: translateY(70px); } }
  @media (max-height: 200px) { .toasts { bottom: 6px; } }
</style>
