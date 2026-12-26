// Spotify's own web player, run by the Edge or Chrome already on this PC, with no window. It works with free accounts.
// It has its own browser profile, so the person signs in and adds browser extensions there once, in a normal window.
// ToastiAudio talks to it over a private pipe, never an open port.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const IDLE = 4 * 60e3; // it holds a lot of memory, so it closes after a while without music
let dir, tell, level, exts, home = 'https://open.spotify.com';
let step = { step: 'off' }, proc, page, windowed, starting, idle, mine = null, last = null;
let pending = new Map(), n = 0;
const say = (s, message) => { step = { step: s, message }; tell(step); };
export const webState = () => step;
export const signedOut = () => step.step === 'signin' || !fs.existsSync(dir); // known without opening anything
export function initWeb(folder, onStep, volumeNow, extensions, testHome) { dir = folder; tell = onStep; level = volumeNow; exts = extensions; if (testHome) home = testHome; }

function browser() {
  const { 'ProgramFiles(x86)': x86, ProgramFiles: pf, LOCALAPPDATA: local } = process.env;
  const at = [[x86, 'Microsoft/Edge/Application/msedge.exe'], [pf, 'Microsoft/Edge/Application/msedge.exe'], [pf, 'Google/Chrome/Application/chrome.exe'], [x86, 'Google/Chrome/Application/chrome.exe'], [local, 'Google/Chrome/Application/chrome.exe']];
  const f = at.filter(([d]) => d).map(([d, f]) => path.join(d, f)).find((f) => fs.existsSync(f));
  if (!f) throw new Error('This needs Microsoft Edge or Google Chrome on the PC');
  return f;
}
const shared = () => ['--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--disable-features=HardwareMediaKeyHandling'];

const send = (method, params = {}, sessionId = page) => new Promise((ok, no) => {
  if (!proc) return no(new Error('Spotify\'s web player is not running'));
  const id = ++n, t = setTimeout(() => { pending.delete(id); no(new Error('Spotify\'s web player did not answer')); }, 15000);
  pending.set(id, (m) => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result); });
  proc.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
});
async function run(fn, ...args) {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error('Spotify\'s web page has changed');
  return r.result.value;
}

// These run inside Spotify's page. They use its buttons the way a person would.
const inPage = {
  who: () => (document.querySelector('[data-testid="user-widget-link"]') ? 'in' : document.querySelector('[data-testid="login-button"]') ? 'out' : ''),
  look: () => {
    const q = (s) => document.querySelector(s), bar = q('[data-testid="playback-progressbar"] input'), m = navigator.mediaSession.metadata;
    const name = q('[data-testid="context-item-info-title"]')?.textContent || m?.title || '', who = q('[data-testid="context-item-info-artist"]')?.textContent || m?.artist || '';
    return { name: name.trim(), who: who.trim(), at: +bar?.value || 0, of: +bar?.max || 0, sound: (window.__els || []).some((e) => !e.paused && !e.ended) };
  },
  go: async (id) => {
    const here = '/track/' + id, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!location.pathname.endsWith(here)) { history.pushState({}, '', here); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }
    for (let i = 0; i < 60; i++) {
      await sleep(150);
      const link = document.querySelector('link[rel="canonical"], meta[property="og:url"]'), b = document.querySelector('[data-testid="track-page"] [data-testid="action-bar"] [data-testid="play-button"], [data-testid="action-bar"] [data-testid="play-button"]');
      const title = document.querySelector('[data-testid="entityTitle"]')?.textContent.trim();
      if (!b || !title || (window.__last && window.__last.id !== id && window.__last.button === b && window.__last.title === title && i < 20)) continue;
      window.__last = { id, button: b, title };
      const playing = (window.__els || []).some((e) => !e.paused), now = document.querySelector('[data-testid="context-item-info-title"]')?.textContent.trim();
      if (!(playing && now === title)) b.click();
      return title;
    }
    return '';
  },
  toggle: (want) => { if ((window.__els || []).some((e) => !e.paused && !e.ended) !== want) document.querySelector('[data-testid="control-button-playpause"]')?.click(); },
  slide: (where, v) => {
    const e = document.querySelector(`[data-testid="${where}"] input`); if (!e) return false;
    e.step = 'any';
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v));
    for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true }));
    return true;
  },
};
// The page keeps its audio element to itself, so this notes it as it is made. It is only read, to tell playing from paused.
const NOTE = '(() => { const l = (window.__els = []), p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function (...a) { if (!l.includes(this)) l.push(this); return p.apply(this, a); }; })()';

