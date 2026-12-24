<script>
  import { app } from '../lib/app.svelte.js';
  import FindMusic from '../parts/FindMusic.svelte';
</script>
<div class="page"><div class="in">
  <h1>Add your music</h1>
  <p class="sub">Point ToastiAudio at the folders you keep songs in, or drop files anywhere on this window. Your files stay where they are.</p>
  <FindMusic />
  <h2>No files?</h2>
  <p class="sub">Play from YouTube Music, Spotify or internet radio instead.</p>
  <button onclick={() => app.go('stream')}>Open streaming</button>
</div></div>
<style>.in { max-width: 620px; margin: 7vh auto; } p { margin: 8px 0 18px; } h2 { margin-top: 38px; }</style>
