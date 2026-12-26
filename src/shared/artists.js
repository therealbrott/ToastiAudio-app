import { plain } from './mix.js';

// Finds artists written in more than one way: George or Georges Wassouf, جورج وسوف, Shafi2a or Shafi'a.
// It only joins what it is fairly sure of, since showing one artist twice is better than mixing two people.
const ARABIC = /[\u0621-\u064a]/, LATIN = /[a-z]/;
// Chat spelling uses digits for Arabic letters: 2 is a stop, 3 is ع, 7 is ح.
export const chat = (s) => s.replace(/(?<=[a-z])[237](?=[a-z])/g, (d) => ({ 2: '', 3: 'a', 7: 'h' })[d]);
// Same sound, different spelling: Mohammed and Mohamed, Mounir and Munir.
const sound = (s) => (ARABIC.test(s) ? s.replace(/[أإآٱا]+/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ـ/g, '') : chat(s).replace(/([a-z])\1+/g, (m, c) => (/[eo]/.test(c) ? m : c)).replace(/oo|ou/g, 'u').replace(/ee/g, 'i'));
const LETTERS = { ب: 'b', ت: 't', ث: 't', ج: 'j', خ: 'x', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: '$', ص: 's', ض: 'd', ط: 't', ظ: 'z', غ: 'j', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n' };
// Only the consonants, which survive a change of alphabet.
export const bones = (s) => (ARABIC.test(s) ? [...s].map((c) => LETTERS[c] || '').join('')
  : s.replace(/x/g, 'ks').replace(/sh|ch/g, '$').replace(/kh/g, 'x').replace(/gh/g, 'j').replace(/[aeiouwyh\s\d]/g, '').replace(/g/g, 'j').replace(/[cq]/g, 'k').replace(/p/g, 'b').replace(/v/g, 'f'));

// Takes every artist name and gives back name -> key, the same key for the same artist.
export function artistKeys(names, join = true) {
  const keys = new Map(), up = new Map();
  for (const n of names) { const k = (join && sound(plain(n))) || n.toLowerCase(); keys.set(n, k); up.set(k, k); }
  if (!join) return keys;
  const top = (k) => { while (up.get(k) !== k) k = up.get(k); return k; }, link = (a, b) => up.set(top(a), top(b));
  const all = [...up.keys()], latin = all.filter((k) => LATIN.test(k) && !ARABIC.test(k)), arabic = all.filter((k) => ARABIC.test(k) && !LATIN.test(k));
  // One extra letter inside a long full name. An added a or e at the end of a word is often another person: Daniel and Daniela.
  for (const k of latin) {
    if (k.length < 12 || !k.includes(' ')) continue;
    for (let i = 1; i < k.length; i++) {
      if (k[i] === ' ' || k[i - 1] === ' ' || (/[ae]/.test(k[i]) && (i === k.length - 1 || k[i + 1] === ' '))) continue;
      const less = k.slice(0, i) + k.slice(i + 1);
      if (up.has(less)) link(k, less);
    }
  }
  // The same name in Arabic and Latin letters, only when there is one candidate on each side.
  const by = new Map(), put = (k, side) => { const b = bones(k); if (b.length < 4) return; if (!by.has(b)) by.set(b, { l: new Set(), a: new Set() }); by.get(b)[side].add(top(k)); };
  for (const k of latin) put(k, 'l'); for (const k of arabic) put(k, 'a');
  for (const { l, a } of by.values()) if (l.size === 1 && a.size === 1) link([...l][0], [...a][0]);
  for (const [n, k] of keys) keys.set(n, top(k));
  return keys;
}

export const artistsOf = (s) => String(s || '').split(/,|&|;| x | feat\.? | ft\.? /i).map((x) => x.trim()).filter(Boolean);
// Is this song by the artist with these spellings? Works across alphabets too.
export const byArtist = (names) => (t) => artistsOf(t.artist).some((a) => names.some((n) => { const k = artistKeys([n, a]); return k.get(n) === k.get(a); }));
