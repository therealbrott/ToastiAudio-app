// Browser extensions for the YouTube player. Each comes from its maker's own GitHub release when first switched on.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

const ALL = {
  sponsorblock: { repo: 'ajayyy/SponsorBlock', asset: (n) => n === 'ChromeExtension.zip' },
};
const WEEK = 7 * 864e5, MAX = 80e6;
let root, ses, wanted;
const folder = (id) => path.join(root, id), next = (id) => folder(id) + '.next', tag = (id) => folder(id) + '.tag';
const has = (d) => fs.existsSync(path.join(d, 'manifest.json'));

export function initExtensions(session, dir, want) {
  ses = session.extensions; root = dir; wanted = want;
  for (const id in ALL) try { if (has(next(id))) install(id); } catch {}
}
function install(id) { fs.rmSync(folder(id), { recursive: true, force: true }); fs.renameSync(next(id), folder(id)); }

function unzip(buf, to) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('the download is not a zip file');
  const files = []; let p = buf.readUInt32LE(e + 16), total = 0;
  for (let i = buf.readUInt16LE(e + 10); i > 0; i--) {
    const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), full = buf.readUInt32LE(p + 24), n = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + n);
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    if (name.endsWith('/')) continue;
    if ((total += full) > MAX * 4) throw new Error('the download is too big');
    const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(start, start + size);
    files.push([name, how === 8 ? () => inflateRawSync(raw, { maxOutputLength: full || 1 }) : () => raw]);
  }
  // Some archives wrap everything in one folder.
  const main = files.map(([n]) => n).filter((n) => /(^|\/)manifest\.json$/.test(n)).sort((a, b) => a.length - b.length)[0];
  if (!main) throw new Error('the download is not an extension');
  const base = main.slice(0, -'manifest.json'.length);
  for (const [name, read] of files) {
    if (!name.startsWith(base)) continue;
    const f = path.join(to, name.slice(base.length));
    if (!f.startsWith(to + path.sep)) throw new Error('the download has unsafe file names');
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, read());
  }
}

async function download(id, onlyNew) {
  const { repo, asset } = ALL[id], opt = { headers: { 'User-Agent': 'ToastiAudio' }, signal: AbortSignal.timeout(180e3) };
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, opt); if (!r.ok) throw new Error('its download page did not answer. Try again later');
  const rel = await r.json(), a = rel.assets.find((x) => asset(x.name));
  if (!a) throw new Error('its maker has no download right now');
  if (onlyNew && await fsp.readFile(tag(id), 'utf8').catch(() => '') === rel.tag_name) return void await fsp.utimes(tag(id), new Date(), new Date());
  if (!a.browser_download_url.toLowerCase().startsWith(`https://github.com/${repo}/releases/download/`.toLowerCase()) || a.size > MAX) throw new Error('the download is not on its maker\'s page');
  const data = Buffer.from(await (await fetch(a.browser_download_url, opt)).arrayBuffer());
  if ('sha256:' + createHash('sha256').update(data).digest('hex') !== a.digest) throw new Error('the download did not match its checksum');
  fs.rmSync(next(id), { recursive: true, force: true });
  unzip(data, next(id));
  await fsp.writeFile(tag(id), rel.tag_name);
}

// Loads what is switched on and unloads the rest. Returns what went wrong, by extension.
let busy = Promise.resolve();
export const syncExtensions = () => (busy = busy.catch(() => {}).then(async () => {
  const { ids, own } = wanted(), errors = {}, keep = new Map([...ids.filter((x) => ALL[x]).map((x) => [folder(x), x]), ...own.map((x) => [x, x])]);
  const on = ses.getAllExtensions();
  for (const x of on) if (![...keep.keys()].some((d) => path.resolve(d) === path.resolve(x.path))) ses.removeExtension(x.id);
  for (const [dir, id] of keep) {
    if (on.some((x) => path.resolve(x.path) === path.resolve(dir))) continue;
    try {
      if (ALL[id] && !has(dir)) { await download(id); install(id); }
      await ses.loadExtension(dir);
    } catch (e) { errors[id] = e.message; }
  }
  return errors;
}));
// Newer versions are fetched at most weekly and go in the next time ToastiAudio opens.
export async function freshenExtensions() {
  for (const id of wanted().ids) if (ALL[id] && has(folder(id))) try { if (Date.now() - ((await fsp.stat(tag(id)).catch(() => null))?.mtimeMs || 0) > WEEK) await download(id, true); } catch {}
}
export const isExtension = has;
