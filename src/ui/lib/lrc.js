// "[mm:ss.xx] words" to [{ t, text }], sorted. Plain text becomes untimed lines.
export function parseLrc(text) {
  const offset = (+(/^\s*\[offset:\s*([+-]?\d+)\]/im.exec(text)?.[1] || 0)) / 1000;
  const timed = [], plain = [];
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g)];
    const line = raw.replace(/\[[^\]]*\]/g, (m) => (/^\[(\d{1,3}:\d{2}|[a-z]+:)/i.test(m) ? '' : m)).replace(/<\d{1,3}:\d{2}[.:]?\d*>/g, '').trim();
    if (stamps.length) for (const s of stamps) timed.push({ t: Math.max(0, +s[1] * 60 + +s[2].replace(':', '.') - offset), text: line });
    else if (line || !/^\s*\[/.test(raw)) plain.push({ t: null, text: line });
  }
  return timed.length ? timed.sort((a, b) => a.t - b.t) : plain;
}
export function lineAt(lines, time) {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].t <= time) { at = m; lo = m + 1; } else hi = m - 1; }
  return at;
}
