// Splits a title or artist into plain words for comparing.
export const words = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/\b(feat|ft|featuring)\b.*$/, ' ').replace(/['’`]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
