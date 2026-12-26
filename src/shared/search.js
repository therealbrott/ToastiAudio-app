import { bones, chat } from './artists.js';

// Search that forgives spelling: accents, Arabic vowel marks, أ or ا, ة or ه, ى or ي, and Arabic digits.
// It also finds names across alphabets, so عمرو دياب finds Amr Diab and the other way round.
// Swapped letters, missing spaces and typos are only tried when a careful search finds nothing.
const SWAP = { ة: 'ه', ى: 'ي', ی: 'ي', ک: 'ك', گ: 'ج', چ: 'ج', پ: 'ب', ڤ: 'ف', ڨ: 'ج', ݣ: 'ك', ڭ: 'ك', ٱ: 'ا', ء: '', ـ: '' };
export const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[ةىیکگچپڤڨݣڭٱءـ]/g, (c) => SWAP[c]).replace(/ا{2,}/g, 'ا').replace(/[٠-٩۰-۹]/g, (d) => d.charCodeAt(0) & 15).replace(/['’`\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
const ARABIC = /[\u0621-\u064a]/;
// Letters that sound alike and get swapped in writing, and letters held down: حبيبيييي.
const LIKE = { ظ: 'ض', ذ: 'د', ز: 'د', ث: 'س', ص: 'س', ط: 'ت', ق: 'ك', غ: 'ج' };
const like = (s) => s.replace(/[ظذزثصطقغ]/g, (c) => LIKE[c]).replace(/(.)\1+/g, '$1');
const FIRST = { ا: /^[aeiou]/, ع: /^[aeiou]/, و: /^[wouv]/, ي: /^[yie]/, ه: /^h/, ح: /^h/ };
const one = (w, ar, sound = w) => ({ w, ar, b: bones(ar ? sound : sound.replace(/([a-z])\1+/g, '$1')) });
// A word with the ways it may be meant: with or without "the", Abdel or Abd, Michael with a K.
function word(w) {
  if (ARABIC.test(w)) { const l = [one(w, true)]; if (/^ال.{3}/.test(w)) l.push(one(w.slice(2), true)); if (/..ه$/.test(w)) l.push(one(w.slice(0, -1) + 'ت', true)); return l; } // أزمة is Azma or Azmet
  w = chat(w.replace(/^3(?=[a-z])/, 'a').replace(/^7(?=[a-z])/, 'h').replace(/^5(?=[a-z])|(?<=[a-z])5(?=[a-z])/g, 'kh').replace(/^6(?=[a-z])|(?<=[a-z])6(?=[a-z])/g, 't')); const l = [one(w, false, w.replace(/ck/g, 'k'))];
  if (/ch/.test(w)) l.push(one(w, false, w.replace(/ch/g, 'k')));
  if (/^abd[eu]l/.test(w)) l.push(one('abd', false), ...(w.length > 7 ? [one(w.slice(5), false)] : []));
  return l;
}
const cut = (s) => (s.match(/[\p{L}\p{N}]+/gu) || []).flatMap(word);

// How many slips turn a into b, or into the start of b. Two neighbours swapped is one slip.
function slips(a, b, most) {
  if (b.length < a.length - most) return 9;
  let p2 = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) {
      n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n[j] = Math.min(n[j], p2[j - 2] + 1);
    }
    p2 = p; p = n;
  }
  return Math.min(...p.slice(Math.max(0, a.length - most)));
}
const allowed = (w) => (w.length < 4 ? 0 : w.length < 8 ? 1 : 2);

