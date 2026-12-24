<script>
  import { art } from '../lib/util.js';
  import Icon from './Icon.svelte';
  let { track, size = 96, icon = 'songs' } = $props();
  let bad = $state('');
  const src = $derived(art(track, size));
</script>
{#if src && bad !== src}<img {src} alt="" loading="lazy" decoding="async" draggable="false" onerror={() => (bad = src)} />{:else}<span class="blank"><Icon name={icon} size={size > 200 ? 64 : 18} /></span>{/if}
<style>
  img, .blank { width: 100%; height: 100%; display: grid; place-items: center; object-fit: cover; border-radius: inherit; }
  .blank { background: color-mix(in srgb, var(--accent) 16%, var(--panel)); color: color-mix(in srgb, var(--accent) 60%, var(--text)); }
</style>
