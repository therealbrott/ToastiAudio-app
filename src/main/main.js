import { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, protocol, Notification, powerSaveBlocker, clipboard, screen, session, shell, desktopCapturer } from 'electron';
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JsonFile } from './store.js';
import { DEFAULTS, GLOBAL_KEYS, LOOK_KEYS, cleanSettings } from '../shared/settings.js';
import { isAudio, isPlaylist } from './formats.js';
import { readTrack } from './tags.js';
import { search } from '../shared/search.js';
import { settleArt } from '../shared/folderart.js';
import { clearCache, cover, forgetArt, handleMedia, initMedia } from './media.js';
import { findAlbums } from './albums.js';
import { loadPlaylist, toM3u } from './playlists.js';
import * as lyrics from './lyrics.js';
import * as spotify from './spotify.js';
import * as soloist from './soloist.js';
import * as web from './spotweb.js';
import * as youtube from './youtube.js';
import * as remote from './remote.js';
import * as importer from './importer.js';
import * as updates from './updates.js';
import * as likes from './likes.js';
import { freshenExtensions, initExtensions, isExtension, syncExtensions } from './extensions.js';
import { initSafe, localOk, onDrive, shareOf } from './safe.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..', '..');
if (process.env.TOASTI_DATA) app.setPath('userData', process.env.TOASTI_DATA);
const data = app.getPath('userData');
app.setAppUserModelId('io.toasti.audio');

const settings = new JsonFile(path.join(data, 'settings.json'), {});
settings.data = { ...structuredClone(DEFAULTS), ...cleanSettings(settings.data) };
const library = new JsonFile(path.join(data, 'library.json'), { tracks: [], skipped: [] });
const lists = new JsonFile(path.join(data, 'playlists.json'), []);
const queue = new JsonFile(path.join(data, 'queue.json'), null);
const secrets = new JsonFile(path.join(data, 'spotify.json'), {});
const pairing = new JsonFile(path.join(data, 'remote.json'), {});
const found = new JsonFile(path.join(data, 'youtube-matches.json'), {});
const memo = new JsonFile(path.join(data, 'window.json'), {});
const played = new JsonFile(path.join(data, 'history.json'), []);
const liked = new JsonFile(path.join(data, 'likes.json'), { list: [], drop: [] });
const ytData = new JsonFile(path.join(data, 'youtube.json'), {});
const files = [ytData, played, found, memo, settings, library, lists, queue, secrets, pairing];
const S = () => settings.data;
initSafe(() => [...S().folders, ...(memo.data.shares || [])]);
const trust = (paths) => { const add = paths.map(shareOf).filter((s) => s && !memo.data.shares?.includes(s)); if (add.length) memo.set({ ...memo.data, shares: [...(memo.data.shares || []), ...new Set(add)] }); return paths; };
// A copy built for one person can carry their Spotify Client ID. The public build has no such file.
if (!S().spotifyClientId) try { const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'private.json'), 'utf8')); if (/^[0-9a-f]{32}$/.test(own.spotifyClientId)) { S().spotifyClientId = own.spotifyClientId; settings.save(); } } catch {}
const weak = os.cpus().length <= 4 || os.totalmem() < 7e9;
const lowPower = () => S().performance === 'on' || (S().performance === 'auto' && weak);

protocol.registerSchemesAsPrivileged([{ scheme: 'toasti', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, codeCache: true } }]);
if (!S().gpu) app.disableHardwareAcceleration();
if (!S().mediaCard) app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');
if (!app.requestSingleInstanceLock()) app.quit();

let win, tray, mini = '', fullSize = null, miniTimer, quitting = false, ytPort = 0, scanning = null, toOpen = [];
const send = (name, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(name, ...a); };
const icon = () => nativeImage.createFromPath(path.join(ROOT, 'build', 'icon.png'));
const byPath = () => new Map(library.data.tracks.map((t) => [t.path, t]));

function scan() {
  if (scanning) return;
  const folders = S().folders;
  const known = Object.create(null);
  for (const [f, m, d] of library.data.skipped || []) known[f] = [m, d, false];
  // Before 0.2.9 a song did not say whose picture it had, so those with one are read once more.
  for (const t of library.data.tracks) known[t.path] = [t.mtime, t.duration, !t.hasArt || t.dirArt !== undefined];
  scanning = new Worker(new URL('./scan-worker.js', import.meta.url), { workerData: { job: 'scan', folders, minSeconds: S().minSeconds, known } });
  send('scan', { on: true, done: 0 });
  const map = byPath();
  const finish = (error) => { scanning = null; send('scan', { on: false, error }); };
  scanning.on('message', async (m) => {
    if (m.type === 'batch') {
      for (let t of m.tracks) {
        const was = map.get(t.path); t.added = was?.added || t.added;
        if (was && was.mtime === t.mtime) t = { ...was, hasArt: t.hasArt || t.dirArt, dirArt: t.dirArt };
        map.set(t.path, t);
      }
      send('tracks', m.tracks.map((t) => map.get(t.path))); send('scan', { on: true, done: m.done });
    } else if (m.type === 'done') {
      const seen = new Set(m.seen), under = (p, f) => p.startsWith(f.endsWith(path.sep) ? f : f + path.sep);
      // Tracks on an unplugged drive stay in the library.
      const tracks = [...map.values()].filter((t) => seen.has(t.path) || (folders.some((f) => under(t.path, f)) && !m.reachable.some((f) => under(t.path, f))));
      const skip = new Map((library.data.skipped || []).map((x) => [x[0], x])); for (const x of m.skipped) skip.set(x[0], x);
      const redo = settleArt(tracks); for (const t of redo) if (!t.hasArt) delete t.looked;
      await Promise.all(redo.map((t) => forgetArt(t.path)));
      library.set({ tracks, skipped: [...skip.values()] });
      send('library', tracks); finish(); lookup();
    }
  });
  scanning.on('error', (e) => finish(e.message));
}

