<script>
  import { tr } from './lib/i18n.svelte.js';
  import { app } from './lib/app.svelte.js';
  import { player } from './lib/player.svelte.js';
  import { words } from './lib/words.svelte.js';
  import { accentFrom, art, call, collator, comboOf, many, search as seek, spell } from './lib/util.js';
  import { APP_KEYS } from '../shared/settings.js';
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
    if (v.name === 'liked') return app.likes;
    if (v.name === 'history') return app.history;
    return [];
  });
  const shown = $derived(app.query.trim() ? seek(base, app.query) : base);
  const title = $derived(v.name === 'songs' ? tr('Songs') : v.name === 'liked' ? tr('Liked') : v.name === 'history' ? tr('History') : v.name === 'playlist' ? app.playlists.find((p) => p.id === v.id)?.name : v.title);
  const total = $derived(shown.reduce((n, t) => n + (t.duration || 0), 0));
  const hero = $derived(v.name === 'group' && v.back === 'albums' ? v.tracks.find((t) => t.hasArt || t.artUrl) || null : null);
  let glow = $state('transparent');
  $effect(() => { const h = hero; glow = 'transparent'; if (h) accentFrom(art(h, 320), app.settings.panel, app.settings.text).then((c) => { if (h === hero) glow = c || 'transparent'; }, () => {}); });
  const fromSpotify = $derived(['group', 'playlist', 'liked'].includes(v.name) && shown.some((t) => t.spId || t.src === 'spotify' || t.id.startsWith('find:')));
  function mix(e) {
    if (shown.length <= 50) return app.copyMix(shown);
    const r = e.currentTarget.getBoundingClientRect(); // YouTube allows 50 songs a link
    app.menu = { x: r.left, y: r.bottom, title: tr('One link holds 50 songs'), items: Array.from({ length: Math.ceil(shown.length / 50) }, (_, i) => ({ label: tr('Songs {0} to {1}', i * 50 + 1, Math.min(shown.length, i * 50 + 50)), run: () => app.copyMix(shown.slice(i * 50, i * 50 + 50)) })) };
  }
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
      if (v.name === 'playlist' && r.tracks.length) app.addTo(v.id, r.tracks); else if (r.tracks.length) player.play(r.tracks); else if (!r.playlists.length) app.toast(tr('No music in what you dropped'));
    });
  }
  function keys(e) {
    if (e.key === 'Escape') { if (app.menu) app.menu = null; else if (app.ask) app.ask = null; else if (app.mini && app.mini !== 'app') app.setMini(''); return; }
    const c = !e.defaultPrevented && comboOf(e), a = c && APP_KEYS[Object.keys(APP_KEYS).find((k) => app.settings[k] === c)];
    if (!a) return;
    const own = { search: () => search?.focus(), settings: () => app.go('settings'), full: () => call('fullscreen') };
    if (!own[a] && (app.ask || e.target.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select'))) return;
    if (c === 'Space' && e.target.closest?.('button')) return;
    e.preventDefault();
    if (e.repeat && !['louder', 'quieter', 'forward', 'back'].includes(a)) return;
    own[a] ? own[a]() : player.command(a);
  }
  function side(e) { const a = app.settings[{ 3: 'mouseBack', 4: 'mouseForward' }[e.button]]; if (!a) return; e.preventDefault(); if (a !== 'none') player.command(a);
  }
</script>
<svelte:window onkeydown={keys} onmouseup={side} />
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="app" class:panel={app.settings.showPanel} class:small={!!app.mini} class:mini={app.mini === 'bar'} class:card={app.mini === 'card'} class:compact={app.mini === 'app'} class:peek={app.peek} class:video={player.track?.src === 'yt' && app.settings.ytView === 'video'} ondragover={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); dropping = true; } }} ondragleave={(e) => { if (!e.relatedTarget) dropping = false; }} ondrop={(e) => e.dataTransfer.types.includes('Files') && drop(e)}>
  <div class="backdrop"></div>
  <header>
    <span class="brand"><svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><path d="M7 28V15C3 14 2 9 6 6c5-4 15-4 20 0 4 3 3 8-1 9v13z" fill="var(--accent)" /><path d="M11.5 23v-6M16 23V12M20.5 23v-8" stroke="var(--on-accent)" stroke-width="2.6" stroke-linecap="round" /></svg>ToastiAudio</span>
    {#if app.mini}<span class="size">{#if player.track?.src === 'yt' && app.mini !== 'bar'}{@const vid = app.settings.ytView === 'video'}<button class="icon" aria-label={vid ? tr('Show just the cover') : tr('Show the video')} title={vid ? tr('Show just the cover') : tr('Show the video')} onclick={() => app.set({ ytView: vid ? 'music' : 'video' })}><Icon name={vid ? 'songs' : 'film'} size={15} /></button>{/if}<button class="icon" aria-label={tr('Next mini player style')} title={tr('Next mini player style')} onclick={() => app.nextMini()}><Icon name="styles" size={15} /></button><button class="icon" aria-label={tr('Back to full size')} title={tr('Back to full size')} onclick={() => app.setMini('')}><Icon name="grow" size={15} /></button></span>{/if}
    {#if !app.mini}{@render find()}{/if}
    {#snippet find()}{#if ['songs', 'liked', 'history', 'playlist', 'group', 'albums', 'artists'].includes(v.name)}<label class="find"><Icon name="search" size={16} /><input bind:this={search} type="search" placeholder={tr('Search {0}', title || tr(v.name))} aria-label={tr('Search')} bind:value={app.query} /></label>{/if}{/snippet}
    {#if app.lookup.of}<span class="scan" role="status">{tr('Finding albums and art, {0} of {1}', app.lookup.n, app.lookup.of)}</span>{:else if app.scan.on}<span class="scan" role="status">{tr('Checking your music')}{app.scan.done ? `, ${many(app.scan.done, 'file')}` : ''}</span>{/if}
    {#if app.update.step === 'ready'}<button class="main fresh" title={tr('Restarts ToastiAudio and installs {0}', app.update.version)} onclick={() => app.installNow()}>{tr('Restart to update')}</button>{/if}
    {#if !app.mini}<button class="icon gear" class:on={v.name === 'settings'} aria-label={tr('Settings')} title={tr('Settings')} aria-current={v.name === 'settings' ? 'page' : undefined} onclick={() => app.go('settings')}><Icon name="settings" size={18} /></button>{/if}
  </header>
  <Sidebar />
  <main>
    {#if app.mini === 'app'}{@render find()}{/if}
    {#if v.name === 'settings'}{#await import('./views/Settings.svelte') then m}<m.default />{/await}
    {:else if v.name === 'stream'}{#await import('./views/Stream.svelte') then m}<m.default />{/await}
    {:else if v.name === 'lyrics'}{#await import('./views/Lyrics.svelte') then m}<m.default />{/await}
    {:else if v.name === 'albums' || v.name === 'artists'}<Grid kind={v.name} />
    {:else if v.name === 'songs' && !app.tracks.length}<Welcome />
    {:else}
      {#snippet header()}
        <div class="pagehead" class:hero={!!hero} style:--glow={glow}>
          {#if hero}<div class="heroart"><Cover track={hero} size={320} /></div>{/if}
          <div class="what">{#if v.back}<button class="icon back" aria-label={tr('Back to {0}', tr(v.back))} onclick={() => app.go(v.back)}><Icon name="back" /></button>{/if}<h1 dir="auto">{title}</h1>{#if v.by}<p class="by" dir="auto">{v.by}</p>{/if}<p class="sub">{v.year ? `${v.year}${tr(', ')}` : ''}{many(shown.length, 'song')}{total ? `${tr(', ')}${spell(total)}` : ''}</p></div>
          {#if v.artist}<div class="from" role="group" aria-label={tr('Show songs from')}>{#each [['mine', tr('On this PC')], ['yt', 'YouTube Music'], ...(app.spotify ? [['spotify', 'Spotify'], ['both', tr('Both')]] : [])] as [id, label] (id)}<button aria-pressed={v.from === id} disabled={v.busy} onclick={() => app.artistFrom(id)}>{label}</button>{/each}</div>{/if}
          <div class="acts">
            <button class="main" disabled={!shown.length} onclick={() => player.play(shown)}>{tr('Play')}</button>
            <button disabled={!shown.length} onclick={() => { app.set({ shuffle: true }); player.play(shown, Math.floor(Math.random() * shown.length)); }}>{tr('Shuffle')}</button>
            {#if v.name === 'playlist'}
              <button onclick={() => app.try(async () => { const r = await call('pickFiles'); if (r) { app.took(r); if (r.tracks.length) app.addTo(v.id, r.tracks); } })}>{tr('Add files')}</button>
              <button onclick={() => (app.ask = { title: tr('Rename playlist'), value: title, button: tr('Rename'), done: (name) => edit(() => ({ name })) })}>{tr('Rename')}</button>
              <button onclick={() => app.try(async () => { if (await call('exportPlaylist', title, $state.snapshot(base))) app.toast(tr('Playlist saved')); })}>{tr('Save as file')}</button>
              <button onclick={() => { const old = app.playlists; app.savePlaylists(old.filter((p) => p.id !== v.id)); app.go('songs'); app.toast(tr('Deleted {0}', title), { label: tr('Undo'), run: () => app.savePlaylists(old) }); }}>{tr('Delete')}</button>
            {:else if v.name === 'history'}<button disabled={!app.history.length} onclick={() => app.clearHistory()}>{tr('Clear history')}</button>
            {:else if v.name === 'group' || v.name === 'liked'}<button disabled={!shown.length} onclick={() => app.newPlaylist(title, shown)}>{tr('Save as playlist')}</button>{/if}
            {#if fromSpotify}<button disabled={!!app.linking} title={tr('Makes a link that plays these songs on YouTube Music')} onclick={mix}>{app.linking ? tr('Finding song {0} of {1}…', Math.min(app.linking.n + 1, app.linking.of), app.linking.of) : tr('Copy YouTube Music link')}</button>{/if}
          </div>
        </div>
        {#if !shown.length}<p class="none" role="status">{v.busy ? tr('Finding songs…') : app.query ? tr('Nothing matches "{0}".', app.query) : v.name === 'playlist' ? tr('This playlist is empty. Right-click any song to add it here, or drop files on this window.') : v.name === 'liked' ? tr('Press the heart next to a song and it shows up here.') : v.name === 'history' ? tr('Songs you play will show up here, newest first.') : tr('No songs here.')}</p>
          {#if app.query.trim()}<button class="online" onclick={() => app.go('stream', { q: `${app.query.trim()} ${v.artist?.[0] || ''}`.trim() })}>{tr('Search YouTube Music')}</button>{/if}{/if}
      {/snippet}
      {#key v}<TrackList tracks={shown} sortable={v.name !== 'history'} columns={app.mini !== 'app'} {header} onmove={editable ? move : null} onremove={editable ? remove : null} />{/key}
    {/if}
  </main>
  <NowPanel />
  <PlayerBar />
  {#if dropping}<div class="drop"><h1>{tr('Drop to play')}</h1></div>{/if}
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
  header { grid-area: head; display: flex; align-items: center; gap: 16px; padding: 0 142px 0 16px; -webkit-app-region: drag; }
  header > :global(label) { -webkit-app-region: no-drag; }
  .brand { display: flex; align-items: center; gap: 9px; width: 180px; font: 600 1.08em var(--head); white-space: nowrap; }
  .find { display: flex; align-items: center; gap: 8px; flex: 0 1 380px; background: var(--soft); border-radius: var(--r); padding: 0 11px; min-width: 0; }
  .find input { flex: 1; background: none; border: 0; outline: 0; padding: 0; min-height: 30px; }
  .find:focus-within { outline: 2px solid var(--accent); }
  .fresh { -webkit-app-region: no-drag; margin-inline-start: auto; min-height: 28px; white-space: nowrap; }
  .gear { -webkit-app-region: no-drag; flex: none; width: 40px; height: 32px; min-height: 0; margin-inline-start: auto; } .fresh + .gear { margin-inline-start: 0; } .gear.on { color: var(--link); }
  .scan { font-size: .9em; color: var(--dim-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  main { grid-area: main; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: color-mix(in srgb, var(--bg) 100%, transparent); }
  :global([data-image='true']) main { background: none; }
  .hero { align-items: end; padding: 26px 22px 20px; margin-bottom: 6px; gap: 14px 24px; background: linear-gradient(color-mix(in srgb, var(--glow) 38%, var(--bg)), var(--bg)); }
  .hero .what h1 { font-size: 2.6em; } .by { font-size: 1.15em; font-weight: 600; margin-top: 4px; }
  .heroart { flex: none; width: clamp(120px, 17vw, 200px); aspect-ratio: 1; border-radius: var(--r); overflow: hidden; box-shadow: 0 10px 30px #0006; animation: rise .55s cubic-bezier(.2, 1.35, .4, 1) both; }
  @keyframes rise { from { opacity: 0; transform: translateY(40px); } }
  .online { margin: 0 20px 20px; }
  .from { display: flex; flex-wrap: wrap; gap: 4px; flex-basis: 100%; } .from button[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
  .back { margin-bottom: 4px; margin-inline-start: -8px; } :global([dir=rtl]) .back { scale: -1 1; }
  .none { padding: 8px 20px 24px; color: var(--dim-text); }
  .drop { position: absolute; inset: 10px; z-index: 40; display: grid; place-items: center; border: 3px dashed var(--accent); border-radius: calc(var(--r) + 6px); background: color-mix(in srgb, var(--bg) 88%, transparent); pointer-events: none; }
  /* Small windows. The first row keeps clear of Windows' own buttons. */
  .app.small.small { grid-template: 32px auto auto auto minmax(0, 1fr) / minmax(0, 1fr); grid-template-areas: 'head' 'bar' 'now' 'side' 'main'; background: var(--panel); }
  .small header { padding: 0 98px 0 10px; gap: 6px; } .small .brand { width: auto; flex: 1; min-width: 0; font-size: .95em; gap: 7px; overflow: hidden; } .small .brand svg { width: 18px; flex: none; } .small .scan { display: none; }
  .size { display: flex; -webkit-app-region: no-drag; } .size .icon { width: 28px; height: 28px; min-height: 0; }
  .app.mini.mini { grid-template-rows: 32px minmax(0, 1fr); grid-template-areas: 'head' 'bar'; } .app.card.card { grid-template-rows: 32px minmax(0, 1fr) auto; grid-template-areas: 'head' 'now' 'bar'; }
  .mini main, .mini > :global(:is(nav, aside)), .card main, .card > :global(nav), .compact.peek main, .compact:not(.peek):not(.video) > :global(aside) { display: none; }
  .small > :global(aside) { visibility: visible; } .compact.peek > :global(aside) { grid-area: main; }
  .card > :global(aside > :not(.slot)), .compact:not(.peek) > :global(aside > :not(.slot)) { display: none; }
  .card > :global(aside .slot) { width: 100%; max-width: none; height: 100%; margin: 0; aspect-ratio: auto; } .card > :global(aside .toast) { width: auto; height: calc(100% - 16px); max-width: calc(100% - 24px); aspect-ratio: 1; border-radius: var(--r); }
  .compact main { background: var(--bg); } .compact .find { flex: none; margin: 8px 10px 0; } .compact :global(.pagehead) { padding: 10px 12px 8px; gap: 8px; } .compact :global(h1) { font-size: 1.3em; } .compact .heroart { width: 84px; }
  .compact :global(.page) { padding: 12px 14px 24px; }
</style>