function forget(p) { if (proc === p) { proc = null; page = null; windowed = false; mine = null; pending.forEach((f) => f({ error: { message: 'Spotify\'s web player closed' } })); pending = new Map(); } }
export function startWeb() {
  if (windowed) return Promise.reject(new Error('Close the Spotify window first'));
  if (proc && page) return Promise.resolve();
  return (starting ||= (async () => {
    say('starting');
    const p = proc = spawn(browser(), ['--headless=new', '--remote-debugging-pipe', '--autoplay-policy=no-user-gesture-required', '--window-size=1200,800', ...(exts().length ? ['--enable-unsafe-extension-debugging'] : []), ...shared(), 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    p.on('error', () => forget(p)); p.on('exit', () => { const was = proc === p; forget(p); if (was && step.step === 'ready') say('off'); });
    p.stdio[3].on('error', () => {});
    let buf = ''; p.stdio[4].setEncoding('utf8');
    p.stdio[4].on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\0')) >= 0) { let m; try { m = JSON.parse(buf.slice(0, i)); } catch {} buf = buf.slice(i + 1); if (m?.id && pending.has(m.id)) { const f = pending.get(m.id); pending.delete(m.id); f(m); } } });
    let t; for (let i = 0; i < 40 && !t; i++) { t = (await send('Target.getTargets', {}, null)).targetInfos.find((x) => x.type === 'page'); if (!t) await wait(200); }
    if (!t) throw new Error('Spotify\'s web player did not open');
    for (const x of exts()) await send('Extensions.loadUnpacked', { path: x }, null).catch(() => {});
    page = (await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, null)).sessionId;
    await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: NOTE });
    await send('Page.navigate', { url: home + '/' });
    let who = ''; for (let i = 0; i < 60 && !who; i++) { await wait(300); who = await run(inPage.who).catch(() => ''); }
    if (who !== 'in') { stopWeb(); say(who ? 'signin' : 'error', 'Spotify\'s page did not load'); throw new Error(who ? 'Sign in to Spotify\'s web player in Settings, Streaming' : 'Spotify\'s page did not load'); }
    say('ready'); rest();
  })().catch((e) => { if (['starting', 'ready'].includes(step.step)) { stopWeb(); say('error', e.message); } throw e; }).finally(() => { starting = null; }));
}
export function stopWeb() { clearTimeout(idle); const p = proc; if (!p) return; if (!windowed) send('Browser.close', {}, null).catch(() => {}); forget(p); setTimeout(() => { if (p.exitCode === null) p.kill(); }, 1500); if (step.step !== 'signin') say('off'); }
export function killWeb() { proc?.kill(); }
function rest() { clearTimeout(idle); idle = setTimeout(stopWeb, IDLE); }

// A normal browser window with the same profile, for signing in and adding extensions. Nothing is attached to it.
export async function openWindow() {
  if (windowed) return;
  await starting?.catch(() => {}); if (proc) { stopWeb(); await wait(1800); }
  const p = proc = spawn(browser(), [...shared(), home + '/'], { stdio: 'ignore' }); windowed = true; say('window');
  p.on('error', () => { forget(p); say('error', 'The browser did not open'); });
  p.on('exit', () => { if (proc !== p) return; forget(p); say('off'); wait(800).then(startWeb).catch(() => {}); });
}

export async function play(ref, ms = 0) {
  if (!/^\w+$/.test(ref)) throw new Error('That is not a Spotify song');
  await startWeb(); clearTimeout(idle);
  const m = mine = { ref, title: '', seen: false, over: false }; last = { ref, at: ms / 1000 };
  m.title = await run(inPage.go, ref);
  if (!m.title) { mine = null; throw new Error('Spotify\'s web player could not open the song'); }
  volume(level()).catch(() => {});
  for (let i = 0; i < 60; i++) {
    if (m !== mine) return;
    const s = await run(inPage.look);
    // An advert can come first. That counts as started, and the song follows it.
    if (s.sound) { if (s.name === m.title) m.seen = true; const at = s.at / (s.of > 7200 ? 1000 : 1); if (m.seen && Math.abs(at - ms / 1000) > 3) await seek(ms / 1000); return; }
    await wait(250);
  }
  mine = null; run(inPage.toggle, false).catch(() => {}); throw new Error('Spotify\'s web player did not start the song');
}
export async function pause() { if (!page) return; const s = await state().catch(() => null); if (s?.ref && last) last.at = s.time; await run(inPage.toggle, false); rest(); }
export async function resume() { if (page && mine) { clearTimeout(idle); return run(inPage.toggle, true); } if (last) return play(last.ref, last.at * 1000); }
export async function seek(s) { const v = await run(inPage.look); if (v.of) await run(inPage.slide, 'playback-progressbar', Math.round(v.of > 7200 ? s * 1000 : s)); }
export async function volume(v) { if (page) await run(inPage.slide, 'volume-bar', v); }
export async function state() {
  if (!page || !mine) return { playing: false, time: 0, ref: null };
  const m = mine, s = await run(inPage.look), here = s.name === m.title;
  if (here) m.seen = true;
  else if (m.seen && s.name && !m.over) { m.over = true; run(inPage.toggle, false).catch(() => {}); rest(); } // it went on to something of its own
  return { playing: s.sound, time: here ? s.at / (s.of > 7200 ? 1000 : 1) : 0, ref: m.over ? null : m.ref, from: null, ad: !here && !m.seen };
}
