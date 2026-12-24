// Draws the app and taskbar icons. Run with: npm run icons
const { app, BrowserWindow } = require('electron'); const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false }); await w.loadURL('about:blank');
  const toast = '<path d="M7 28V15C3 14 2 9 6 6c5-4 15-4 20 0 4 3 3 8-1 9v13z" fill="#7a3d14"/><path d="M9 26V13.500C5 13 5 9.500 7.500 7.700c4.200-3 12.800-3 17 0 2.500 1.800 2.500 5.300-1.500 5.800V26z" fill="#ffb052"/><path d="M11.500 22v-5M16 22V11M20.500 22v-7" stroke="#5a2508" stroke-width="2.600" stroke-linecap="round"/>';
  const g = { play: 'M7 4l13 8-13 8z', pause: 'M6 4h4v16H6zM14 4h4v16h-4z', next: 'M16.500 5H19v14h-2.500zM5 5l10.500 7L5 19z', prev: 'M5 5h2.500v14H5zM19 5v14L8.500 12z' };
  const out = { icon: [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="1 0 30 32" width="512" height="512">${toast}</svg>`, 512] };
  for (const [k, d] of Object.entries(g)) out[k] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="32" height="32"><path d="${d}" fill="#fff"/></svg>`, 32];
  const dir = path.join(__dirname, '..', '..', 'build'); fs.mkdirSync(dir, { recursive: true });
  for (const [k, [svg, s]] of Object.entries(out)) {
    const url = await w.webContents.executeJavaScript(`new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${s}; c.getContext('2d').drawImage(i, 0, 0, ${s}, ${s}); ok(c.toDataURL('image/png')); }; i.onerror = no; i.src = ${JSON.stringify('data:image/svg+xml,' + encodeURIComponent(svg))}; })`);
    fs.writeFileSync(path.join(dir, k + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  app.quit();
});
