<script>
  import { app } from './lib/app.svelte.js';
  import { player } from './lib/player.svelte.js';
  import { words } from './lib/words.svelte.js';
  import { accentFrom, art, call, collator, match, many, spell } from './lib/util.js';
  import Sidebar from './parts/Sidebar.svelte';
  import PlayerBar from './parts/PlayerBar.svelte';
  import NowPanel from './parts/NowPanel.svelte';
  import Overlays from './parts/Overlays.svelte';
  import TrackList from './parts/TrackList.svelte';
  import Icon from './parts/Icon.svelte';
  import Cover from './parts/Cover.svelte';
  import Grid from './views/Grid.svelte';
  import Welcome from './views/Welcome.svelte';

  words.watch();
  let dropping = $state(false), search = $state();
  const v = $derived(app.view);
  const byTitle = $derived([...app.tracks].sort((a, b) => collator.compare(a.title, b.title)));
  const base = $derived.by(() => {
    if (v.name === 'songs') return byTitle;
    if (v.name === 'playlist') return app.playlists.find((p) => p.id === v.id)?.tracks || [];
    if (v.name === 'group') return v.tracks;
    if (v.name === 'history') return app.history;
    return [];
  });
  const shown = $derived(app.query.trim() ? base.filter(match(app.query)) : base);
  const title = $derived(v.name === 'songs' ? 'Songs' : v.name === 'history' ? 'History' : v.name === 'playlist' ? app.playlists.find((p) => p.id === v.id)?.name : v.title);
  const total = $derived(shown.reduce((n, t) => n + (t.duration || 0), 0));
  const hero = $derived(v.name === 'group' && v.back === 'albums' ? v.tracks.find((t) => t.hasArt || t.artUrl) || null : null);
  let glow = $state('transparent');
  $effect(() => { const h = hero; glow = 'transparent'; if (h) accentFrom(art(h, 320), app.settings.panel, app.settings.text).then((c) => { if (h === hero) glow = c || 'transparent'; }, () => {}); });
  const editable = $derived(v.name === 'playlist' && !app.query.trim());

  const edit = (f) => app.savePlaylists(app.playlists.map((p) => (p.id === v.id ? { ...p, ...f(p) } : p)));
  const move = (a, b) => edit((p) => { const t = p.tracks.slice(); t.splice(b, 0, ...t.splice(a, 1)); return { tracks: t }; });
  const remove = (idx) => { const s = new Set(idx); edit((p) => ({ tracks: p.tracks.filter((_, i) => !s.has(i)) })); };
  function drop(e) {
    e.preventDefault(); dropping = false;
    const paths = [...e.dataTransfer.files].map(window.toasti.pathOf).filter(Boolean);
    if (paths.length) app.try(async () => {
      const r = await call('expand', paths);
      app.took(r);
      if (v.name === 'playlist' && r.tracks.length) app.addTo(v.id, r.tracks); else if (r.tracks.length) player.play(r.tracks); else if (!r.playlists.length) app.toast('No music in what you dropped');
    });
  }
  function keys(e) {
    if (e.key === 'Escape') { if (app.menu) app.menu = null; else if (app.ask) app.ask = null; else if (app.mini) { app.mini = false; call('mini', false); } return; }
    if (e.ctrlKey && e.key === 'f') { e.preventDefault(); search?.focus(); return; }
    if (e.ctrlKey && e.key === ',') return app.go('settings');
    if (e.key === 'F11') return call('fullscreen');
    if (e.target.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select') || app.ask) return;
    const on = { ' ': () => player.toggle(), m: () => app.set({ muted: !app.settings.muted }), s: () => player.setShuffle(!app.settings.shuffle), r: () => player.cycleRepeat(), l: () => app.go(v.name === 'lyrics' ? 'songs' : 'lyrics') };
    if (e.ctrlKey && { ArrowRight: 1, ArrowLeft: 1, ArrowUp: 1, ArrowDown: 1 }[e.key]) { e.preventDefault(); ({ ArrowRight: () => player.next(), ArrowLeft: () => player.prev(), ArrowUp: () => player.volume(app.settings.volume + .05), ArrowDown: () => player.volume(app.settings.volume - .05) })[e.key](); return; }
    if (e.shiftKey && e.key === 'ArrowRight') return player.skip(1);
    if (e.shiftKey && e.key === 'ArrowLeft') return player.skip(-1);
    if (!e.ctrlKey && !e.altKey && on[e.key] && !(e.key === ' ' && e.target.closest?.('button'))) { e.preventDefault(); on[e.key](); }
  }
</script>
<svelte:window onkeydown={keys} />
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="app" class:panel={app.settings.showPanel} class:mini={app.mini} ondragover={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); dropping = true; } }} ondragleave={(e) => { if (!e.relatedTarget) dropping = false; }} ondrop={(e) => e.dataTransfer.types.includes('Files') && drop(e)}>
  <div class="backdrop"></div>
  <header>
    <span class="brand"><svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><path d="M7 28V15C3 14 2 9 6 6c5-4 15-4 20 0 4 3 3 8-1 9v13z" fill="var(--accent)" /><path d="M11.5 23v-6M16 23V12M20.5 23v-8" stroke="var(--on-accent)" stroke-width="2.6" stroke-linecap="round" /></svg>ToastiAudio</span>
    {#if ['songs', 'history', 'playlist', 'group', 'albums', 'artists'].includes(v.name)}<label class="find"><Icon name="search" size={16} /><input bind:this={search} type="search" placeholder="Search {title || v.name}" aria-label="Search" bind:value={app.query} /></label>{/if}
    {#if app.lookup.of}<span class="scan" role="status">Finding albums and art, {app.lookup.n} of {app.lookup.of}</span>{:else if app.scan.on}<span class="scan" role="status">Checking your music{app.scan.done ? `, ${many(app.scan.done, 'file')}` : ''}</span>{/if}
    {#if app.update.step === 'ready'}<button class="main fresh" title="Restarts ToastiAudio and installs {app.update.version}" onclick={() => call('installUpdate')}>Restart to update</button>{/if}
  </header>
  <Sidebar />
  <main>
    {#if v.name === 'settings'}{#await import('./views/Settings.svelte') then m}<m.default />{/await}
    {:else if v.name === 'stream'}{#await import('./views/Stream.svelte') then m}<m.default />{/await}
    {:else if v.name === 'lyrics'}{#await import('./views/Lyrics.svelte') then m}<m.default />{/await}
    {:else if v.name === 'albums' || v.name === 'artists'}<Grid kind={v.name} />
    {:else if v.name === 'songs' && !app.tracks.length}<Welcome />
    {:else}
      {#snippet header()}
        <div class="pagehead" class:hero={!!hero} style:--glow={glow}>
          {#if hero}<div class="heroart"><Cover track={hero} size={320} /></div>{/if}
          <div class="what">{#if v.back}<button class="icon back" aria-label="Back to {v.back}" onclick={() => app.go(v.back)}><Icon name="back" /></button>{/if}<h1 dir="auto">{title}</h1>{#if v.by}<p class="by" dir="auto">{v.by}</p>{/if}<p class="sub">{v.year ? `${v.year}, ` : ''}{many(shown.length, 'song')}{total ? `, ${spell(total)}` : ''}</p></div>
          <div class="acts">
            <button class="main" disabled={!shown.length} onclick={() => player.play(shown)}>Play</button>
            <button disabled={!shown.length} onclick={() => { app.set({ shuffle: true }); player.play(shown, Math.floor(Math.random() * shown.length)); }}>Shuffle</button>
            {#if v.name === 'playlist'}
              <button onclick={() => app.try(async () => { const r = await call('pickFiles'); if (r) { app.took(r); if (r.tracks.length) app.addTo(v.id, r.tracks); } })}>Add files</button>
              <button onclick={() => (app.ask = { title: 'Rename playlist', value: title, button: 'Rename', done: (name) => edit(() => ({ name })) })}>Rename</button>
              <button onclick={() => app.try(async () => { if (await call('exportPlaylist', title, $state.snapshot(base))) app.toast('Playlist saved'); })}>Save as file</button>
              <button onclick={() => { const old = app.playlists; app.savePlaylists(old.filter((p) => p.id !== v.id)); app.go('songs'); app.toast(`Deleted ${title}`, { label: 'Undo', run: () => app.savePlaylists(old) }); }}>Delete</button>
            {:else if v.name === 'history'}<button disabled={!app.history.length} onclick={() => app.clearHistory()}>Clear history</button>
            {:else if v.name === 'group'}<button onclick={() => app.newPlaylist(title, shown)}>Save as playlist</button>{/if}
          </div>
        </div>
        {#if !shown.length}<p class="none">{app.query ? `Nothing matches "${app.query}".` : v.name === 'playlist' ? 'This playlist is empty. Right-click any song to add it here, or drop files on this window.' : v.name === 'history' ? 'Songs you play will show up here, newest first.' : 'No songs here.'}</p>{/if}
      {/snippet}
      {#key v}<TrackList tracks={shown} sortable={v.name !== 'history'} {header} onmove={editable ? move : null} onremove={editable ? remove : null} />{/key}
    {/if}
  </main>
  <NowPanel />
  <PlayerBar />
  {#if dropping}<div class="drop"><h1>Drop to play</h1></div>{/if}
</div>
<Overlays />
<style>
  .app { height: 100%; display: grid; grid-template: 40px minmax(0, 1fr) auto / 212px minmax(0, 1fr) 0; grid-template-areas: 'head head head' 'side main now' 'bar bar bar'; position: relative; isolation: isolate; }
  .app.panel { grid-template-columns: 212px minmax(0, 1fr) clamp(250px, 25vw, 340px); }
  :global([data-side='right']) .app { grid-template-columns: 0 minmax(0, 1fr) 212px; grid-template-areas: 'head head head' 'now main side' 'bar bar bar'; }
  :global([data-side='right']) .app.panel { grid-template-columns: clamp(250px, 25vw, 340px) minmax(0, 1fr) 212px; }
  .backdrop { position: absolute; inset: 0; z-index: -1; display: none; overflow: hidden; }
  :global([data-image='true']) .backdrop { display: block; }
  .backdrop::before { content: ''; position: absolute; inset: calc(var(--blur) * -2); background: var(--bg-image) center/cover; filter: blur(var(--blur)); }
  .backdrop::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--bg) var(--dim), transparent); }
  header { grid-area: head; display: flex; align-items: center; gap: 16px; padding: 0 150px 0 16px; -webkit-app-region: drag; }
  header > :global(label) { -webkit-app-region: no-drag; }
  .brand { display: flex; align-items: center; gap: 9px; width: 180px; font: 600 1.08em var(--head); white-space: nowrap; }
  .find { display: flex; align-items: center; gap: 8px; flex: 0 1 380px; background: var(--soft); border-radius: var(--r); padding: 0 11px; min-width: 0; }
  .find input { flex: 1; background: none; border: 0; outline: 0; padding: 0; min-height: 30px; }
  .find:focus-within { outline: 2px solid var(--accent); }
  .fresh { -webkit-app-region: no-drag; margin-left: auto; min-height: 28px; white-space: nowrap; }
  .scan { font-size: .9em; color: var(--dim-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  main { grid-area: main; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: color-mix(in srgb, var(--bg) 100%, transparent); }
  :global([data-image='true']) main { background: none; }
  .hero { align-items: end; padding: 26px 22px 20px; margin-bottom: 6px; gap: 14px 24px; background: linear-gradient(color-mix(in srgb, var(--glow) 38%, var(--bg)), var(--bg)); }
  .hero .what h1 { font-size: 2.6em; } .by { font-size: 1.15em; font-weight: 600; margin-top: 4px; }
  .heroart { flex: none; width: clamp(120px, 17vw, 200px); aspect-ratio: 1; border-radius: var(--r); overflow: hidden; box-shadow: 0 10px 30px #0006; animation: rise .55s cubic-bezier(.2, 1.35, .4, 1) both; }
  @keyframes rise { from { opacity: 0; transform: translateY(40px); } }
  .back { margin: 0 0 4px -8px; }
  .none { padding: 8px 20px 24px; color: var(--dim-text); }
  .drop { position: absolute; inset: 10px; z-index: 40; display: grid; place-items: center; border: 3px dashed var(--accent); border-radius: calc(var(--r) + 6px); background: color-mix(in srgb, var(--bg) 88%, transparent); pointer-events: none; }
  .app.mini { grid-template: 0 0 1fr / 1fr; grid-template-areas: '.' 'main' 'bar'; }
  .mini header, .mini main, .mini > :global(nav), .mini > :global(aside) { display: none; }
</style>
