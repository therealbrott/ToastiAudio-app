import path from 'node:path';

// Merely looking at \\server\share makes Windows sign in to that server, so a path from a file or stream must not name one.
// Network folders the user picked themselves are fine.
let picked = () => [];
export const initSafe = (list) => { picked = list; };
export const shareOf = (p) => /^[\\/]{2}(?![?.][\\/])[^\\/]+[\\/]+[^\\/]+/.exec(String(p))?.[0].replaceAll('/', '\\').replace(/(?<=.)\\+/g, '\\').toLowerCase() || '';
export const onDrive = (p) => typeof p === 'string' && /^[a-z]:[\\/]/i.test(p);
export const localOk = (p) => {
  if (onDrive(p)) return true;
  const s = typeof p === 'string' && shareOf(path.win32.normalize(p));
  return !!s && picked().some((f) => shareOf(f) === s);
};
