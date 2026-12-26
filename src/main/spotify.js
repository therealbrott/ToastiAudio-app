import http from 'node:http';
import { byArtist } from '../shared/artists.js';
import { songKey } from '../shared/mix.js';
import { randomBytes, createHash } from 'node:crypto';
import { net, safeStorage, shell } from 'electron';
import { choose } from './importer.js';

// Spotify Connect: ToastiAudio tells the Spotify app what to play. Audio stays inside Spotify.
const PORT = 43879;
export const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative user-library-read user-library-modify user-read-private';
let store, clientId, signedOut, session = null, refreshing = null, blockedUntil = 0, blockedWhy = '';

export function initSpotify(file, getClientId, onSignedOut) {
  store = file; clientId = getClientId; signedOut = onSignedOut;
  try { if (store.data.t) session = JSON.parse(safeStorage.decryptString(Buffer.from(store.data.t, 'base64'))); } catch { session = null; }
}
function keep(s) {
  session = s;
  store.set(s && safeStorage.isEncryptionAvailable() ? { t: safeStorage.encryptString(JSON.stringify(s)).toString('base64') } : {});
}
async function token(body) {
  const r = await net.fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId(), ...body }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant' && body.refresh_token) { keep(null); signedOut(); throw new Error('Your Spotify sign-in has run out. Connect again in Settings.'); }
    throw new Error(j.error_description || 'Spotify sign-in failed');
  }
  keep({ access: j.access_token, refresh: j.refresh_token || session?.refresh, exp: Date.now() + (j.expires_in - 60) * 1000, scope: j.scope || session?.scope || '' });
}

let pending = null;
export function login() {
  if (!/^[0-9a-f]{32}$/i.test(clientId())) throw new Error('Paste a Spotify Client ID first. It is 32 letters and numbers.');
  pending?.();
  return new Promise((resolve, reject) => {
    const verifier = randomBytes(48).toString('base64url'), state = randomBytes(16).toString('hex');
    const finish = (e) => { clearTimeout(timer); server.close(); pending = null; e ? reject(e) : resolve(true); };
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, REDIRECT);
      if (u.pathname !== '/callback') return res.writeHead(404).end();
      const say = (t) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(`<body style="font:20px system-ui;background:#1a1817;color:#f3eee8;display:grid;place-items:center;height:90vh">${t}</body>`);
      if (u.searchParams.get('state') !== state) return say('This sign-in link has expired. Try again from ToastiAudio.');
      if (u.searchParams.get('error')) { say('Sign-in cancelled. You can close this tab.'); return finish(new Error('Spotify sign-in was cancelled')); }
      try {
        await token({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: REDIRECT, code_verifier: verifier });
        say('Spotify is connected. You can close this tab.'); finish();
      } catch (e) { say('Spotify did not accept the sign-in. Go back to ToastiAudio.'); finish(e); }
    });
    const timer = setTimeout(() => finish(new Error('Spotify sign-in timed out')), 5 * 60e3);
    pending = () => finish(new Error('Sign-in restarted'));
    server.on('error', () => finish(new Error(`Port ${PORT} is busy, so Spotify cannot answer. Close other music tools and try again.`)));
    server.listen(PORT, '127.0.0.1', () => shell.openExternal('https://accounts.spotify.com/authorize?' + new URLSearchParams({
      client_id: clientId(), response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, state, show_dialog: 'true',
      code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    })));
  });
}
export const logout = () => keep(null);
export const connected = () => !!session && !!clientId();

