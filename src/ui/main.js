import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { boot } from './lib/app.svelte.js';
import { player } from './lib/player.svelte.js';

boot().then((b) => {
  player.start(b);
  mount(App, { target: document.getElementById('app') });
  window.toasti.call('ready');
});
