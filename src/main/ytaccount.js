import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { net, safeStorage, shell } from 'electron';
import { make, playlist } from './youtube.js';

// YouTube Music playlists, by link or from the person's own account. Only loaded when one of those settings is on.
// Signing in uses Google's official way with the person's own key, and can only read.
let store, signedOut, session = null, refreshing = null, pending = null;
let at = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', api: 'https://www.googleapis.com/youtube/v3' };

export function initAccount(file, onSignedOut, test) {
  store = file; signedOut = onSignedOut; if (test) at = { auth: test + '/auth', token: test + '/token', revoke: test + '/revoke', api: test + '/api' };
  try { if (store.data.t) session = JSON.parse(safeStorage.decryptString(Buffer.from(store.data.t, 'base64'))); } catch { session = null; }
}
function keep(s) {
  session = s; const { t, ...rest } = store.data;
  store.set(s && safeStorage.isEncryptionAvailable() ? { ...rest, t: safeStorage.encryptString(JSON.stringify(s)).toString('base64') } : rest);
}
const post = (url, body) => net.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
async function token(key, body) {
  const r = await post(at.token, { client_id: key.id, client_secret: key.secret, ...body }), j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant' && body.refresh_token) { keep(null); signedOut(); throw new Error('Your Google sign-in has run out. Sign in again in Settings'); }
    if (j.error === 'invalid_client') throw new Error('Google does not know that client ID and secret. Copy both again');
    throw new Error(j.error_description || 'Google sign-in failed');
  }
  keep({ ...key, access: j.access_token, refresh: j.refresh_token || session?.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 });
}

export function login(id, secret) {
  const key = { id: String(id).trim(), secret: String(secret).trim() };
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(key.id)) throw new Error('A Google client ID ends in .apps.googleusercontent.com');
  if (!key.secret) throw new Error('Paste the client secret too');
  pending?.();
  return new Promise((resolve, reject) => {
    const verifier = randomBytes(48).toString('base64url'), state = randomBytes(16).toString('hex'); let back = '';
    const finish = (e) => { clearTimeout(timer); server.close(); pending = null; e ? reject(e) : resolve(true); };
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/') return res.writeHead(404).end();
      const say = (t) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(`<body style="font:20px system-ui;background:#1a1817;color:#f3eee8;display:grid;place-items:center;height:90vh">${t}</body>`);
      if (u.searchParams.get('state') !== state) return say('This sign-in link has expired. Try again from ToastiAudio.');
      if (u.searchParams.get('error')) { say('Sign-in cancelled. You can close this tab.'); return finish(new Error('Google sign-in was cancelled')); }
      try {
        await token(key, { grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: back, code_verifier: verifier });
        say('YouTube Music is connected. You can close this tab.'); finish();
      } catch (e) { say('Google did not accept the sign-in. Go back to ToastiAudio.'); finish(e); }
    });
    const timer = setTimeout(() => finish(new Error('Google sign-in timed out')), 5 * 60e3);
    pending = () => finish(new Error('Sign-in restarted'));
    server.on('error', (e) => finish(e));
    server.listen(0, '127.0.0.1', () => {
      back = `http://127.0.0.1:${server.address().port}`;
      shell.openExternal(at.auth + '?' + new URLSearchParams({
        client_id: key.id, response_type: 'code', redirect_uri: back, scope: 'https://www.googleapis.com/auth/youtube.readonly', state,
        access_type: 'offline', prompt: 'consent', code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      }));
    });
  });
}
export function logout() {
  const old = session; keep(null);
  if (old) post(at.revoke, { token: old.refresh || old.access }).catch(() => {}); // Google forgets the permission too
}

