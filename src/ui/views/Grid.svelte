<script>
  import { tr } from '../lib/i18n.svelte.js';
  import { app, sorters } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { collator, many } from '../lib/util.js';
  import Cover from '../parts/Cover.svelte';
  let { kind } = $props();
  const albums = $derived(kind === 'albums');
  const groups = $derived.by(() => {
    const m = new Map();
    for (const t of app.tracks) {
      const name = albums ? t.album : t.artist;
      if (!name) continue;
      const key = albums ? name.toLowerCase() + '\n' + (t.albumArtist || t.artist).toLowerCase().split(/,| feat| & /)[0] : name.toLowerCase();
      if (!m.has(key)) m.set(key, { key, name, by: t.albumArtist || t.artist, tracks: [] });
      const g = m.get(key); g.tracks.push(t);
      if (albums && !t.albumArtist && g.by !== t.artist) g.by = tr('Various artists');
    }
    return [...m.values()].sort((a, b) => collator.compare(a.name, b.name));
  });
  const shown = $derived.by(() => { const q = app.query.trim().toLowerCase(); return q ? groups.filter((g) => `${g.name} ${g.by}`.toLowerCase().includes(q)) : groups; });
  let limit = $state(80);
  const open = (g) => app.go('group', { title: g.name, back: kind, by: albums ? g.by : '', year: albums ? g.tracks.find((t) => t.year)?.year : 0, tracks: [...g.tracks].sort(sorters[albums ? 'album' : 'artist']) });
</script>
<div class="page" onscroll={(e) => { const b = e.currentTarget; if (b.scrollTop + b.clientHeight > b.scrollHeight - 700 && limit < shown.length) limit += 80; }}>
  <h1>{albums ? tr('Albums') : tr('Artists')}</h1><p class="sub">{many(shown.length, albums ? 'album' : 'artist')}</p>
  <div class="grid">
    {#each shown.slice(0, limit) as g (g.key)}
      <button class="tile" class:round={!albums} onclick={() => open(g)} ondblclick={() => player.play(g.tracks)}>
        <span class="pic"><Cover track={g.tracks.find((t) => t.hasArt || t.artUrl) || g.tracks[0]} size={320} icon={albums ? 'album' : 'artist'} /></span><b dir="auto">{g.name}</b><small dir="auto">{albums ? g.by : many(g.tracks.length, 'song')}</small>
      </button>
    {/each}
  </div>
  {#if !shown.length}<p class="sub">{app.query ? tr('Nothing matches "{0}".', app.query) : albums ? tr('Songs with an album in their tags show up here.') : tr('Songs with an artist in their tags show up here.')}</p>{/if}
</div>
<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 20px 18px; margin-top: 18px; }
  .tile { background: none; padding: 0; text-align: start; min-width: 0; display: flex; flex-direction: column; justify-content: start; }
  .pic { display: block; aspect-ratio: 1; width: 100%; border-radius: var(--r); overflow: hidden; margin-bottom: 8px; background: var(--soft); transition: transform .25s cubic-bezier(.2, 1.35, .4, 1); }
  .tile:hover { background: none; } .tile:hover .pic { transform: translateY(-5px); } .round .pic { border-radius: 50%; } .round { text-align: center; }
  b, small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; } b { font-weight: 600; } small { color: var(--dim-text); }
</style>
