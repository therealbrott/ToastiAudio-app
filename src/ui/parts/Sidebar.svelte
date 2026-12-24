<script>
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { call } from '../lib/util.js';
  import Icon from './Icon.svelte';
  const nav = [['songs', 'Songs'], ['albums', 'Albums'], ['artists', 'Artists'], ['history', 'History'], ['stream', 'Streaming'], ['lyrics', 'Lyrics'], ['settings', 'Settings']];
  const icons = { songs: 'songs', albums: 'album', artists: 'artist', stream: 'stream', history: 'history', lyrics: 'lyrics', settings: 'settings' };
  let busy = $state('');
  async function openSpotify(l) {
    busy = l.id;
    const r = await app.try(() => call('spList', l.id), 'Could not open that Spotify playlist');
    busy = '';
    if (r) app.go('group', { title: r.name, tracks: r.tracks });
  }
  const load = () => app.try(async () => {
    const r = await call('pickFiles'); if (!r) return;
    app.took(r); if (r.tracks.length) player.play(r.tracks);
  }, 'Could not open that');
</script>
<nav aria-label="Main">
  {#each nav.filter(([id]) => id !== 'history' || app.settings.history) as [id, label] (id)}<button class="item" class:on={app.view.name === id} aria-current={app.view.name === id ? 'page' : undefined} onclick={() => app.go(id)}><Icon name={icons[id]} size={18} />{label}</button>{/each}
  <div class="top"><h3>Playlists</h3><button class="icon" aria-label="New playlist" title="New playlist" onclick={() => (app.ask = { title: 'New playlist', value: '', button: 'Create playlist', done: (n) => app.newPlaylist(n) })}><Icon name="plus" size={17} /></button><button class="icon" aria-label="Open a playlist or song file" title="Open a playlist or song file" onclick={load}><Icon name="folder" size={17} /></button></div>
  <div class="lists">
    {#each app.playlists as p (p.id)}<button class="item" class:on={app.view.id === p.id} onclick={() => app.go('playlist', { id: p.id })} ondragover={(e) => e.preventDefault()}><span dir="auto">{p.name}</span><small>{p.tracks.length}</small></button>
    {:else}<p class="sub">Open an M3U, PLS or XSPF file, or make a new one.</p>{/each}
    {#if app.spLists.length}<h3 class="sp">Spotify</h3>{#each app.spLists as l (l.id)}<button class="item" onclick={() => openSpotify(l)}><span dir="auto">{busy === l.id ? 'Opening…' : l.name}</span></button>{/each}{/if}
  </div>
</nav>
<style>
  nav { grid-area: side; display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; min-height: 0; overflow: hidden; }
  .item { display: flex; align-items: center; gap: 11px; width: 100%; padding: 5px 11px; text-align: start; background: none; flex: none; }
  .item:hover { background: var(--soft); }
  .item.on { background: var(--panel); color: var(--link); font-weight: 600; }
  .item span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { color: var(--dim-text); font-variant-numeric: tabular-nums; }
  .top { display: flex; align-items: center; margin: 16px 0 2px; padding-left: 11px; }
  .top h3 { flex: 1; } .top .icon { width: 30px; height: 30px; min-height: 0; }
  .lists { flex: 1; overflow-y: auto; margin-right: -8px; padding-right: 2px; }
  .lists p { padding: 4px 11px; font-size: .92em; }
  .sp { margin: 14px 0 4px 11px; }
</style>
