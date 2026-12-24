import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isAudio } from './formats.js';
import { readTrack } from './tags.js';

const SKIP = /^(\$recycle\.bin|system volume information|windows|programdata|appdata|node_modules|\.git|program files.*|recovery|perflogs|msocache|\$.*)$/i;

async function* walk(dir) {
  let list;
  try { list = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    if (e.isDirectory()) { if (!SKIP.test(e.name)) yield* walk(path.join(dir, e.name)); }
    else if (e.isFile() && isAudio(e.name)) yield path.join(dir, e.name);
  }
}

async function scan({ folders, minSeconds, known }) {
  const reachable = [];
  for (const f of folders) try { await fs.access(f); reachable.push(f); } catch {}
  const seen = new Set(), skipped = [];
  let batch = [], done = 0;
  const send = () => { if (batch.length) parentPort.postMessage({ type: 'batch', tracks: batch, done }); batch = []; };
  const files = (async function* () { for (const f of reachable) yield* walk(f); })();
  const work = async () => {
    for (;;) {
      const { value: file, done: end } = await files.next();
      if (end) return;
      if (seen.has(file)) continue;
      seen.add(file);
      done++;
      try {
        const st = await fs.stat(file);
        const k = known[file];
        if (k && k[0] === Math.round(st.mtimeMs)) {
          const short = k[1] && k[1] < minSeconds;
          if (short) seen.delete(file);
          if (short || k[2]) continue; // k[2]: already in the library
        }
        const t = await readTrack(file, st);
        if (t.duration && t.duration < minSeconds) { seen.delete(file); skipped.push([file, t.mtime, t.duration]); continue; }
        batch.push(t);
        if (batch.length >= 60) send();
      } catch { seen.delete(file); }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  send();
  parentPort.postMessage({ type: 'done', reachable, seen: [...seen], skipped });
}

// Finds folders that look like music (files over 1 MB), leaving out games and system folders.
async function discover({ roots }) {
  const hits = new Map();
  let checked = 0;
  const visit = async (dir, depth) => {
    if (depth > 9) return;
    let list;
    try { list = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    if (++checked % 500 === 0) parentPort.postMessage({ type: 'progress', dir });
    const subs = [], audio = [];
    for (const e of list) {
      if (e.isDirectory()) { if (!SKIP.test(e.name) && !e.name.startsWith('.')) subs.push(path.join(dir, e.name)); }
      else if (e.isFile() && isAudio(e.name)) audio.push(e.name);
    }
    let big = 0;
    if (audio.length) {
      const sizes = await Promise.all(audio.slice(0, 1500).map((n) => fs.stat(path.join(dir, n)).then((s) => s.size, () => 0)));
      big = sizes.filter((s) => s > 1e6).length;
    }
    if (big >= 3) hits.set(dir, big);
    for (let i = 0; i < subs.length; i += 8) await Promise.all(subs.slice(i, i + 8).map((s) => visit(s, depth + 1)));
  };
  for (const r of roots) await visit(r, 0);
  // Three or more sibling folders with music become one entry for their parent.
  const byParent = new Map();
  for (const d of hits.keys()) { const p = path.dirname(d); byParent.set(p, [...(byParent.get(p) || []), d]); }
  for (const [p, kids] of byParent) {
    if (kids.length < 3 || path.parse(p).root === p) continue;
    hits.set(p, (hits.get(p) || 0) + kids.reduce((n, k) => n + hits.get(k), 0));
  }
  const dirs = [...hits.keys()].sort((a, b) => a.length - b.length);
  const out = [];
  for (const d of dirs) if (!out.some((o) => d.startsWith(o.path + path.sep))) {
    out.push({ path: d, count: hits.get(d), game: /game|steam|epic|assets|sound ?effects|sfx|backup|phone calls|recordings/i.test(d) });
  }
  out.sort((a, b) => a.game - b.game || b.count - a.count);
  parentPort.postMessage({ type: 'found', folders: out.slice(0, 80) });
}

(workerData.job === 'discover' ? discover : scan)(workerData);
