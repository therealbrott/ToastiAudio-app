import { app } from 'electron';
import updater from 'electron-updater';

// Where updates come from is set by "publish" in electron-builder.yml.
const { autoUpdater } = updater;
const EVERY = 6 * 3600e3;
let mode, tell, state = { step: 'idle' }, asked = false, last = 0;

const say = (s) => { state = s; tell(s); };
const plain = (e) => {
  const m = String(e?.message || e);
  if (/ERR_INTERNET|ERR_NAME|ERR_NETWORK|ERR_CONNECTION|ENOTFOUND|ETIMEDOUT|ECONNREFUSED/.test(m)) return 'Could not reach the update server. Check your internet connection.';
  if (/sha512|checksum/i.test(m)) return 'The download was damaged, so it was not installed. Try again.';
  if (/404|406|latest\.yml|No published versions/i.test(m)) return 'No updates have been published yet.';
  return m.split('\n')[0].slice(0, 160);
};

export function initUpdates(getMode, onState) {
  mode = getMode; tell = onState;
  if (!app.isPackaged) return;
  autoUpdater.logger = null;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-not-available', () => say({ step: 'latest', asked }));
  autoUpdater.on('update-available', (i) => { if (mode() === 'auto') download(i.version); else say({ step: 'available', version: i.version }); });
  autoUpdater.on('download-progress', (p) => say({ step: 'downloading', version: state.version, percent: Math.floor(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => say({ step: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => say({ step: 'error', error: plain(e), asked }));
  if (mode() !== 'off') check();
  // The app can sit in the tray for days, so it looks again now and then.
  setInterval(() => { if (mode() !== 'off' && Date.now() - last > EVERY) check(); }, 15 * 60e3).unref();
}
export const updateState = () => state;
export function check(byHand = false) {
  if (!app.isPackaged) { if (byHand) throw new Error('Updates only work in the installed app'); return; }
  if (['checking', 'downloading', 'ready'].includes(state.step)) return;
  asked = byHand; last = Date.now();
  say({ step: 'checking' });
  autoUpdater.checkForUpdates().catch(() => {}); // the error event reports it
}
export function download(version = state.version) {
  if (state.step === 'downloading' || state.step === 'ready') return;
  say({ step: 'downloading', version, percent: 0 });
  autoUpdater.downloadUpdate().catch(() => {});
}
export function install() { if (state.step === 'ready') autoUpdater.quitAndInstall(true, true); }