async function api(method, route, body, tries = 0) {
  if (!session) throw new Error('Connect Spotify in Settings first');
  if (Date.now() < blockedUntil) throw new Error(blockedWhy);
  if (Date.now() > session.exp) await (refreshing ||= token({ grant_type: 'refresh_token', refresh_token: session.refresh }).finally(() => { refreshing = null; }));
  const r = await net.fetch('https://api.spotify.com/v1' + route, {
    method, headers: { Authorization: `Bearer ${session.access}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204 || r.status === 202) return null;
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch {}
  if (r.ok) return j;
  if (r.status === 401 && tries === 0) { session.exp = 0; return api(method, route, body, 1); }
  if (r.status === 429) {
    const wait = +(r.headers.get('retry-after') || 1);
    if (j?.error?.reason !== 'QUOTA_EXCEEDED' && wait <= 5 && tries < 3) { await new Promise((s) => setTimeout(s, wait * 1000)); return api(method, route, body, tries + 1); }
    blockedUntil = Date.now() + wait * 1000;
    blockedWhy = `Spotify is limiting requests. Try again in ${wait > 90 ? Math.ceil(wait / 60) + ' minutes' : wait + ' seconds'}.`;
    throw new Error(blockedWhy);
  }
  if (j?.error?.reason === 'PREMIUM_REQUIRED') throw new Error('Spotify only lets Premium accounts be controlled by other apps');
  if (r.status === 403) throw new Error(`Spotify refused this${j?.error?.message || txt ? `: "${(j?.error?.message || txt).trim().slice(0, 160)}"` : ''}. The account that made the Spotify app needs Premium, and anyone else must be added under User Management.`);
  const err = new Error(j?.error?.message || `Spotify answered ${r.status}`); err.status = r.status; throw err;
}

const track = (t) => t?.id && t.type !== 'episode' && !t.is_local ? {
  id: 'sp:' + t.id, src: 'spotify', ref: t.id, title: t.name, artist: t.artists.map((a) => a.name).join(', '), album: t.album?.name || '',
  duration: t.duration_ms / 1000, cover: t.album?.images?.at(-2)?.url || t.album?.images?.[0]?.url || '', coverBig: t.album?.images?.[0]?.url || '',
} : null;

export async function search(q) {
  const r = await api('GET', '/search?' + new URLSearchParams({ q, type: 'track,playlist', limit: '10' }));
  return { tracks: (r.tracks?.items || []).map(track).filter(Boolean), lists: (r.playlists?.items || []).filter(Boolean).map(list), more: !!r.tracks?.next };
}
// Spotify gives ten at a time, so this asks for two pages at once. It stops at a thousand.
export async function more(q, at) {
  const page = (o) => (o >= 1000 ? null : api('GET', '/search?' + new URLSearchParams({ q, type: 'track', limit: '10', offset: String(o) })));
  const l = (await Promise.all([page(at), page(at + 10)])).filter(Boolean);
  return { tracks: l.flatMap((r) => r.tracks?.items || []).map(track).filter(Boolean), next: at + 20, more: l.length === 2 && !!l[1].tracks?.next };
}
const list = (p) => ({ id: p.id, src: 'spotify', name: p.name, by: p.owner?.display_name || '', cover: p.images?.[0]?.url || '' });
export async function playlists() {
  const out = [{ id: 'liked', src: 'spotify', name: 'Liked Songs', by: 'You', cover: '' }];
  for (let o = 0; o < 500; o += 50) {
    const r = await api('GET', `/me/playlists?limit=50&offset=${o}`);
    out.push(...r.items.filter(Boolean).map(list));
    if (!r.next) break;
  }
  return out;
}
export async function playlist(id) {
  if (id !== 'liked' && !/^\w+$/.test(id)) throw new Error('That is not a Spotify playlist link');
  const out = [];
  let name = 'Liked Songs';
  if (id !== 'liked') name = (await api('GET', `/playlists/${id}`)).name;
  for (let o = 0; o < 5000; o += 50) {
    const r = await api('GET', id === 'liked' ? `/me/tracks?limit=50&offset=${o}` : `/playlists/${id}/items?limit=50&offset=${o}`);
    out.push(...r.items.map((x) => track(x.item || x.track)).filter(Boolean));
    if (!r.next) break;
  }
  return { name, tracks: out };
}
// Everything the connected account can read, for copying into ToastiAudio.
export async function everything(onProgress) {
  const all = await playlists(), out = [], refused = [];
  for (const [i, l] of all.entries()) {
    onProgress(i, all.length);
    try { const p = await playlist(l.id); if (p.tracks.length) out.push({ key: 'sp:' + l.id, name: l.name, songs: p.tracks }); }
    catch (e) { if (blockedUntil > Date.now() || !out.length && i > 2) throw e; refused.push(l.name); }
  }
  return { lists: out, refused };
}
export async function album(id) {
  const a = await api('GET', `/albums/${id}`);
  return { name: a.name, tracks: a.tracks.items.map((t) => track({ ...t, album: a })).filter(Boolean) };
}
// Liking songs needs a permission that sign-ins from before 0.2.4 did not ask for.
export const canLike = () => !!session?.scope?.includes('user-library-modify');
export const like = (ids, on) => api(on ? 'PUT' : 'DELETE', '/me/library?uris=' + encodeURIComponent(ids.map((x) => 'spotify:track:' + x).join(',')));
export async function liked(offset) {
  const r = await api('GET', `/me/tracks?limit=50&offset=${offset}`);
  return { total: r.total, more: !!r.next, tracks: r.items.map((x) => { const t = track(x.item || x.track); return t && { ...t, at: Date.parse(x.added_at) || 0 }; }).filter(Boolean) };
}
export const find = async (t) => choose(t, (await api('GET', '/search?' + new URLSearchParams({ q: `${t.title} ${t.artist}`.slice(0, 200), type: 'track', limit: '10' }))).tracks.items.map(track).filter(Boolean));
// Spotify gives ten songs at a time, so this stops at fifty.
export async function artist(names) {
  const out = new Map(), mine = byArtist(names);
  for (const n of names.slice(0, 2)) {
    for (let o = 0; o < 50; o += 10) {
      const items = (await api('GET', '/search?' + new URLSearchParams({ q: `artist:"${n.replace(/"/g, '')}"`, type: 'track', limit: '10', offset: String(o) }))).tracks?.items || [];
      const l = items.map(track).filter((t) => t && mine(t)); for (const t of l) if (!out.has(songKey(t))) out.set(songKey(t), t);
      if (items.length < 10 || !l.length) break;
    }
    if (out.size) break;
  }
  return [...out.values()];
}
export const single = async (id) => track(await api('GET', `/tracks/${id}`));