function lookup() {
  if (!S().findAlbums) return;
  findAlbums({
    tracks: library.data.tracks, enabled: () => S().findAlbums && !quitting, onSave: () => library.save(), onProgress: (n, of) => send('lookup', { n, of }),
    onFound: async (l) => { await Promise.all(l.map((t) => forgetArt(t.path))); send('tracks', l); },
  }).catch(() => {});
}

async function expand(paths) {
  trust(paths);
  const out = [], known = byPath(), found = [];
  const add = async (p, depth) => {
    const st = await fsp.stat(p).catch(() => null);
    if (!st) return;
    if (st.isDirectory()) { if (depth < 8) for (const n of (await fsp.readdir(p)).sort(new Intl.Collator(undefined, { numeric: true }).compare)) await add(path.join(p, n), depth + 1); }
    else if (isAudio(p)) out.push(known.get(p) || await readTrack(p, st));
    else if (isPlaylist(p) && depth === 0) found.push(await loadPlaylist(p, known));
  };
  for (const p of paths.slice(0, 500)) await add(p, 0);
  settleArt(out.filter((t) => !known.has(t.path)));
  return { tracks: out, playlists: found };
}

// Spotify songs become your own files or YouTube Music songs, so the Spotify app can stay closed.
const swap = (tracks) => importer.build([{ name: 'x', songs: tracks }], library.data.tracks, found.data, true).lists[0].tracks;
let standIn = null; // the Spotify player used for a song that YouTube Music does not have
const sp = () => standIn || { solo: soloist, web }[S().spotifyPlayer] || spotify;
const playInstead = async (r, ms) => {
  if (S().spotifyPlayer !== 'here') return sp().play(r, ms);
  let why = new Error("Sign in to Spotify's web player in Settings, Streaming");
  if (!web.signedOut()) try { standIn = web; return await web.play(r, ms); } catch (e) { why = e; }
  standIn = null;
  // The Spotify app only helps when it is already open, so it never opens on its own.
  if (await spotify.open().catch(() => false)) try { standIn = spotify; return await spotify.play(r, ms); } catch { standIn = null; }
  throw why;
};
const syncPlayer = () => {
  const p = S().spotifyPlayer; standIn = null;
  p === 'solo' ? soloist.startSoloist().catch(() => {}) : soloist.stopSoloist();
  p === 'web' ? web.startWeb().catch(() => {}) : web.stopWeb();
};
let account; // loaded on first use
const yta = () => (account ||= import('./ytaccount.js').then((m) => { m.initAccount(ytData, () => send('ytOut'), app.isPackaged ? '' : process.env.TOASTI_GOOGLE); return m; }));
let words = null; // Arabic for the tray menu and Windows notifications
const T = (s, a) => (words?.[s] ?? s).replace('{0}', a);
const speak = async () => { words = S().uiLang === 'ar' ? (await import('../shared/ar.js')).default : null; };
const inside = (r) => { if (S().spotifyPlayer !== 'here') return r; youtube.warm(); return { ...r, tracks: swap(r.tracks) }; };

async function link(url) {
  let u; try { u = new URL(url.trim()); } catch { throw new Error('That does not look like a link'); }
  const h = u.hostname.replace(/^www\.|^m\./, '');
  if (h === 'open.spotify.com' || u.protocol === 'spotify:') {
    const [, kind, id] = /(track|playlist|album)[/:](\w+)/.exec(url) || [];
    if (kind === 'track') return inside({ tracks: [await spotify.single(id)].filter(Boolean) });
    if (kind === 'playlist') return inside(await spotify.playlist(id));
    if (kind === 'album') return inside(await spotify.album(id));
    throw new Error('ToastiAudio can open Spotify songs, albums and playlists');
  }
  if (h === 'youtube.com' || h === 'music.youtube.com' || h === 'youtu.be') {
    const list = u.searchParams.get('list'), id = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || /\/(?:shorts|live|embed)\/([\w-]{11})/.exec(u.pathname)?.[1];
    if (list && !(id && /^RD/.test(list))) return youtube.playlist(list);
    if (/^[\w-]{11}$/.test(id || '')) return { tracks: [await youtube.single(id)] };
    throw new Error('ToastiAudio can open YouTube videos and playlists');
  }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only web links can be opened');
  return { tracks: [{ id: 'u:' + u.href, src: 'url', url: u.href, title: decodeURIComponent(u.pathname.split('/').pop() || u.hostname), artist: u.hostname, duration: 0 }] };
}

