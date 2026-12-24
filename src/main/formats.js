// Chromium plays these directly. Everything else goes through ffmpeg first.
export const NATIVE = new Set(['mp3', 'flac', 'wav', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'webm', 'weba', 'mp4']);
export const DECODED = new Set([
  'wma', 'asf', 'aif', 'aiff', 'aifc', 'alac', 'ape', 'wv', 'tta', 'mpc', 'mp+', 'tak', 'shn', 'dsf', 'dff', 'caf', 'au', 'snd',
  'ac3', 'eac3', 'dts', 'amr', 'mka', 'mp2', 'mp1', 'spx', 'ra', 'rm', 'voc', 'w64', 'gsm', 'adx', 'oma', 'aa3', 'mlp', 'thd',
  // tracker modules
  'mod', 'xm', 'it', 's3m', 'mo3', 'mptm', 'umx', 'mtm', 'stm', 'med', 'okt', '669',
  // game music
  'nsf', 'nsfe', 'spc', 'gbs', 'vgm', 'vgz', 'hes', 'kss', 'ay', 'sap', 'gym',
]);
export const PLAYLISTS = new Set(['m3u', 'm3u8', 'pls', 'xspf', 'cue']);
export const extOf = (p) => { const m = /\.([^.\\/]+)$/.exec(p); return m ? m[1].toLowerCase() : ''; };
export const isAudio = (p) => { const e = extOf(p); return NATIVE.has(e) || DECODED.has(e); };
export const isPlaylist = (p) => PLAYLISTS.has(extOf(p));
export const MIME = {
  mp3: 'audio/mpeg', flac: 'audio/flac', wav: 'audio/wav', m4a: 'audio/mp4', m4b: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac',
  ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm', weba: 'audio/webm',
};