let known = null;
async function device() {
  if (known) return known;
  const choose = async () => {
    const d = ((await api('GET', '/me/player/devices'))?.devices || []).filter((x) => !x.is_restricted);
    return d.find((x) => x.is_active) || d.find((x) => x.type === 'Computer') || d[0];
  };
  let d = await choose();
  if (d) return (known = d.id);
  await shell.openExternal('spotify:').catch(() => {});
  for (let i = 0; i < 16 && !d; i++) { await new Promise((r) => setTimeout(r, 750)); d = await choose(); }
  if (!d) throw new Error('Open the Spotify app on this PC or your phone, then press play again');
  return (known = d.id);
}
// Is the Spotify app already open somewhere? Nothing is opened to find out.
export const open = async () => !!((await api('GET', '/me/player/devices'))?.devices || []).find((x) => !x.is_restricted);
export async function play(ref, ms = 0) {
  const go = async () => api('PUT', '/me/player/play?device_id=' + encodeURIComponent(await device()), { uris: ['spotify:track:' + ref], position_ms: Math.round(ms) });
  // The remembered device may have been closed since.
  try { await go(); } catch (e) { if (e.status !== 404 || !known) throw e; known = null; await go(); }
}
export const pause = () => api('PUT', '/me/player/pause').catch((e) => { if (e.status !== 404) throw e; });
export const resume = () => api('PUT', '/me/player/play');
export const seek = (s) => api('PUT', '/me/player/seek?position_ms=' + Math.round(s * 1000));
export const volume = (v) => api('PUT', '/me/player/volume?volume_percent=' + Math.round(v * 100)).catch(() => {});
export async function state() {
  const s = await api('GET', '/me/player');
  return s ? { playing: s.is_playing, time: (s.progress_ms || 0) / 1000, ref: s.item?.id || null, from: s.item?.linked_from?.id || null } : { playing: false, time: 0, ref: null };
}
