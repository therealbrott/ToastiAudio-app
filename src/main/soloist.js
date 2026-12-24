// Spotify Soloist: Spotify's own player without a window. It is fetched from Spotify, never shipped with ToastiAudio,
// and each person uses their own key and Premium account.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { unzip } from './importer.js';

const FROM = 'https://soloist-builds.spotifycdn.com/soloist_release_windows_x86_64.zip';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let dir, tell, level, child, ws, starting, stopping = false;
let step = { step: 'off' }, now = {}, mine = null;
const at = (...p) => path.join(dir, ...p), exe = () => at('soloist.exe'), keyed = () => fs.existsSync(at('key-saved'));
const say = (s, message) => { step = { step: s, message }; tell(step); };
export const soloistState = () => step;

export function initSoloist(folder, onStep, volumeNow) { dir = folder; tell = onStep; level = volumeNow; }

const signedBySpotify = (file) => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '$s=Get-AuthenticodeSignature -LiteralPath $env:TOASTI_CHECK; "$($s.Status)|$($s.SignerCertificate.Subject)"'], { env: { ...process.env, TOASTI_CHECK: file }, windowsHide: true, timeout: 30e3 }, (e, out) => ok(!e && /^Valid\|.*\bO=Spotify AB\b/.test(out.trim()))));
async function fetchIt() {
  say('getting');
  const r = await fetch(FROM, { signal: AbortSignal.timeout(180e3) }); if (!r.ok) throw new Error('Spotify\'s download did not answer. Try again later.');
  const file = unzip(Buffer.from(await r.arrayBuffer()), /soloist\.exe$/).get('soloist.exe'); if (!file) throw new Error('Spotify\'s download has changed. Update ToastiAudio.');
  await fsp.mkdir(dir, { recursive: true }); await fsp.writeFile(at('new.exe'), file);
  if (!await signedBySpotify(at('new.exe'))) { await fsp.rm(at('new.exe'), { force: true }); throw new Error('The download was not signed by Spotify, so it was removed.'); }
  await fsp.rename(at('new.exe'), exe());
}

// The key goes straight to Spotify's program, which stores it. ToastiAudio keeps no copy.
export async function setKey(key) {
  if (!/^[\x21-\x7e]{1,4096}$/.test(key || '')) throw new Error('That does not look like a key');
  stopSoloist();
  try {
    if (!fs.existsSync(exe())) await fetchIt();
    await wait(400);
    await new Promise((ok, no) => { const p = execFile(exe(), ['setup-api-key', '--data-dir', at('data')], { windowsHide: true, timeout: 20e3 }, (e) => (e ? no(new Error('Spotify\'s player did not take the key')) : ok())); p.stdin.on('error', () => {}); p.stdin.end(key + '\n'); });
    await fsp.writeFile(at('key-saved'), '');
  } catch (e) { say('error', e.message); throw e; }
  await startSoloist();
}