async function radio(q, order, at = 0) {
  const by = ['clickcount', 'votes', 'bitrate'].includes(order) ? order : 'clickcount';
  let last;
  for (const host of ['de1', 'de2', 'fi1']) {
    try {
      const r = await fetch(`https://${host}.api.radio-browser.info/json/stations/search?` + new URLSearchParams({ name: q, order: by, reverse: 'true', hidebroken: 'true', limit: '60', offset: String(+at || 0) }), { headers: { 'User-Agent': 'ToastiAudio/0.1' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('Radio directory answered ' + r.status);
      const found = await r.json();
      return { lists: [], more: found.length === 60, next: (+at || 0) + 60, tracks: found.map((s) => ({ id: 'u:' + s.stationuuid, src: 'url', live: true, hls: !!s.hls, url: s.url_resolved || s.url, title: s.name.trim(), artist: [s.country, s.tags?.split(',').slice(0, 2).join(', ')].filter(Boolean).join(' · '), album: '', duration: 0, cover: /^https:/.test(s.favicon) ? s.favicon : '', bitrate: s.bitrate })) };
    } catch (e) { last = e; }
  }
  throw last;
}

// A song's id holds its full path, and with it the Windows user name, so the phone gets a stand-in.
const publicId = (id) => (String(id).startsWith('f:') ? 'f:' + createHash('sha256').update(id).digest('hex').slice(0, 24) : id);
async function syncRemote() {
  if (!S().remoteOn) return remote.stopRemote();
  if (!pairing.data.token) pairing.set({ token: remote.newToken() });
  const get = (id) => [...library.data.tracks, ...(queue.data?.tracks || [])].find((t) => publicId(t.id) === id);
  await remote.startRemote({
    page: path.join(ROOT, 'src', 'remote', 'index.html'), port: +S().remotePort, tok: pairing.data.token, host: process.env.TOASTI_REMOTE_HOST,
    onCommand: (cmd, value) => { if (cmd === 'play' || cmd === 'queue') { const t = get(value); if (t) send('remote', cmd, t); } else send('remote', cmd, value); },
    onSearch: (q) => { return q.trim() ? search(library.data.tracks, q).slice(0, 60).map(({ id, title, artist, duration }) => ({ id: publicId(id), title, artist, duration })) : []; },
    onCover: (id) => { const t = get(id); return t?.path && isAudio(t.path) ? cover(t.path, 640) : null; },
  });
}

// Electron's own names for the keys whose names differ.
const ACCEL = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`' };
const accel = (c) => c.split('+').map((k) => ACCEL[k] || k.replace(/^Num/, 'num')).join('+');
const act = (c) => {
  if (c === 'show') return win.isVisible() && !win.isMinimized() && win.isFocused() ? win.hide() : showWindow();
  if (c === 'lyrics' || c === 'mini') showWindow();
  send('remote', c);
};
function hotkeys(on = true) {
  globalShortcut.unregisterAll();
  const taken = [];
  if (on && S().globalKeys) for (const [k, c] of Object.entries(GLOBAL_KEYS)) {
    if (!S()[k]) continue;
    let ok = false; try { ok = globalShortcut.register(accel(S()[k]), () => act(c)); } catch {}
    if (!ok) taken.push(k);
  }
  if (on) send('taken', taken);
}
function showWindow() { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
let hinted = false;
function toTray() {
  win.hide();
  if (!hinted && !memo.data.hinted) { hinted = true; memo.set({ ...memo.data, hinted: true }); tray?.displayBalloon({ title: T('ToastiAudio is still open'), content: T('Find it in the tray. Right-click it to quit.'), icon: icon() }); }
}
function keepBounds() {
  if (mini) { if (S().rememberWindow && !win.isMinimized()) memo.set({ ...memo.data, small: { ...memo.data.small, [mini]: win.getBounds() } }); return; }
  if (!win.isMinimized() && !win.isFullScreen() && S().rememberWindow) memo.set({ ...memo.data, max: win.isMaximized(), bounds: win.getNormalBounds() });
}
// The small windows: width, height, then the least and most they can be stretched to. 0 is no limit.
const SMALL = { app: [380, 620, 350, 420, 640, 0], card: [300, 480, 260, 420, 420, 640], bar: [520, 128, 430, 128, 900, 128] };
const onScreen = (b) => screen.getAllDisplays().some(({ workArea: w }) => b.x + b.width > w.x + 60 && b.x < w.x + w.width - 60 && b.y >= w.y - 10 && b.y < w.y + w.height - 40);
function setMini(mode) {
  mode = SMALL[mode] ? mode : '';
  if (mode === mini) return;
  clearTimeout(boundsTimer); keepBounds();
  // Out of sight for the moment in which the window and the page change size, so neither is seen half done.
  win.setOpacity(0); clearTimeout(miniTimer); miniTimer = setTimeout(() => win.setOpacity(1), 700);
  if (!mini) fullSize = { max: win.isMaximized(), bounds: win.getNormalBounds() };
  const from = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
  mini = mode;
  if (win.isFullScreen()) win.setFullScreen(false);
  if (win.isMaximized()) win.unmaximize();
  win.setMinimumSize(1, 1); win.setMaximumSize(0, 0);
  if (mode) {
    const z = S().zoom / 100, [w, h, lw, lh, hw, hh] = SMALL[mode].map((n) => Math.round(n * z));
    const old = S().rememberWindow && memo.data.small?.[mode], fit = (n, lo, hi) => Math.max(lo, hi ? Math.min(n, hi) : n);
    let b = { width: w, height: h };
    if (old && onScreen(old)) b = { x: old.x, y: old.y, width: fit(old.width, lw, hw), height: fit(old.height, lh, hh) };
    else { const a = screen.getDisplayMatching(from).workArea; b.x = Math.max(a.x, Math.min(from.x + from.width - w, a.x + a.width - w)); b.y = Math.max(a.y, Math.min(from.y, a.y + a.height - h)); }
    win.setBounds(b); win.setMinimumSize(lw, lh); if (hw || hh) win.setMaximumSize(hw || 9999, hh || 9999);
  } else { win.setBounds(fullSize.bounds); win.setMinimumSize(780, 520); if (fullSize.max) win.maximize(); }
  win.setMaximizable(!mode);
  win.setAlwaysOnTop(mode === 'bar' || mode === 'card' || S().alwaysOnTop);
  try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: S().text, height: mode ? 32 : 40 }); } catch {}
  memo.set({ ...memo.data, mini: mode });
}
function lastBounds() {
  const b = memo.data.bounds;
  if (!S().rememberWindow || !b) return {};
  // A screen that is no longer plugged in would leave the window out of reach.
  const seen = screen.getAllDisplays().some(({ workArea: w }) => b.x + b.width > w.x + 80 && b.x < w.x + w.width - 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 60);
  return seen ? b : { width: b.width, height: b.height };
}
let boundsTimer, noted = '', awake = null;
async function songChanged(t) {
  const key = t ? t.id : ''; if (key === noted) return; noted = key;
  if (!t || !S().songNotify || (win.isVisible() && win.isFocused())) return;
  const art = t.path && isAudio(t.path) ? await cover(t.path, 320).catch(() => null) : null;
  if (key !== noted) return;
  const n = new Notification({ title: t.title, body: [t.artist, t.album].filter(Boolean).join(' · '), icon: art ? nativeImage.createFromPath(art) : icon(), silent: true });
  n.on('click', showWindow); n.show();
}
function trayMenu(title) {
  const go = (c) => () => send('remote', c), u = updates.updateState();
  tray?.setContextMenu(Menu.buildFromTemplate([
    ...(title ? [{ label: title.slice(0, 60).replaceAll('&', '&&'), enabled: false }, { type: 'separator' }] : []),
    { label: isPlaying ? T('Pause') : T('Play'), click: go('toggle') }, { label: T('Next'), click: go('next') }, { label: T('Previous'), click: go('prev') }, { type: 'separator' },
    { label: T('Open ToastiAudio'), click: showWindow }, { label: T('Settings'), click: () => { showWindow(); send('goto', 'settings'); } },
    u.step === 'ready' ? { label: T('Restart to update to {0}', u.version), click: () => calls.installUpdate() } : { label: T('Check for updates'), click: () => { showWindow(); send('goto', 'settings', { section: 'updates' }); try { updates.check(true); } catch {} } },
    { type: 'separator' }, { label: T('Quit'), click: () => { quitting = true; app.quit(); } },
  ]));
}
const folderSize = async (d) => { let n = 0; for (const e of await fsp.readdir(d, { withFileTypes: true }).catch(() => [])) n += e.isDirectory() ? await folderSize(path.join(d, e.name)) : (await fsp.stat(path.join(d, e.name)).catch(() => ({ size: 0 }))).size; return n; };

function applySystem(changed) {
  const s = S(), has = (k) => !changed || k in changed;
  if (changed && has('taskbarControls')) thumbs();
  if (changed && has('taskbarProgress') && !s.taskbarProgress) win.setProgressBar(-1);
  if (has('alwaysOnTop')) win.setAlwaysOnTop(s.alwaysOnTop);
  if (has('zoom')) win.webContents.setZoomFactor(s.zoom / 100);
  if ((has('startWithWindows') || has('startInTray')) && app.isPackaged) app.setLoginItemSettings({ openAtLogin: s.startWithWindows, args: s.startInTray ? ['--tray'] : [] });
  if (!changed || Object.keys(changed).some((k) => k === 'globalKeys' || k in GLOBAL_KEYS)) hotkeys();
  if (has('followWindows') && s.followWindows) { nativeTheme.themeSource = 'system'; send('night', nativeTheme.shouldUseDarkColors); }
  if (has('bg') || has('text') || has('followWindows')) {
    const n = parseInt(s.bg.slice(1), 16), light = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140;
    if (!s.followWindows) nativeTheme.themeSource = light ? 'light' : 'dark';
    win.setBackgroundColor(s.bg);
    try { win.setTitleBarOverlay({ color: '#00000000', symbolColor: s.text, height: mini ? 32 : 40 }); } catch {}
  }
}

const calls = {
  boot: () => ({ settings: S(), playlists: lists.data, tracks: library.data.tracks, queue: S().remember || S().rememberSong ? queue.data : null, weak, lowPower: lowPower(), version: app.getVersion(), ytPort, lean: memo.data.lean || 0, spotify: spotify.connected(), redirect: spotify.REDIRECT, scanning: !!scanning, night: nativeTheme.shouldUseDarkColors, soloist: soloist.soloistState(), web: web.webState(), resume: !!back?.playing, mini: S().rememberWindow ? memo.data.mini || '' : '', update: updates.updateState(), updatedFrom }),
  ready: () => { const f = toOpen; toOpen = []; if (f.length) openFiles(f); if (S().scanOnStart && S().folders.length) scan(); else lookup(); },
  set: async (patch) => {
    const c = cleanSettings(patch);
    delete c.ownExtensions; // these only come from the folder picker
    const was = S().spotifyPlayer;
    settings.data = { ...S(), ...c }; settings.save();
    applySystem(c);
    if (c.findAlbums) lookup();
    if ('likeSpotify' in c) likes.sync();
    if (S().spotifyPlayer !== was) syncPlayer();
    if ('performance' in c) send('power', lowPower());
    if ('remoteOn' in c || 'remotePort' in c) try { await syncRemote(); } catch (e) {
      settings.data.remoteOn = false; settings.save();
      throw new Error(e.code === 'EADDRINUSE' ? 'Another program is using that port. Pick a different one.' : e.message);
    }
    if ('uiLang' in c) { await speak(); trayMenu(nowTitle); thumbs(); }
    return c;
  },
  resetSettings: () => { settings.set({ ...structuredClone(DEFAULTS), uiLang: S().uiLang, breadAsked: true, folders: S().folders, spotifyClientId: S().spotifyClientId }); applySystem(); syncPlayer(); syncExtensions(); syncRemote(); send('power', lowPower()); return S(); },
  savePlaylists: (l) => { if (Array.isArray(l)) lists.set(l); },
  saveQueue: (q) => queue.set(q),
  heard: (t) => { if (S().history && t?.id) played.set([{ ...t, at: Date.now() }, ...played.data].slice(0, 1000)); },
  likes: () => likes.likesNow(),
  like: (tracks, on) => likes.like(Array.isArray(tracks) ? tracks.slice(0, 10000) : [], !!on),
  syncLikes: () => likes.sync(), lookLikes: () => likes.look(),
  history: () => { const m = new Map(library.data.tracks.map((t) => [t.id, t])); return played.data.map((t) => (m.has(t.id) ? { ...m.get(t.id), at: t.at } : t)); },
  setHistory: (l) => { if (Array.isArray(l)) played.set(l.slice(0, 1000)); },
  scan: () => scan(),
  lookAgain: () => { for (const t of library.data.tracks) delete t.looked; lookup(); },
  setDuration: (id, d) => { const t = library.data.tracks.find((x) => x.id === id); if (t && !t.duration && d > 0) { t.duration = d; library.save(); } },
  pickFolder: async () => trust((await dialog.showOpenDialog(win, { properties: ['openDirectory', 'multiSelections'] })).filePaths),
  pickFiles: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] }); return r.canceled ? null : expand(r.filePaths); },
  pickImage: async () => trust((await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'] }] })).filePaths)[0] || null,
  expand: (paths) => expand(paths),
  discover: () => new Promise((ok, no) => {
    const roots = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => l + ':\\').filter((r) => fs.existsSync(r)).flatMap((r) => (r === 'C:\\' ? [os.homedir()] : [r]));
    const w = new Worker(new URL('./scan-worker.js', import.meta.url), { workerData: { job: 'discover', roots } });
    w.on('message', (m) => { if (m.type === 'found') { ok(m.folders); w.terminate(); } else send('discover', m.dir); });
    w.on('error', no);
  }),
  exportPlaylist: async (name, tracks) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: name.replace(/[<>:"/\\|?*]/g, '_') + '.m3u8', filters: [{ name: 'Playlist', extensions: ['m3u8'] }] });
    if (!r.canceled) await fsp.writeFile(r.filePath, toM3u(tracks)); return !r.canceled;
  },
  exportTheme: async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'my theme.toasti.json', filters: [{ name: 'ToastiAudio theme', extensions: ['json'] }] });
    if (!r.canceled) await fsp.writeFile(r.filePath, JSON.stringify({ toastiTheme: 1, ...Object.fromEntries(LOOK_KEYS.map((k) => [k, S()[k]])) }, null, 2)); return !r.canceled;
  },
  importTheme: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'ToastiAudio theme', extensions: ['json'] }] });
    if (r.canceled) return null;
    let j; try { j = JSON.parse(await fsp.readFile(r.filePaths[0], 'utf8')); } catch { throw new Error('That file is not a ToastiAudio theme'); }
    if (!j.toastiTheme) throw new Error('That file is not a ToastiAudio theme');
    return cleanSettings(Object.fromEntries(LOOK_KEYS.filter((k) => k in j).map((k) => [k, j[k]])));
  },
  exportAll: async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: 'ToastiAudio backup.json', filters: [{ name: 'ToastiAudio backup', extensions: ['json'] }] });
    if (!r.canceled) await fsp.writeFile(r.filePath, JSON.stringify({ toastiBackup: 1, settings: { ...S(), spotifyClientId: '' }, playlists: lists.data, likes: liked.data.list })); return !r.canceled;
  },
  importAll: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'ToastiAudio backup', extensions: ['json'] }] });
    if (r.canceled) return null;
    let j; try { j = JSON.parse(await fsp.readFile(r.filePaths[0], 'utf8')); } catch {}
    if (!j?.toastiBackup) throw new Error('That file is not a ToastiAudio backup');
    const ok = (t) => t && typeof t.id === 'string' && typeof t.title === 'string' && (t.src === 'local' ? isAudio(t.path) && localOk(t.path) : t.src === 'url' ? /^https?:/.test(t.url) : ['yt', 'spotify'].includes(t.src));
    // A backup may come from someone else: it cannot open this PC up, stop updates or name another computer.
    const s = cleanSettings(j.settings);
    for (const k of ['remoteOn', 'remotePort', 'loopback', 'updates', 'startWithWindows', 'extensions', 'ownExtensions', ...(s.spotifyClientId ? [] : ['spotifyClientId'])]) delete s[k];
    if (s.bgImage && !localOk(s.bgImage)) delete s.bgImage;
    if (s.folders) s.folders = s.folders.filter((f) => localOk(f));
    return { settings: s, likes: (Array.isArray(j.likes) ? j.likes : []).filter(ok), playlists: (Array.isArray(j.playlists) ? j.playlists : []).filter((p) => typeof p?.id === 'string' && typeof p.name === 'string' && Array.isArray(p.tracks)).map((p) => ({ id: p.id, name: p.name, tracks: p.tracks.filter(ok) })) };
  },
  spImport: async () => { const r = await spotify.everything((n, of) => send('copying', { n, of })); return { ...importer.build(r.lists, library.data.tracks, found.data), refused: r.refused }; },
  fileImport: async (paths) => {
    if (!paths) { const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Spotify data', extensions: ['zip', 'json'] }] }); if (r.canceled) return null; paths = r.filePaths; }
    return { ...importer.build(await importer.readFiles(paths), library.data.tracks, found.data), refused: [] };
  },
  ytWarm: () => youtube.warm(),
  similar: async (t) => { const id = t.src === 'yt' && t.ref ? t.ref : await calls.ytFind({ id: t.id, title: t.title, artist: t.artist, duration: t.duration }); return id ? youtube.similar(id) : []; },
  ytFind: async (t) => {
    if (found.data[t.id] && !t.again) return found.data[t.id];
    const q = `${t.artist} ${t.title}`, songs = (await youtube.search(q, 'song')).tracks;
    const hit = importer.choose(t, songs, false) || importer.choose(t, [...songs, ...(await youtube.search(q, 'video')).tracks]);
    if (hit) { found.data[t.id] = hit.ref; found.save(); }
    return hit?.ref || null;
  },
  copy: (s) => clipboard.writeText(String(s).slice(0, 4000)),
  // One YouTube Music link for up to 50 songs. YouTube makes the list itself, so nobody has to sign in.
  ytMix: async (tracks) => {
    const ids = new Set(), all = tracks.slice(0, 50); let wrong = null, missing = 0;
    for (const [n, t] of all.entries()) {
      send('linking', { n, of: all.length });
      const w = t.src === 'yt' ? t : importer.build([{ name: 'x', songs: [t] }], [], found.data).lists[0].tracks[0];
      let ref = w.ref || found.data[w.id];
      if (!ref && !wrong) { try { ref = await calls.ytFind(w); } catch (e) { wrong = e; } await new Promise((r) => setTimeout(r, 700)); } // slowly, or YouTube blocks searches for a while
      if (/^[\w-]{11}$/.test(ref || '')) ids.add(ref); else missing++;
    }
    if (!ids.size) throw new Error(wrong ? 'YouTube is not answering searches right now. Try again later' : 'None of these songs are on YouTube Music');
    const r = await fetch('https://www.youtube.com/watch_videos?video_ids=' + [...ids].join(','), { redirect: 'manual' });
    const list = /[?&]list=([\w-]+)/.exec(r.headers.get('location') || '')?.[1];
    if (!list) throw new Error('YouTube did not make a link. Try again later');
    return { url: `https://music.youtube.com/watch?v=${[...ids][0]}&list=${list}`, missing };
  },
  checkUpdate: () => updates.check(true), getUpdate: () => updates.download(), installUpdate: () => {
    if (updates.updateState().step !== 'ready') return;
    memo.set({ ...memo.data, back: { at: Date.now(), playing: isPlaying, tray: !win.isVisible() } });
    quitting = true; updates.install();
  },
  // The window is out of sight, so Windows says it instead.
  updateNote: () => {
    const u = updates.updateState(); if (!Notification.isSupported() || !['ready', 'available'].includes(u.step)) return;
    note = new Notification({ title: u.step === 'ready' ? T('ToastiAudio {0} is ready', u.version) : T('ToastiAudio {0} is out.', u.version), body: u.step === 'ready' ? T('Click to open ToastiAudio and update. If you leave it, it updates when you close the app.') : T('Click to see it. You can turn these off in Settings, under Updates.'), icon: icon(), silent: true });
    note.on('click', showWindow); note.show();
  },
  syncExtensions: () => syncExtensions(),
  addExtension: async () => {
    const dir = (await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Choose an unpacked extension' })).filePaths[0]; if (!dir) return null;
    if (!onDrive(dir) || !isExtension(dir)) throw new Error('That folder is not an unpacked browser extension. It needs a manifest.json file.');
    settings.set({ ...S(), ownExtensions: [...new Set([...S().ownExtensions, dir])] }); return S().ownExtensions;
  },
  dropExtension: (dir) => { settings.set({ ...S(), ownExtensions: S().ownExtensions.filter((d) => d !== dir) }); return S().ownExtensions; },
  pauseKeys: (off) => hotkeys(!off),
  storage: () => folderSize(path.join(data, 'media-cache')),
  openData: () => shell.openPath(data),
  openNotice: async () => { const e = await shell.openPath(app.isPackaged ? path.join(path.dirname(process.execPath), 'NOTICE.txt') : path.join(app.getAppPath(), 'NOTICE.md')); if (e) throw new Error('The license file could not be opened'); },
  defaultApps: () => shell.openExternal('ms-settings:defaultapps?registeredAppUser=ToastiAudio'),
  screenOn: (on) => { if (on && awake === null) awake = powerSaveBlocker.start('prevent-display-sleep'); if (!on && awake !== null) { powerSaveBlocker.stop(awake); awake = null; } },
  reveal: (p) => { if (isAudio(p) && localOk(p)) shell.showItemInFolder(p); },
  openLink: (u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); },
  link, radio,
  artistSongs: async (from, names) => { names = [names].flat().map((n) => String(n).slice(0, 100)).filter(Boolean).slice(0, 5); return from === 'spotify' ? inside({ tracks: await spotify.artist(names) }).tracks : youtube.artist(names); },
  // The next results of a search, asked for as the list is scrolled.
  searchMore: async (from, q, at, order) => (from === 'yt' ? youtube.more(q) : from === 'spotify' ? inside(await spotify.more(q, +at || 10)) : radio(q, order, at)),
  ytSearch: (q, kind) => youtube.search(q, kind, true),
  ytNow: async () => (await yta()).now(), ytLists: async () => (await yta()).lists(), ytList: async (id) => (await yta()).open(String(id)),
  ytLogin: async (id, secret) => (await yta()).login(id, secret), ytLogout: async () => (await yta()).logout(),
  ytAddLink: async (url) => { const a = await yta(); await a.addLink(url); return a.now(); }, ytDropLink: async (id) => { const a = await yta(); a.dropLink(id); return a.now(); },
  spLogin: async () => { const r = await spotify.login(); likes.sync(); return r; }, spLogout: () => spotify.logout(), spSearch: async (q) => inside(await spotify.search(q)), spSwap: (t) => swap([t])[0], spLists: () => spotify.playlists(),
  spList: async (id) => inside(await spotify.playlist(id)), spPlay: (r, ms, instead) => { standIn = null; return instead ? playInstead(r, ms) : sp().play(r, ms); },
  // The same song on Spotify, for one YouTube Music does not have or will not play.
  spInstead: async (t) => { if (!spotify.connected()) return null; const f = t.spId && t.cover ? { ref: t.spId } : t.spId ? await spotify.single(t.spId) : await spotify.find(t); return f && { ref: f.ref, cover: f.cover || t.cover, coverBig: f.coverBig || t.coverBig }; },
  spPause: () => sp().pause(), spResume: () => sp().resume(),
  soloKey: (k) => soloist.setKey(String(k).trim()), soloStart: () => soloist.startSoloist(), webOpen: () => web.openWindow(), webStart: () => web.startWeb(),
  spSeek: (s) => sp().seek(s), spVolume: (v) => { if (S().spotifyPlayer !== 'here' || standIn) return sp().volume(v); },
  // Windows keeps this after the app closes, so the last one is remembered and put right next time.
  lean: async (b) => {
    const ok = await (await import('./balance.js')).setBalance(app.getAppMetrics().find((x) => x.serviceName === 'audio.mojom.AudioService')?.pid, b);
    if (ok) { memo.data.lean = b; memo.save(); } return ok;
  }, spState: () => sp().state(),
  lyrics: (t) => (S().lyrics === 'off' ? null : lyrics.getLyrics(t.path && !localOk(t.path) ? { ...t, path: '' } : t, S().lyrics, S().lyricsSave)),
  setLyrics: (t, text) => lyrics.setLyrics(t, text),
  pickLyrics: async (t) => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Lyrics', extensions: ['lrc', 'txt'] }] }); if (r.canceled) return false; await lyrics.setLyrics(t, await fsp.readFile(r.filePaths[0], 'utf8')); return true; },
  getCaptions: (t) => lyrics.getCaptions(t), setCaptions: (t, d) => lyrics.setCaptions(t, d),
  clearCache: () => clearCache(),
  remoteInfo: async () => {
    if (!remote.remoteRunning()) return null;
    const { default: QR } = await import('qrcode');
    return Promise.all(remote.addresses().slice(0, 3).map(async (ip) => ({ ip, url: remote.remoteUrl(ip), qr: await QR.toDataURL(remote.remoteUrl(ip), { margin: 2, width: 260 }) })));
  },
  remoteReset: async () => { pairing.set({ token: remote.newToken() }); await syncRemote(); },
  remoteState: (s) => { const forPhone = ({ id, title, artist, album, duration, cover, live, i }) => ({ id: publicId(id), title, artist, album, duration, cover, live, i }); remote.pushState({ ...s, track: s.track && forPhone(s.track), next: s.next.map(forPhone) }); },
  playing: (on, title, t) => { win.setTitle(title ? `${title} · ToastiAudio` : 'ToastiAudio'); tray?.setToolTip((title || 'ToastiAudio').slice(0, 120)); thumbs(on); nowTitle = title; trayMenu(title); if (on) songChanged(t); },
  progress: (p, paused) => { if (S().taskbarProgress) win.setProgressBar(p > 0 && p <= 1 ? p : -1, { mode: paused ? 'paused' : 'normal' }); },
  mini: (mode) => setMini(mode),
  miniShown: () => { clearTimeout(miniTimer); win.setOpacity(1); },
  fullscreen: () => win.setFullScreen(!win.isFullScreen()),
  restart: () => { quitting = true; app.relaunch(); app.quit(); },
};

async function openFiles(paths) { const r = await expand(paths).catch(() => null); if (r) send('open', r); }
const fromArgs = (argv) => argv.slice(1).filter((a) => !a.startsWith('-') && (isAudio(a) || isPlaylist(a)) && fs.existsSync(a));

let note, thumbIcons, isPlaying = false, nowTitle = '';
function thumbs(on = isPlaying) {
  isPlaying = on;
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
  if (!S().taskbarControls) return win.setThumbarButtons([]);
  thumbIcons ||= Object.fromEntries(['prev', 'play', 'pause', 'next'].map((n) => [n, nativeImage.createFromPath(path.join(ROOT, 'build', n + '.png'))]));
  return win.setThumbarButtons([[T('Previous'), 'prev', 'prev'], [on ? T('Pause') : T('Play'), on ? 'pause' : 'play', 'toggle'], [T('Next'), 'next', 'next']].map(([tooltip, i, c]) => ({ tooltip, icon: thumbIcons[i], click: () => send('remote', c) })));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240, height: 800, ...lastBounds(), minWidth: 780, minHeight: 520, show: false, icon: icon(), backgroundColor: S().bg, title: 'ToastiAudio',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: S().text, height: 40 },
    webPreferences: { preload: path.join(here, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: true, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    if (S().rememberWindow && memo.data.mini) { const max = memo.data.max; setMini(memo.data.mini); fullSize.max = max; clearTimeout(miniTimer); win.setOpacity(1); }
    if (process.argv.includes('--tray') || back?.tray) return;
    if (!mini && S().rememberWindow && memo.data.max) win.maximize();
    process.env.TOASTI_DATA ? win.showInactive() : win.show();
  });
  const later = () => { clearTimeout(boundsTimer); boundsTimer = setTimeout(() => { if (!win.isDestroyed()) keepBounds(); }, 500); };
  win.on('focus', () => likes.look());
  win.on('resize', later); win.on('move', later);
  win.on('minimize', () => { if (S().minimizeToTray && tray) toTray(); });
  win.on('close', (e) => { if (!quitting && S().closeToTray) {
    e.preventDefault(); toTray();
  } });
  win.on('show', () => thumbs()); // Windows forgets taskbar buttons while the window is hidden
  win.webContents.on('did-finish-load', () => applySystem());
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (_e, i) => { if (!app.isPackaged && i.key === 'F12' && i.type === 'keyDown') win.webContents.toggleDevTools(); });
  win.loadURL('toasti://app/index.html');
}

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', wasm: 'application/wasm', json: 'application/json', woff2: 'font/woff2' };
app.on('second-instance', (_e, argv) => { if (win && !win.isDestroyed()) showWindow(); const f = fromArgs(argv); if (f.length) openFiles(f); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { quitting = true; for (const f of files) try { f.flush(); } catch {} });
app.on('will-quit', () => { globalShortcut.unregisterAll(); soloist.stopSoloist(); web.killWeb(); });

let updatedFrom = null, back = null; // back: what was going on before an update restarted the app
app.whenReady().then(async () => {
  if (memo.data.back) { const { back: b, ...rest } = memo.data; if (Date.now() - b.at < 10 * 60e3) back = b; memo.set(rest); }
  if (memo.data.version !== app.getVersion()) { updatedFrom = memo.data.version || null; memo.set({ ...memo.data, version: app.getVersion() }); }
  await speak();
  initMedia(path.join(data, 'media-cache'), () => S().cacheMB, (file) => library.data.tracks.find((t) => t.path === file));
  await lyrics.initLyrics(path.join(data, 'lyrics'));
  spotify.initSpotify(secrets, () => S().spotifyClientId.trim(), () => send('spotify', false));
  soloist.initSoloist(path.join(data, 'soloist'), (s) => send('soloist', s), () => (S().muted ? 0 : S().volume));
  if (S().spotifyPlayer === 'solo') soloist.startSoloist().catch(() => {});
  web.initWeb(path.join(data, 'spotify-web'), (s) => send('web', s), () => (S().muted ? 0 : S().volume), () => S().ownExtensions, app.isPackaged ? '' : process.env.TOASTI_SPOTIFY_PAGE);
  likes.initLikes(liked, spotify, () => S().likeSpotify, (state, list) => { send('likeState', state); if (list) send('likes', list); });
  toOpen = fromArgs(process.argv);

  const ui = path.join(ROOT, 'dist-ui');
  protocol.handle('toasti', async (req) => {
    const url = new URL(req.url);
    if (url.hostname !== 'app') return new Response(null, { status: 404 });
    try {
      if (url.pathname.startsWith('/media/')) return await handleMedia(url, req);
      const file = path.join(ui, path.normalize(decodeURIComponent(url.pathname)));
      if (!file.startsWith(ui + path.sep)) return new Response(null, { status: 403 });
      return new Response(await fsp.readFile(file), { headers: { 'Content-Type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'" } });
    } catch (e) { return new Response(String(e?.message || e), { status: e?.code === 'ENOENT' ? 404 : 500 }); }
  });

  // YouTube's player needs a normal web page around it, so one is served on this PC only.
  const page = await fsp.readFile(path.join(here, 'yt.html'));
  const s = http.createServer((q, r) => (q.url === '/yt' ? r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page) : r.writeHead(404).end()));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  ytPort = s.address().port;

  // YouTube asks desktop apps to name themselves with their app id in the Referer.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/embed/*'] }, (d, cb) => cb({ requestHeaders: { ...d.requestHeaders, Referer: 'https://io.toasti.audio/' } }));

  const allow = new Set(['media', 'display-capture', 'local-fonts', 'speaker-selection', 'fullscreen', 'background-sync']);
  const mine = (u) => { try { return new URL(u).protocol === 'toasti:'; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(allow.has(perm) && (mine(d.requestingUrl) || perm === 'fullscreen')));
  session.defaultSession.setPermissionCheckHandler((_wc, perm, origin) => allow.has(perm) && mine(origin));
  session.defaultSession.setDisplayMediaRequestHandler(async (r, cb) => {
    if (!S().loopback) return cb({});
    const [screen] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
    cb({ video: screen, audio: 'loopback' });
  });

  ipcMain.handle('call', async (e, name, args) => {
    if (e.sender !== win?.webContents || !e.senderFrame || e.senderFrame.parent || !mine(e.senderFrame.url) || !Object.hasOwn(calls, name)) return { error: 'Not allowed' };
    try { return { value: await calls[name](...args) }; } catch (err) { return { error: err?.message || String(err) }; }
  });

  initExtensions(session.defaultSession, path.join(data, 'extensions'), () => ({ ids: S().extensions, own: S().ownExtensions }));
  if (S().extensions.length || S().ownExtensions.length) syncExtensions().then(freshenExtensions).catch(() => {});
  createWindow();
  tray = new Tray(icon().resize({ width: 16, height: 16, quality: 'best' }));
  tray.setToolTip('ToastiAudio');
  tray.on('click', () => (win.isVisible() && !win.isMinimized() ? toTray() : showWindow()));
  tray.on('middle-click', () => { if (S().trayMiddle !== 'none') act(S().trayMiddle); });
  nativeTheme.on('updated', () => { if (S().followWindows) send('night', nativeTheme.shouldUseDarkColors); });
  trayMenu();
  updates.initUpdates(() => S().updates, (u) => { send('update', u); trayMenu(nowTitle); });
  syncRemote().catch(() => {});
});
