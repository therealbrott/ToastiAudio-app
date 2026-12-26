<script>
  import { artistsOf } from '../../shared/artists.js';
  import { tr } from '../lib/i18n.svelte.js';
  // Only the rows on screen exist, so lists of any length stay fast.
  import { app, sorters } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { call, clock, many } from '../lib/util.js';
  import Cover from './Cover.svelte';
  import Icon from './Icon.svelte';
  let { tracks, sortable = false, onmove = null, onremove = null, header = null, columns = true, jump = null, onend = null, footer = null } = $props();
  let sort = $state({ key: '', dir: 1 }), top = $state(0), height = $state(600), headH = $state(0), picked = $state.raw(new Set()), anchor = 0, focus = $state(0), box = $state(), drag = $state(-1), over = $state(-1);
  const rowH = $derived({ compact: 36, normal: 48, roomy: 60 }[app.settings.density]);
  const rows = $derived(sort.key ? [...tracks].sort((a, b) => sorters[sort.key](a, b) * sort.dir) : tracks);
  const first = $derived(Math.max(0, Math.floor((top - headH) / rowH) - 6));
  const shown = $derived(rows.slice(first, first + Math.ceil(height / rowH) + 14));
  const nowId = $derived(player.track?.id);
  let had = [];
  // A list that only grew keeps what was selected.
  $effect(() => { const n = had.length, grew = n && tracks.length > n && tracks[0] === had[0] && tracks[n - 1] === had[n - 1]; had = tracks; if (!grew) picked = new Set(); });
  $effect(() => { if (onend && rows.length && headH + rows.length * rowH - top - height < 900) onend(); });
  const order = (key) => { sort = sort.key !== key ? { key, dir: 1 } : sort.dir === 1 ? { key, dir: -1 } : { key: '', dir: 1 }; };
  function click(e, i) {
    focus = i;
    if (e.shiftKey) picked = new Set(Array.from({ length: Math.abs(i - anchor) + 1 }, (_, k) => Math.min(i, anchor) + k));
    else if (e.ctrlKey) { const p = new Set(picked); p.has(i) ? p.delete(i) : p.add(i); picked = p; anchor = i; }
    else { picked = new Set([i]); anchor = i; }
  }
  function start(i) {
    if (jump) return jump(i);
    const m = app.settings.doubleClick;
    if (m === 'one') player.play([rows[i]]); else if (m === 'next' && player.track) { player.playNext([rows[i]]); app.toast(tr('{0} plays next', rows[i].title)); } else player.play(rows, i);
  }
  const chosen = () => [...picked].sort((a, b) => a - b);
  function menu(e, i) {
    e.preventDefault();
    if (!picked.has(i)) { picked = new Set([i]); anchor = focus = i; }
    const idx = chosen(), list = idx.map((k) => rows[k]), one = list.length === 1 && list[0];
    app.menu = { x: e.clientX, y: e.clientY, title: one ? one.title : many(list.length, 'song'), items: [
      { label: tr('Play'), run: () => (one ? (jump ? jump(i) : player.play(rows, i)) : player.play(list)) }, { label: tr('Play next'), run: () => player.playNext(list) }, { label: tr('Add to queue'), run: () => player.add(list) }, { label: list.every((t) => app.liked(t)) ? tr('Unlike') : tr('Like'), run: () => app.like(list) }, null,
      { label: tr('New playlist with this'), run: () => (app.ask = { title: tr('New playlist'), value: '', button: tr('Create playlist'), done: (n) => app.newPlaylist(n, list) }) },
      ...app.playlists.map((p) => ({ label: tr('Add to {0}', p.name), run: () => app.addTo(p.id, list) })),
      ...(onremove && !sort.key ? [null, { label: jump ? tr('Remove from queue') : tr('Remove from this playlist'), run: () => onremove(idx) }] : []),
      ...(one?.artist && !one.live ? [null, { label: tr('Songs by {0}', artistsOf(one.artist)[0]), run: () => app.openArtist(artistsOf(one.artist)[0]) }] : []),
      ...(one?.src === 'local' ? [null, { label: tr('Show in folder'), run: () => call('reveal', one.path) }] : []),
      ...(one && (one.spId || ['yt', 'spotify'].includes(one.src)) ? [null, { label: tr('Copy song link'), run: () => app.copyLink(one) }] : []),
      ...(one?.src === 'yt' ? [{ label: tr('Open in YouTube Music'), run: () => call('openLink', one.ref ? 'https://music.youtube.com/watch?v=' + one.ref : 'https://music.youtube.com/search?q=' + encodeURIComponent(`${one.artist} ${one.title}`)) }] : []),
    ] };
  }
  function key(e) {
    const n = rows.length; let f = focus;
    if (e.key === 'ArrowDown') f++; else if (e.key === 'ArrowUp') f--; else if (e.key === 'PageDown') f += 12; else if (e.key === 'PageUp') f -= 12; else if (e.key === 'Home') f = 0; else if (e.key === 'End') f = n - 1;
    else if (e.key === 'Enter' && n) { start(focus); e.preventDefault(); return; }
    else if (e.key === 'a' && e.ctrlKey) { picked = new Set(rows.keys()); e.preventDefault(); return; }
    else if (e.key === 'Delete' && onremove && picked.size && !sort.key) return onremove(chosen());
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { const r = box.querySelector(`[data-i="${focus}"]`)?.getBoundingClientRect(); if (r) menu({ preventDefault: () => e.preventDefault(), clientX: r.left + 60, clientY: r.bottom }, focus); return; }
    else return;
    e.preventDefault();
    focus = Math.min(n - 1, Math.max(0, f));
    if (e.shiftKey) click({ shiftKey: true }, focus); else { picked = new Set([focus]); anchor = focus; }
    const y = headH + focus * rowH;
    if (y < box.scrollTop + 32) box.scrollTop = y - 32; else if (y + rowH > box.scrollTop + height) box.scrollTop = y + rowH - height;
  }