async function api(route, params, again = false) {
  if (!session) throw new Error('Sign in to YouTube Music in Settings first');
  if (Date.now() > session.exp) await (refreshing ||= token({ id: session.id, secret: session.secret }, { grant_type: 'refresh_token', refresh_token: session.refresh }).finally(() => { refreshing = null; }));
  const r = await net.fetch(`${at.api}/${route}?` + new URLSearchParams({ maxResults: '50', ...params }), { headers: { Authorization: 'Bearer ' + session.access } });
  const j = await r.json().catch(() => ({})); if (r.ok) return j;
  if (r.status === 401 && !again) { session.exp = 0; return api(route, params, true); }
  const why = j.error?.errors?.[0]?.reason || '';
  if (/accessNotConfigured|SERVICE_DISABLED/.test(why)) throw new Error('Turn on "YouTube Data API v3" in your Google project first, then wait a few minutes');
  if (/quota|rateLimit/i.test(why)) throw new Error("Your Google key has used up today's free requests. It works again tomorrow");
  if (r.status === 404) throw new Error('YouTube could not find that playlist');
  throw new Error(j.error?.message?.replace(/<[^>]+>/g, '') || `YouTube answered ${r.status}`);
}
async function pages(route, params, most) {
  const out = []; let page = '';
  do { const j = await api(route, { ...params, ...(page ? { pageToken: page } : {}) }); out.push(...(j.items || [])); page = j.nextPageToken; } while (page && out.length < most);
  return out;
}
const secs = (s) => { const [, d, h, m, x] = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || '') || []; return (+d || 0) * 86400 + (+h || 0) * 3600 + (+m || 0) * 60 + (+x || 0); };

const links = () => (Array.isArray(store.data.links) ? store.data.links : []);
export const now = () => ({ connected: !!session, links: links(), lists: [] });
export async function lists() {
  const mine = (await pages('playlists', { part: 'snippet', mine: 'true' }, 500)).map((p) => ({ id: p.id, name: p.snippet.title }));
  return [{ id: 'likes', name: 'Liked music' }, ...mine];
}
export async function open(id) {
  if (!/^[\w-]+$/.test(id)) throw new Error('That is not a YouTube playlist');
  if (links().some((l) => l.id === id)) return playlist(id);
  if (id === 'likes') { // 10 is YouTube's music category
    const v = await pages('videos', { part: 'snippet,contentDetails', myRating: 'like' }, 1000);
    return { tracks: v.filter((x) => x.snippet.categoryId === '10').map((x) => make(x.id, x.snippet.title, x.snippet.channelTitle, secs(x.contentDetails.duration))) };
  }
  const items = (await pages('playlistItems', { part: 'snippet', playlistId: id }, 5000)).map((x) => x.snippet).filter((s) => s.videoOwnerChannelTitle); // deleted and private videos have no owner
  const long = new Map(), ids = [...new Set(items.map((s) => s.resourceId.videoId))];
  for (let i = 0; i < ids.length; i += 50) for (const v of (await api('videos', { part: 'contentDetails', id: ids.slice(i, i + 50).join(',') })).items || []) long.set(v.id, secs(v.contentDetails.duration));
  return { tracks: items.map((s) => make(s.resourceId.videoId, s.title, s.videoOwnerChannelTitle, long.get(s.resourceId.videoId))) };
}
export async function addLink(url) {
  let u; try { u = new URL(String(url).trim()); } catch { throw new Error('That does not look like a link'); }
  const id = u.searchParams.get('list');
  if (!/^(www\.|m\.|music\.)?youtube\.com$|^youtu\.be$/.test(u.hostname) || !/^[\w-]+$/.test(id || '')) throw new Error('Paste the link of a YouTube Music playlist');
  if (/^RD|^(LL|LM|WL)$/.test(id)) throw new Error('That one only exists in your account, so a link cannot open it');
  if (links().some((l) => l.id === id)) throw new Error('That playlist is already added');
  const p = await playlist(id).catch(() => { throw new Error('YouTube would not open that playlist. Check that it is Public or Unlisted'); });
  store.set({ ...store.data, links: [...links(), { id, name: p.name }] });
}
export const dropLink = (id) => store.set({ ...store.data, links: links().filter((l) => l.id !== id) });
