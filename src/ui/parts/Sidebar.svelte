<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { call } from '../lib/util.js';
  import Icon from './Icon.svelte';
  const nav = [['songs', 'Songs'], ['liked', 'Liked'], ['albums', 'Albums'], ['artists', 'Artists'], ['history', 'History'], ['stream', 'Streaming'], ['lyrics', 'Lyrics'], ['settings', 'Settings']];
  const icons = { songs: 'songs', liked: 'liked', albums: 'album', artists: 'artist', stream: 'stream', history: 'history', lyrics: 'lyrics', settings: 'settings' };
  let busy = $state('');
  async function openSpotify(l) {
    if (l.id === 'liked' && ['ok', 'working'].includes(app.likeState.step) && app.likes.length) return app.go('liked'); // the same songs, kept up to date
    busy = l.id;
    const r = await app.try(() => call('spList', l.id), tr('Could not open that Spotify playlist'));
    busy = '';
    if (r) app.go('group', { title: r.name, tracks: r.tracks });
  }
  async function openYt(l) {
    busy = l.id;
    const r = await app.try(() => call('ytList', l.id), tr('Could not open that YouTube playlist'));
    busy = '';
    if (r) app.go('group', { title: l.name, tracks: r.tracks });
  }
  function lists(e) {
    const r = e.currentTarget.getBoundingClientRect();
    app.menu = { x: r.left, y: r.bottom, title: tr('Playlists'), items: [
      ...app.playlists.map((p) => ({ label: p.name, run: () => app.go('playlist', { id: p.id }) })), ...(app.playlists.length ? [null] : []),
      ...app.spLists.map((l) => ({ label: tr('Spotify: {0}', l.name), run: () => openSpotify(l) })), ...(app.spLists.length ? [null] : []),
      ...app.ytShown.map((l) => ({ label: tr('YouTube: {0}', l.name), run: () => openYt(l) })), ...(app.ytShown.length ? [null] : []),
      { label: tr('New playlist'), run: () => (app.ask = { title: tr('New playlist'), value: '', button: tr('Create playlist'), done: (n) => app.newPlaylist(n) }) }, { label: tr('Open a playlist or song file'), run: load },
    ] };
  }
  const load = () => app.try(async () => {
    const r = await call('pickFiles'); if (!r) return;
    app.took(r); if (r.tracks.length) player.play(r.tracks);
  }, tr('Could not open that'));
</script>
<nav aria-label={tr('Main')} class:tabs={app.mini === 'app'}>
  {#if app.mini === 'app'}<button class="item" class:on={app.peek} aria-pressed={app.peek} title={tr('Now playing')} onclick={() => (app.peek = !app.peek)}><Icon name="panel" size={18} /><span class="word">{tr('Now playing')}</span></button><button class="item" class:on={!app.peek && app.view.name === 'playlist'} title={tr('Playlists')} onclick={lists}><Icon name="folder" size={18} /><span class="word">{tr('Playlists')}</span></button>{/if}
  {#each nav.filter(([id]) => (id !== 'history' || app.settings.history) && (id !== 'settings' || app.mini)) as [id, label] (id)}<button class="item" class:on={app.view.name === id && !app.peek} title={app.mini ? tr(label) : undefined} aria-current={app.view.name === id ? 'page' : undefined} onclick={() => app.go(id)}><Icon name={icons[id]} size={18} /><span class="word">{tr(label)}</span></button>{/each}
  <div class="top"><h3>{tr('Playlists')}</h3><button class="icon" aria-label={tr('New playlist')} title={tr('New playlist')} onclick={() => (app.ask = { title: tr('New playlist'), value: '', button: tr('Create playlist'), done: (n) => app.newPlaylist(n) })}><Icon name="plus" size={17} /></button><button class="icon" aria-label={tr('Open a playlist or song file')} title={tr('Open a playlist or song file')} onclick={load}><Icon name="folder" size={17} /></button></div>
  <div class="lists">
    {#each app.playlists as p (p.id)}<button class="item" class:on={app.view.id === p.id} onclick={() => app.go('playlist', { id: p.id })} ondragover={(e) => e.preventDefault()}><span dir="auto">{p.name}</span><small>{p.tracks.length}</small></button>
    {:else}<p class="sub">{tr('Open an M3U, PLS or XSPF file, or make a new one.')}</p>{/each}
    {#if app.spLists.length}<h3 class="sp">Spotify</h3>{#each app.spLists as l (l.id)}<button class="item" onclick={() => openSpotify(l)}><span dir="auto">{busy === l.id ? tr('Opening…') : l.id === 'liked' ? tr(l.name) : l.name}</span></button>{/each}{/if}
    {#if app.ytShown.length}<h3 class="sp">YouTube Music</h3>{#each app.ytShown as l, i (i)}<button class="item" onclick={() => openYt(l)}><span dir="auto">{busy === l.id ? tr('Opening…') : l.id === 'likes' ? tr(l.name) : l.name}</span></button>{/each}{/if}
  </div>
</nav>
<style>
  nav { grid-area: side; display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; min-height: 0; overflow: hidden; }
  .item { display: flex; align-items: center; gap: 11px; width: 100%; padding: 5px 11px; text-align: start; background: none; flex: none; }
  .item:hover { background: var(--soft); }
  .item.on { background: var(--panel); color: var(--link); font-weight: 600; }
  .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: var(--dim-text); font-variant-numeric: tabular-nums; }
  .top { display: flex; align-items: center; margin: 16px 0 2px; padding-inline-start: 11px; }
  .top h3 { flex: 1; } .top .icon { width: 30px; height: 30px; min-height: 0; }
  .lists { flex: 1; overflow-y: auto; margin-inline-end: -8px; padding-inline-end: 2px; }
  .lists p { padding: 4px 11px; font-size: .92em; }
  .sp { margin: 14px 0 4px; margin-inline-start: 11px; }
  .tabs { flex-direction: row; gap: 1px; padding: 4px 8px; border-bottom: 1px solid var(--line); } .tabs .item { flex: 1; justify-content: center; padding: 5px 0; } .tabs .item.on { background: var(--soft); }
  .tabs :is(.top, .lists) { display: none; } .tabs .word { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
</style>
