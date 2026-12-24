<script>
  import { app } from '../lib/app.svelte.js';
  import { call, many } from '../lib/util.js';
  let state = $state('idle'), where = $state(''), found = $state([]);
  window.toasti.on('discover', (d) => (where = d));
  const add = (paths) => { const set = [...new Set([...app.settings.folders, ...paths])]; app.set({ folders: set }, true).then(() => call('scan')); };
  async function pick() { const p = await call('pickFolder'); if (p.length) add(p); }
  async function find() {
    state = 'busy';
    const r = await app.try(() => call('discover'), 'The search stopped');
    found = (r || []).filter((f) => !app.settings.folders.some((x) => f.path === x || f.path.startsWith(x + '\\'))).map((f) => ({ ...f, on: !f.game }));
    state = 'done';
  }
</script>
<div class="acts"><button class="main" onclick={pick}>Choose a folder</button><button onclick={find} disabled={state === 'busy'}>Find music on this PC</button></div>
{#if state === 'busy'}<p class="sub where" role="status">Looking through your drives. {where}</p>{/if}
{#if state === 'done'}
  {#if found.length}
    <div class="found">{#each found as f (f.path)}<label><input type="checkbox" bind:checked={f.on} /><span dir="ltr">{f.path}</span><small>{many(f.count, 'song')}{f.game ? ', looks like game or other audio' : ''}</small></label>{/each}</div>
    <button class="main" disabled={!found.some((f) => f.on)} onclick={() => { add(found.filter((f) => f.on).map((f) => f.path)); state = 'idle'; }}>Add {many(found.filter((f) => f.on).length, 'folder')}</button>
  {:else}<p class="sub">No other folders with music were found.</p>{/if}
{/if}
<style>
  .where { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 10px; }
  .found { margin: 14px 0; max-height: 320px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r); }
  label { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 11px; align-items: center; padding: 8px 12px; } label:hover { background: var(--soft); }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--dim-text); }
</style>
