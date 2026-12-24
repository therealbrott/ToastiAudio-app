export const call = window.toasti.call;
export const clock = (s) => {
  if (!s || !Number.isFinite(s)) return '';
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
// The shortcut a key press stands for, such as Ctrl+Alt+K. Letters follow the keyboard layout, or the key's place when the layout has other letters.
const CODES = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', NumpadAdd: 'Numadd', NumpadSubtract: 'Numsub', NumpadMultiply: 'Nummult', NumpadDivide: 'Numdiv', NumpadDecimal: 'Numdec' };
const SAME = new Set(['Space', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Backquote']);
export function comboOf(e) {
  const k = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : /^Key([A-Z])$/.exec(e.code)?.[1] || /^Digit(\d)$/.exec(e.code)?.[1] || (/^Numpad\d$/.test(e.code) ? 'Num' + e.code.at(-1) : /^F\d+$/.test(e.code) || SAME.has(e.code) ? e.code : CODES[e.code]);
  return k ? [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super', k].filter(Boolean).join('+') : '';
}
const SHOWN = { Super: 'Win', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Numadd: 'Num +', Numsub: 'Num -', Nummult: 'Num *', Numdiv: 'Num /', Numdec: 'Num .', PageUp: 'Page Up', PageDown: 'Page Down' };
export const showCombo = (c) => c.split('+').map((k) => SHOWN[k] || k.replace(/^Num(?=\d)/, 'Num ')).join(' + ');
export const spell = (s) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} hr ${m} min` : `${m} min`; };
export const many = (n, one, more = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : more}`;
export const art = (t, size = 96) => (!t ? '' : t.src === 'local' ? !t.hasArt && !t.artUrl ? '' : `/media/cover?s=${size}&p=${encodeURIComponent(t.path)}${t.artUrl ? '&w=1' : ''}` : (size > 200 && t.coverBig) || t.cover || '');
export const fits = (rule, t) => rule === 'all' || !t || (rule === 'art' ? !!art(t) : rule === 'noart' ? !art(t) : rule === 'files' ? t.src === 'local' : t.src === 'url');
export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const match = (q) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return (t) => { const s = `${t.title}\n${t.artist}\n${t.album || ''}`.toLowerCase(); return w.every((x) => s.includes(x)); }; };
export const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const inkOn = (bg) => (contrast(bg, '#111111') >= contrast(bg, '#ffffff') ? '#111111' : '#ffffff');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };

// The most vivid colour in a picture, nudged until it reads against the panel.
export async function accentFrom(url, panel, text) {
  const src = /^https:/.test(url) ? '/media/stream?u=' + encodeURIComponent(url) : url;
  const bmp = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: 24, resizeHeight: 24 });
  const c = new OffscreenCanvas(24, 24).getContext('2d'); c.drawImage(bmp, 0, 0); bmp.close();
  const d = c.getImageData(0, 0, 24, 24).data;
  let best = null, score = 0.12;
  for (let i = 0; i < d.length; i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    const s = mx ? ((mx - mn) / mx) * (mx / 255) : 0;
    if (s > score) { score = s; best = '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); }
  }
  for (let i = 0; best && i < 12 && contrast(best, panel) < 4; i++) best = mix(best, text, 0.12);
  return best;
}
