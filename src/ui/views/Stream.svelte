<script module>
  let tab = $state('yt'), text = $state({ yt: '', spotify: '', radio: '' }), results = $state.raw({}), growing = $state(''), busy = $state(false), url = $state(''), n = 0;
</script>
<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { call } from '../lib/util.js';
  import TrackList from '../parts/TrackList.svelte';
  const tabs = { yt: 'YouTube Music', spotify: 'Spotify', radio: 'Radio' };
  const r = $derived(results[tab]);
  const run = { yt: (q) => call('ytSearch', q, app.settings.ytKind), spotify: (q) => call('spSearch', q), radio: (q) => call('radio', q, app.settings.radioOrder) };
  async function search(e) {
    e?.preventDefault();
    const k = tab, q = text[k].trim(), id = ++n;
    if (!q && k !== 'radio') return;
    busy = true;
    const got = await app.try(() => run[k](q), tr('{0} search failed', tr(tabs[k])));
    if (id === n) busy = false;
    if (got) results = { ...results, [k]: { ...got, q } };
  }
  // More results as the list is scrolled. After a failed try it waits for the button.
  async function grow(again) {
    const k = tab, was = results[k];
    if (!was?.more || growing || busy || (was.stuck && again !== true)) return;
    growing = k;
    const got = await call('searchMore', k, was.q, was.next, app.settings.radioOrder).catch(() => null);
    growing = '';
    if (results[k] !== was) return;
    const seen = new Set(was.tracks.map((t) => t.id)), fresh = got?.tracks.filter((t) => !seen.has(t.id) && seen.add(t.id)) || [];
    results = { ...results, [k]: got ? { ...was, tracks: [...was.tracks, ...fresh], more: got.more, next: got.next, stuck: false } : { ...was, stuck: true } };
  }
  async function open(e) {
    e.preventDefault(); busy = true;
    const got = await app.try(() => call('link', url), tr('Could not open that link'));
    busy = false;
    if (!got) return;
    if (!got.tracks.length) return app.toast(tr('That playlist has no songs that can be played'));
    if (got.name) app.go('group', { title: got.name, back: 'stream', tracks: got.tracks }); else player.play(got.tracks);
    url = '';
  }
  async function openList(l) { busy = true; const g = await app.try(() => call('spList', l.id), tr('Could not open that playlist')); busy = false; if (g) app.go('group', { title: g.name, back: 'stream', tracks: g.tracks }); }
  if (app.view.q) { tab = 'yt'; text.yt = app.view.q; search(); } // sent here by a search that found nothing
  $effect(() => { if (tab === 'spotify' && app.settings.spotifyPlayer === 'here') call('ytWarm'); });
  $effect(() => { if (tab === 'radio' && !results.radio) search(); });
</script>
{#snippet header()}
  <div class="top">
    <h1>{tr('Streaming')}</h1>
    <form onsubmit={open}><input type="text" bind:value={url} placeholder={tr('Paste a YouTube, YouTube Music, Spotify or radio link')} aria-label={tr('Link')} /><button disabled={!url.trim() || busy}>{tr('Open link')}</button></form>
    <div class="tabs" role="tablist">{#each Object.entries(tabs) as [id, label] (id)}<button role="tab" aria-selected={tab === id} onclick={() => (tab = id)}>{tr(label)}</button>{/each}</div>
    {#if tab === 'spotify' && !app.spotify}<div class="need"><p>{tr('Sign in with your own Spotify account to search it and see your playlists. ToastiAudio plays the songs, so the Spotify app can stay closed.')}</p><button class="main" onclick={() => (app.settings.spotifyClientId ? app.connectSpotify() : app.go('settings', { section: 'stream' }))}>{app.settings.spotifyClientId ? tr('Connect Spotify') : tr('Set up Spotify')}</button>{#if app.spWaiting}<p class="sub" role="status">{tr('Finish signing in in your browser.')}</p>{/if}</div>
    {:else}<form onsubmit={search}><input type="search" bind:value={text[tab]} placeholder={tab === 'radio' ? tr('Station name') : tr('Search {0}', tr(tabs[tab]))} aria-label={tr('Search {0}', tr(tabs[tab]))} /><button class="main" disabled={busy}>{tr('Search')}</button></form>{/if}
    {#if busy}<p class="sub" role="status">{tr('Looking…')}</p>{:else if r && !r.tracks.length && !r.lists?.length}<p class="sub">{tr('Nothing found for "{0}".', r.q)}</p>{/if}
    {#if r?.lists?.length}<div class="lists">{#each r.lists as l (l.id)}<button onclick={() => openList(l)} title={tr('Playlist by {0}', l.by)}>{l.name}</button>{/each}</div>{/if}
  </div>
{/snippet}
{#snippet footer()}{#if growing === tab}<p class="sub foot" role="status">{tr('Finding more…')}</p>{:else if r?.stuck}<p class="foot"><button onclick={() => grow(true)}>{tr('Show more')}</button></p>{/if}{/snippet}
{#key tab}<TrackList tracks={r?.tracks || []} {header} {footer} onend={r?.more ? grow : null} />{/key}
<style>
  .top { padding: 18px 20px 10px; display: grid; gap: 14px; }
  form { display: flex; gap: 8px; max-width: 640px; } form input { flex: 1; }
  .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--line); }
  .tabs button { background: none; border-radius: 0; padding: 7px 14px; border-bottom: 3px solid transparent; } .tabs button[aria-selected='true'] { border-color: var(--accent); font-weight: 600; }
  .need { background: var(--panel); border-radius: var(--r); padding: 16px 18px; max-width: 640px; display: grid; gap: 12px; justify-items: start; }
  .foot { padding: 14px 20px 22px; }
  .lists { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
