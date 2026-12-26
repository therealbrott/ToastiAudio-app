// The English text is the key. Another language is only loaded when it is chosen, so English costs nothing.
let words = $state.raw(null);
export const lang = { get rtl() { return !!words; } };
export async function speak(code) {
  words = code === 'ar' ? (await import('../../shared/ar.js')).default : null;
  document.documentElement.lang = words ? 'ar' : 'en'; document.documentElement.dir = words ? 'rtl' : 'ltr';
}
// tr('Added to {0}', name). Names keep their own direction inside Arabic text.
export const tr = (s, ...a) => {
  const t = words?.[s] ?? words?.['~'].reduce((x, [from, to]) => x.replace(from, to), s ?? '') ?? s;
  return a.length ? t.replace(/\{(\d)\}/g, (_, i) => (words && typeof a[i] === 'string' ? `\u2068${a[i]}\u2069` : a[i])) : t;
};
const plural = new Intl.PluralRules('ar');
// many(3, 'song') is "3 songs". Arabic has its own word for one, two, a few and many.
export const many = (n, one, more = one + 's') => {
  const w = words?.['#' + one], shown = n.toLocaleString(words ? 'en' : undefined);
  if (!w) return `${shown} ${n === 1 ? one : more}`;
  const [single, two, few, lots] = w, k = plural.select(n);
  return k === 'one' ? single : k === 'two' ? two : `${shown} ${k === 'few' ? few : k === 'many' ? lots : w[4] || lots}`;
};