const send = (command, extra) => { if (ws?.readyState !== 1) throw new Error('Spotify\'s player is not running'); ws.send(JSON.stringify({ type: 'command', command, ...extra })); };
function heard(m) {
  if (m.type === 'auth_state') { now.in = m.logged_in; say(m.logged_in ? 'ready' : 'pair'); }
  if (m.type === 'error') now.error = m.message;
  if (m.type === 'playback_state') { now.status = m.status; now.uri = m.item?.uri || ''; now.pos = m.position; }
  if (m.type === 'track_changed') now.uri = m.item?.uri || '';
  if (m.type === 'playback_changed') now.status = m.status;
  if (m.type === 'position_sync') now.pos = m.position;
  if (!mine || !now.uri) return;
  // Spotify may play a regional twin of the song, so the first one it reports after our request counts as ours.
  if (mine.fresh) { if (now.uri !== mine.before || now.uri === mine.asked) { mine.uri = now.uri; mine.fresh = false; } }
  else if (now.uri !== mine.uri && !mine.over) { mine.over = true; try { send('pause'); } catch {} } // it moved on to something of its own
}
async function connect() {
  const port = +(await fsp.readFile(at('data', 'ws.port'), 'utf8').catch(() => 0)); if (!port) return false;
  const s = new WebSocket(`ws://127.0.0.1:${port}`);
  now = {}; mine = null;
  s.onmessage = (e) => { try { heard(JSON.parse(e.data)); } catch {} };
  const ok = await new Promise((r) => { s.onopen = () => r(true); s.onerror = () => r(false); setTimeout(() => r(false), 2500); });
  if (!ok) return false;
  ws = s;
  s.onclose = () => { if (ws === s) { ws = null; if (!stopping) say('off'); } };
  return true;
}
export function startSoloist() {
  if (ws) return Promise.resolve();
  return (starting ||= (async () => {
    stopping = false;
    if (!keyed()) return say('key');
    if (!fs.existsSync(exe())) await fetchIt();
    if (await connect()) return; // still running from before
    for (let tries = 0; tries < 2; tries++) {
      let code = null, ended = false;
      await fsp.rm(at('data', 'ws.port'), { force: true });
      child = spawn(exe(), ['-n', 'ToastiAudio', '--ws', '127.0.0.1:0', '--data-dir', at('data'), '--cache-dir', at('cache'), '--cache-size', '500', '--initial-volume', String(Math.round(level() * 100)), '--integrator-name', 'ToastiAudio'], { windowsHide: true, stdio: 'ignore' });
      child.on('error', () => { ended = true; }); child.on('exit', (c) => { code = c; ended = true; });
      for (let i = 0; i < 40 && !ended; i++) { await wait(250); if (await connect()) return; }
      child.kill();
      if (code !== 10) break;
      await fetchIt(); // builds stop working after 90 days
    }
    throw new Error('Spotify\'s player did not start');
  })().catch((e) => { say('error', e.message); throw e; }).finally(() => { starting = null; }));
}
export function stopSoloist() {
  stopping = true; const s = ws; ws = null; s?.close();
  if (child) child.kill(); else if (s) try { process.kill(+fs.readFileSync(at('data', 'soloist.pid'), 'utf8')); } catch {}
  child = null; mine = null; if (dir) say('off');
}

const till = async (ok, ms) => { for (let t = 0; t < ms; t += 100) { if (ok()) return true; await wait(100); } return false; };
export async function play(ref, ms = 0) {
  await startSoloist();
  if (!keyed()) throw new Error('Add your Spotify player key in Settings, Streaming');
  await till(() => now.in !== undefined, 3000);
  if (!now.in) throw new Error('Pick ToastiAudio as the device in Spotify on your phone once, then press play again');
  const uri = 'spotify:track:' + ref; now.error = '';
  mine = { ref, asked: uri, before: now.uri, uri: '', fresh: true };
  const m = mine; send('play', { uri });
  if (!await till(() => m !== mine || now.error || (!m.fresh && now.status === 'playing'), 12000)) throw new Error('Spotify did not start the song');
  if (now.error) throw new Error('Spotify could not play it: ' + now.error);
  if (ms > 0 && m === mine) send('seek', { position_ms: Math.round(ms) });
}
export const pause = async () => { if (ws) send('pause'); };
export const resume = async () => { await startSoloist(); send('play'); };
export const seek = async (s) => send('seek', { position_ms: Math.round(s * 1000) });
export const volume = async (v) => { if (ws && now.in) send('set_volume', { volume: Math.round(v * 100) }); };
export async function state() {
  const p = now.pos, time = p ? (p.position_ms + (Date.now() - p.timestamp_ms) * p.speed) / 1000 : 0;
  return { playing: now.status === 'playing' || now.status === 'buffering', time: Math.max(0, time), ref: mine && !mine.over ? mine.ref : null, from: null };
}