// q is the word typed, t a word in the other alphabet.
function sounds(q, t, level) {
  if (q.b.length < 2) return vowels(q, t);
  const near = level > 1 && q.b.length > 3 && slips(q.b, t.b, 1) < 2;
  if (!near && !t.b.startsWith(q.b)) return false;
  const [ar, la] = q.ar ? [q.w, t.w] : [t.w, q.w];
  if (!(FIRST[ar[0]] || /^[^aeiou]/).test(la)) return false;
  if (q.b.length > 2) return true;
  return t.b === q.b && long(ar, la);
}
// With few consonants the long vowels must fit too.
const long = (ar, la) => { const mid = ar.slice(1, -1); return (!mid.includes('و') || /[ouw]/.test(la)) && (!mid.includes('ي') || /[iye]/.test(la)) && (!mid.includes('ا') || /[ae]/.test(la)); };
// Short words such as ازاي and Ezzay have one consonant, so every sound has to line up.
const vowels = (q, t) => { const [ar, la] = q.ar ? [q.w, t.w] : [t.w, q.w]; return q.b.length === 1 && t.b === q.b && ar.length > 3 && la.length > 3 && (FIRST[ar[0]] || /^[^aeiou]/).test(la) && /[aeiouy]$/.test(la) === /[اويه]$/.test(ar) && long(ar, la); };

const kept = new WeakMap();
// finder('text', level)(raw, owner): does raw hold every word? The prepared text is kept with its owner, so typing stays quick.
export function finder(q, level = 0) {
  const text = fold(q).replace(/[؟،؛]/g, ' ').trim(), need = text.split(/\s+/).filter(Boolean).map((w) => ({ w, ar: ARABIC.test(w), the: /^(el|al)$/.test(w), tries: cut(w) })), solid = like(text.replace(/\s+/g, ''));
  return (raw, owner) => {
    let k = owner && kept.get(owner);
    if (k?.raw !== raw) { k = { raw, text: fold(raw) }; k.ar = ARABIC.test(k.text); k.la = /[a-z]/.test(k.text); if (owner) kept.set(owner, k); }
    if (level && ARABIC.test(solid) && k.ar && solid.length > 4 && (k.solid ||= ' ' + k.text.split(/\s+/).map(like).map((_, i, l) => like(l.slice(i, i + 6).join(''))).join(' ')).includes(' ' + solid)) return true;
    return need.every(({ w, ar, the, tries }) => k.text.includes(w) || (the && k.ar && /(^|\s)ال/.test(k.text))
      || tries.some((x) => {
        if ((x.ar ? k.la : k.ar) && (k.words ||= cut(k.text)).some((t) => t.ar !== x.ar && sounds(x, t, level))) return true;
        if (!level || (ar ? !k.ar : !k.la)) return false;
        const a = like(x.w), n = level > 1 ? allowed(a) : 0;
        return (k.words ||= cut(k.text)).some((t) => t.ar === ar && (n ? slips(a, like(t.w), n) <= n : a.length > 2 && like(t.w).startsWith(a)));
      }));
  };
}
// Typed with the keyboard still in the other language: hgslhx is السماء.
const EN = "qwertyuiop[]asdfghjkl;'zxcvnm,./`", AR = 'ضصثقفغعهخحجدشسيبلاتنمكطئءؤرىةوزظذ', SAME_KEY = new Map([...EN].flatMap((c, i) => [[c, AR[i]], [AR[i], c]]));
const otherKeys = (q) => (ARABIC.test(q) ? q.replace(/لا/g, 'b') : q.toLowerCase().replace(/b/g, 'لا')).replace(/./gu, (c) => (/[لا]/.test(c) && !ARABIC.test(q) ? c : SAME_KEY.get(c) || c));
const song = (t) => `${t.title}\n${t.artist}\n${t.album || ''}`;
// The songs that fit, or the nearest ones when nothing does.
export function search(list, q, text = song) {
  let hits = [];
  for (let level = 0; level < 3 && !hits.length; level++) { const f = finder(q, level); hits = list.filter((t) => f(text(t), t)); }
  if (!hits.length && q.trim().length > 3) { const f = finder(otherKeys(q)); hits = list.filter((t) => f(text(t), t)); }
  return hits;
}
// Are these two titles the same one, spelled differently or in the other alphabet? Azmet Mogtama3 and أزمة مجتمع are.
const digits = (s) => (fold(s).match(/(?<![\p{L}\p{N}])\d+(?![\p{L}\p{N}])/gu) || []).join(' ');
export const alike = (a, b) => !!a && !!b && digits(a) === digits(b) && finder(a, 2)(b) && finder(b, 2)(a);