</script>
<div class="box" bind:this={box} bind:clientHeight={height} onscroll={() => (top = box.scrollTop)}>
  <div bind:offsetHeight={headH}>{@render header?.()}
  </div>
  {#if columns && rows.length}
    <div class="cols" class:fmt={app.settings.showFormat}>
      <span></span>
      {#each [['title', tr('Title')], ['album', tr('Album')], ['format', tr('Format')], ['duration', tr('Length')]] as [k, label] (k)}
        {#if k !== 'format' || app.settings.showFormat}{#if sortable}<button onclick={() => order(k)} class={k}>{label}{sort.key === k ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</button>{:else}<span class={k}>{label}</span>{/if}{/if}
      {/each}
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_interactive_supports_focus -->
  <div class="rows" role="listbox" aria-label={tr('Songs')} aria-multiselectable="true" tabindex="0" onkeydown={key} style:height="{rows.length * rowH}px">
    {#each shown as t, k (first + k)}
      {@const i = first + k}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div class="row" class:fmt={app.settings.showFormat} class:wide={columns} class:on={!jump && t.id === nowId} class:picked={picked.has(i)} class:focus={focus === i} class:over={over === i} data-i={i} role="option" tabindex="-1" aria-selected={picked.has(i)} style:transform="translateY({i * rowH}px)"
        onclick={(e) => click(e, i)} ondblclick={() => start(i)} oncontextmenu={(e) => menu(e, i)}
        draggable={!!onmove && !sort.key} ondragstart={(e) => { drag = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-row', i); }} ondragover={(e) => { if (drag >= 0) { e.preventDefault(); over = i; } }} ondragend={() => (drag = over = -1)} ondrop={(e) => { if (drag >= 0) { e.preventDefault(); e.stopPropagation(); if (drag !== i) onmove(drag, i); drag = over = -1; } }}>
        <button class="art" class:none={!app.settings.showCoversInLists} tabindex="-1" aria-label={tr('Play {0}', t.title)} onclick={(e) => { e.stopPropagation(); t.id === nowId && !jump ? player.toggle() : jump ? jump(i) : player.play(rows, i); }}>
          {#if app.settings.showCoversInLists}<Cover track={t} size={96} />{:else}<span class="n">{i + 1}</span>{/if}
          <span class="go"><Icon name={t.id === nowId && player.playing ? 'pause' : 'play'} size={18} /></span>
        </button>
        <span class="who"><b dir="auto">{t.title}{#if jump && (t.pick || t.more)}<i title={t.pick ? tr('Added by smart shuffle') : tr('Similar to your last song')}><Icon name="spark" size={11} /></i>{/if}{#if app.liked(t)}<i title={tr('Liked')}><Icon name="liked" size={12} /></i>{/if}{#if t.ly && app.settings.showLyricMark}<i title={t.ly === 2 ? tr('Has timed lyrics') : tr('Has lyrics')}><Icon name="lyrics" size={13} /></i>{/if}</b><small dir="auto">{t.artist || tr('Unknown artist')}</small></span>
        {#if columns}<span class="album" dir="auto">{t.album || ''}</span>{#if app.settings.showFormat}<span class="format">{t.format || { yt: 'YouTube', spotify: 'Spotify' }[t.src] || tr('Web')}</span>{/if}{/if}
        <span class="duration">{t.live ? tr('Live') : clock(t.duration)}</span>
      </div>
    {/each}
  </div>
  {@render footer?.()}
</div>
<style>
  .box { flex: 1; min-height: 0; overflow-y: auto; position: relative; }
  .cols, .row { display: grid; grid-template-columns: calc(var(--row) - 10px) minmax(0, 1fr) 60px; gap: 14px; padding: 0 20px; align-items: center; }
  .cols, .row.wide { grid-template-columns: calc(var(--row) - 10px) minmax(0, 5fr) minmax(0, 3fr) 60px; }
  .cols.fmt, .row.wide.fmt { grid-template-columns: calc(var(--row) - 10px) minmax(0, 5fr) minmax(0, 3fr) 66px 60px; }
  .cols { position: sticky; top: 0; z-index: 2; height: 32px; background: var(--bg); border-bottom: 1px solid var(--line); font-size: .86em; color: var(--dim-text); }
  .cols button { background: none; padding: 0; min-height: 28px; text-align: start; color: inherit; }
  .cols button:hover { color: var(--text); }
  .cols .duration { text-align: end; }
  .rows { position: relative; outline-offset: -2px; contain: layout; }
  .row { position: absolute; inset: 0 0 auto; height: var(--row); cursor: default; user-select: none; }
  .row:hover { background: var(--soft); }
  .row.picked { background: color-mix(in srgb, var(--accent) 18%, transparent); }
  .row.over { box-shadow: inset 0 2px var(--accent); }
  .rows:focus-visible .row.focus { outline: 2px solid var(--accent); outline-offset: -2px; }
  .row.on b { color: var(--link); }
  .art { position: relative; width: 100%; aspect-ratio: 1; min-height: 0; padding: 0; border-radius: min(var(--r), 6px); overflow: hidden; }
  .n { font-size: .86em; color: var(--dim-text); }
  .go { position: absolute; inset: 0; display: none; place-items: center; background: #000a; color: #fff; }
  .row:hover .go, .row.on .go { display: grid; }
  .who { min-width: 0; line-height: 1.3; }
  b, small, .album { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-weight: 550; } b i { margin-inline-start: 7px; color: var(--link); vertical-align: -1px; }
  small { font-size: .88em; color: var(--dim-text); }
  :global([data-density='compact']) .who { display: flex; gap: 10px; align-items: baseline; }
  .album, .format, .duration { color: var(--dim-text); font-size: .93em; }
  .duration { text-align: end; font-variant-numeric: tabular-nums; }
</style>
