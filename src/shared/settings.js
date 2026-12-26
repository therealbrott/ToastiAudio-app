// Every setting lives here: the settings screen, defaults and validation all read this list.
const yes = (key, label, def, help) => ({ key, label, type: 'toggle', def, help });
const range = (key, label, def, min, max, step, unit = '', help) => ({ key, label, type: 'range', def, min, max, step, unit, help });
const pick = (key, label, def, options, help) => ({ key, label, type: 'select', def, options, help });
const color = (key, label, def) => ({ key, label, type: 'color', def });
const combo = (key, label, def, plain = false) => ({ key, label, type: 'combo', def, plain });
const custom = (type, key, label, def, help) => ({ key, label, type, def, help });

export const EQ_BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass boost': [6, 5, 4, 2, 0, 0, 0, 0, 0, 0], 'Bass cut': [-6, -5, -3, -1, 0, 0, 0, 0, 0, 0],
  'Treble boost': [0, 0, 0, 0, 0, 1, 2, 4, 5, 6], Vocal: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1], Rock: [4, 3, 2, 0, -1, 0, 1, 3, 4, 4],
  Electronic: [5, 4, 2, 0, -2, 1, 1, 2, 4, 5], Acoustic: [3, 3, 2, 1, 1, 1, 2, 2, 2, 1], 'Small speakers': [-6, -3, 2, 4, 3, 1, 1, 2, 3, 2], Night: [-4, -3, -1, 1, 2, 2, 1, 0, -2, -3],
};

// Everything a shortcut can do: name, keys from any program, keys inside ToastiAudio.
const ACTIONS = {
  toggle: ['Play or pause', 'Ctrl+Alt+Space', 'Space'], next: ['Next song', 'Ctrl+Alt+Right', 'Ctrl+Right'], prev: ['Previous song', 'Ctrl+Alt+Left', 'Ctrl+Left'],
  louder: ['Volume up', 'Ctrl+Alt+Up', 'Ctrl+Up'], quieter: ['Volume down', 'Ctrl+Alt+Down', 'Ctrl+Down'], mute: ['Mute', '', 'M'],
  forward: ['Skip forward', '', 'Shift+Right'], back: ['Skip back', '', 'Shift+Left'], shuffle: ['Shuffle', '', 'S'], like: ['Like this song', '', 'Shift+L'], repeat: ['Repeat', '', 'R'],
  lyrics: ['Lyrics', '', 'L'], mini: ['Mini player', '', ''], show: ['Show or hide ToastiAudio', '', null],
  search: ['Search', null, 'Ctrl+F'], settings: ['Settings', null, 'Ctrl+Comma'], full: ['Full screen', null, 'F11'],
};
const keysFor = (start, n) => Object.fromEntries(Object.entries(ACTIONS).filter(([, a]) => a[n] !== null).map(([id]) => [start + id[0].toUpperCase() + id.slice(1), id]));
export const GLOBAL_KEYS = keysFor('key', 1), APP_KEYS = keysFor('in', 2);
const combos = (map, n) => Object.entries(map).map(([k, id]) => combo(k, ACTIONS[id][0], ACTIONS[id][n], n === 2));
const MOUSE = { none: 'Does nothing', ...Object.fromEntries(['toggle', 'next', 'prev', 'mute', 'forward', 'back', 'shuffle', 'repeat', 'like', 'lyrics', 'mini'].map((id) => [id, ACTIONS[id][0]])) };

export const THEMES = {
  Toaster: { bg: '#1a1817', panel: '#232120', text: '#f3eee8', accent: '#ff8a3c' },
  Marmalade: { bg: '#2b1608', panel: '#3a2010', text: '#ffeeda', accent: '#ffb52e' },
  Butter: { bg: '#fff6d6', panel: '#ffffff', text: '#2c2410', accent: '#b26a00' },
  'Sliced white': { bg: '#f1f2f3', panel: '#ffffff', text: '#1d2024', accent: '#c2410c' },
  Blueberry: { bg: '#131a2b', panel: '#1b2540', text: '#e6ecff', accent: '#8ea6ff' },
  Matcha: { bg: '#16211a', panel: '#1f2e24', text: '#e8f3e6', accent: '#9bd268' },
  'Raspberry jam': { bg: '#24101a', panel: '#341826', text: '#ffe8f0', accent: '#ff5c8d' },
  Mint: { bg: '#e6f5ef', panel: '#ffffff', text: '#12302a', accent: '#0b7f68' },
  Midnight: { bg: '#000000', panel: '#101010', text: '#ededed', accent: '#ff8a3c' },
  'High contrast': { bg: '#000000', panel: '#000000', text: '#ffffff', accent: '#ffff00' },
};

export const SECTIONS = [
  { id: 'look', label: 'Theme', items: [
    custom('themes', 'theme', 'Theme', 'Toaster'),
    yes('followWindows', 'Follow Windows light and dark mode', false, 'Switches between the two themes below. Picking a theme or colour yourself turns this off.'),
    pick('dayTheme', 'Theme in light mode', 'Butter', Object.fromEntries(Object.keys(THEMES).map((n) => [n, n]))),
    pick('nightTheme', 'Theme in dark mode', 'Toaster', Object.fromEntries(Object.keys(THEMES).map((n) => [n, n]))),
    color('bg', 'Background', '#1a1817'), color('panel', 'Panels', '#232120'), color('text', 'Text', '#f3eee8'), color('accent', 'Accent', '#ff8a3c'),
    yes('accentFromArt', 'Take the accent colour from album art', false, 'Local files and most streams.'),
    pick('barColor', 'Progress and volume bars', 'bread', { bread: 'Baking bread', heat: 'Toaster heat', theme: 'Theme accent' }),
    custom('font', 'font', 'Font', 'Segoe UI Variable Text', 'Any font installed on this PC.'),
    range('fontSize', 'Text size', 14, 12, 19, 1, 'px'),
    range('radius', 'Corner rounding', 8, 0, 24, 1, 'px'),
    pick('density', 'Row height', 'normal', { compact: 'Compact', normal: 'Normal', roomy: 'Roomy' }),
    custom('image', 'bgImage', 'Background picture', ''),
    range('bgDim', 'Dim the background picture', 70, 0, 95, 5, '%'),
    range('bgBlur', 'Blur the background picture', 0, 0, 40, 2, 'px', 'Costs some graphics power.'),
    pick('sidebarSide', 'Sidebar side', 'left', { left: 'Left', right: 'Right' }),
    yes('showCoversInLists', 'Show album art in lists', true),
    yes('showFormat', 'Show file format in lists', false),
    custom('themeFile', 'themeFile', 'Share your theme', null, 'Save your look to a file, or load one from a friend.'),
  ] },
  { id: 'motion', label: 'Animation', items: [
    pick('motion', 'Animations', 'subtle', { off: 'Off', subtle: 'Subtle', full: 'Full' }),
    yes('popArt', 'Pop album art up like toast on each new song', true),
    pick('coverShape', 'Album art shape', 'square', { square: 'Square', slice: 'Slice of toast', round: 'Round', vinyl: 'Spinning record' }),
    pick('visualizer', 'Visualiser', 'off', { off: 'Off', bars: 'Equaliser bars', wave: 'Wave', ring: 'Glow line' }),
    pick('vizFor', 'Show the visualiser for', 'all', { all: 'Every song', noart: 'Songs without album art', art: 'Songs with album art' }),
    pick('vizPlace', 'Where the visualiser goes', 'blank', { below: 'Under the album art', blank: 'In place of missing art', over: 'Over the album art' }, 'YouTube videos always keep it underneath.'),
    range('vizFps', 'Visualiser frame rate', 30, 15, 144, 5, ' fps', 'Lower uses less power.'),
    range('vizSmooth', 'Visualiser smoothing', 78, 0, 95, 1, '%'),
    range('vizBands', 'Visualiser bars', 48, 12, 128, 4),
  ] },
  { id: 'play', label: 'Playback', items: [
    range('crossfade', 'Crossfade between songs', 0, 0, 12, 0.5, ' s', 'Local files. 0 plays songs back to back.'),
    yes('fadePause', 'Fade when pausing and resuming', true),
    range('speed', 'Speed', 1, 0.5, 2, 0.05, '×'),
    yes('keepPitch', 'Keep pitch when speed changes', true),
    pick('replaygain', 'Even out volume between songs', 'off', { off: 'Off', track: 'Per song', album: 'Per album' }, 'Uses ReplayGain tags where files have them.'),
    range('preamp', 'Pre-amp', 0, -12, 12, 0.5, ' dB', 'Local files and radio.'),
    range('balance', 'Left and right balance', 0, -1, 1, 0.05, '', 'Works on local files, radio and YouTube. Spotify keeps its own.'),
    yes('mono', 'Play in mono', false, 'Local files and radio.'),
    custom('output', 'outputDevice', 'Play through', '', 'Local files and radio.'),
    yes('remember', 'Remember the queue', true),
    yes('rememberSong', 'Remember the last song and where it was', true),
    yes('history', 'Keep a history of what I play', true, 'Stays on this PC. A song counts after 15 seconds. Off also hides the History page.'),
    custom('clearHistory', 'clearHistory', 'Play history', null),
    yes('autoplay', 'Start playing when the app opens', false),
    pick('shuffleStyle', 'Shuffle', 'spread', { spread: 'Spread out artists', random: 'Completely random' }, 'Spreading out also saves songs you just heard for later.'),
    pick('smartAdds', 'Smart shuffle', 'new', { new: 'Adds new songs to the queue', mine: 'Only moves my own songs' }, 'Press shuffle twice to turn it on. When you like a song, similar ones come up sooner. New songs play from YouTube Music, which uses more memory than your own files.'),
    yes('similar', 'Keep playing similar songs when the queue ends', false, 'Picks them from YouTube Music and shows them while the last song plays.'),
    range('skipSeconds', 'Skip forward and back by', 10, 5, 60, 5, ' s'),
    yes('prevRestarts', 'Previous restarts a song past 3 seconds', true),
    custom('sleep', 'sleep', 'Sleep timer', null),
  ] },
  { id: 'eq', label: 'Equaliser', items: [
    yes('eqOn', 'Use the equaliser', false, 'Works on local files and radio. Spotify and YouTube do not let other apps change their sound.'),
    pick('eqFor', 'Use it for', 'all', { all: 'Everything', files: 'Your files', radio: 'Radio and links', art: 'Songs with album art', noart: 'Songs without album art' }),
    custom('eq', 'eq', 'Bands', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  ] },
  { id: 'library', label: 'Music folders', items: [
    custom('folders', 'folders', 'Folders', []),
    range('minSeconds', 'Skip files shorter than', 30, 0, 180, 5, ' s', 'Keeps game sound effects and clips out. Rescan to apply.'),
    yes('scanOnStart', 'Look for new files when the app opens', true),
    yes('findAlbums', 'Find missing albums and art online', true, 'Looks songs up on Deezer by title and artist. Your files are not changed.'),
    yes('joinArtists', 'Join different spellings of an artist', true, 'Shows them as one on the Artists page, also between Arabic and English letters. Your files are not changed.'),
    custom('lookAgain', 'lookAgain', 'Look again for albums and art', null, 'Rechecks songs that had no match before.'),
    yes('showLyricMark', 'Mark songs that come with lyrics', true, 'Checks inside each file and for LRC, TTML and TXT files next to it.'),
    pick('doubleClick', 'Double-clicking a song', 'list', { list: 'Plays it and queues the list', one: 'Plays only that song', next: 'Plays it next' }),
  ] },
  { id: 'lyrics', label: 'Lyrics', items: [
    pick('lyrics', 'Lyrics', 'auto', { off: 'Off', files: 'Only from my files', auto: 'My files, then online' }, 'Online lyrics come from LRCLIB. It receives the song title, artist, album and length.'),
    yes('lyricsSave', 'Save online lyrics next to the song', false),
    range('lyricsSize', 'Lyrics size', 28, 16, 60, 2, 'px'),
    pick('lyricsAlign', 'Lyrics alignment', 'start', { start: 'Start', center: 'Centre' }),
    range('lyricsOffset', 'Show lyrics earlier or later', 0, -5, 5, 0.1, ' s'),
  ] },
  { id: 'stream', label: 'Streaming', items: [
    custom('spotify', 'spotifyClientId', 'Spotify', ''),
    pick('spotifyPlayer', 'Play Spotify songs with', 'here', { here: 'YouTube Music or my files', web: "Spotify's web player, hidden", solo: "Spotify's own player (Premium)", app: 'The Spotify app (Premium)' }, 'The first is the lightest. The web player works with a free account. If one of them does not have a song, the other plays it.'),
    custom('web', 'web', "Set up Spotify's web player", null, 'It runs in the Edge or Chrome on this PC, out of sight, and closes itself a few minutes after the music stops. It can use 1 GB of memory, so avoid it on an older PC. Free accounts still get Spotify\'s adverts and sound quality.'),
    yes('likeSpotify', 'Keep my likes and Spotify the same', true, 'Songs you like here go to your Liked Songs on Spotify, and the other way round. It checks when the app opens, when you come back to it and when you like something.'),
    custom('likes', 'likes', 'Likes on Spotify', null),
    custom('soloist', 'soloist', "Set up Spotify's hidden player", null, 'Spotify calls it Soloist. ToastiAudio downloads it from Spotify, and it uses far less memory than the Spotify app.'),
    custom('import', 'import', 'Copy playlists from Spotify', null, 'Copies become ToastiAudio playlists. Songs play from your own files when you have them, or else from YouTube Music, so they work without Premium.'),
    yes('ytLists', 'Show YouTube Music playlists', false, 'Add playlists by link and they appear in the sidebar. They are read again each time you open them. No sign-in needed.'),
    custom('ytLinks', 'ytLinks', 'Add a playlist by link', null, 'In YouTube Music, set the playlist to Public or Unlisted, then use Share to copy its link.'),
    pick('ytKind', 'YouTube Music search looks for', 'song', { song: 'Songs', video: 'Videos' }),
    pick('ytView', 'Show YouTube songs as', 'video', { video: 'Video', music: 'Music, with just the cover' }, 'You can also switch above the cover. Adverts still play in both.'),
    yes('ytRetry', 'Try another upload when one cannot be played', true),
    custom('extensions', 'extensions', 'Browser extensions', [], 'These run in the YouTube player, and your own also run in Spotify\'s web player. SponsorBlock skips sponsor messages and other parts people have marked. It comes from its maker the first time you switch it on. Only add extensions you trust.'),
    pick('radioOrder', 'Sort radio stations by', 'clickcount', { clickcount: 'Popularity', votes: 'Votes', bitrate: 'Sound quality' }),
  ] },
  { id: 'phone', label: 'Phone remote', items: [
    yes('remoteOn', 'Let phones on this Wi-Fi control ToastiAudio', false, 'Only phones that scan the code can connect. Windows may ask to allow it the first time.'),
    custom('remote', 'remote', 'Connect a phone', null),
    pick('remotePort', 'Port', '4747', { 4747: '4747', 5858: '5858', 8787: '8787' }, 'Change this if another program uses the port.'),
  ] },
  { id: 'window', label: 'Window and tray', items: [
    yes('minimizeToTray', 'Minimizing hides it in the tray', false, 'It leaves the taskbar, and music keeps playing. Click the tray icon to bring it back.'),
    yes('closeToTray', 'Closing the window keeps it in the tray', false, 'Music keeps playing. Right-click the tray icon to control it or quit.'),
    yes('startWithWindows', 'Open when Windows starts', false),
    yes('startInTray', 'Go straight to the tray when Windows opens it', true),
    yes('rememberWindow', 'Remember window size and position', true),
    pick('miniStyle', 'Mini player', 'app', { app: 'Small app, with your list', card: 'Cover and controls', bar: 'Slim bar' }, 'The button at the bottom right switches to it. The last two stay on top of other windows.'),
    yes('alwaysOnTop', 'Keep window on top', false),
    yes('songNotify', 'Notify me when the song changes', false, 'Only while ToastiAudio is in the background.'),
    yes('screenOn', 'Keep the screen on while showing lyrics', false, 'Only while a song is playing.'),
    yes('taskbarControls', 'Play controls on the taskbar', true, 'Hover over the ToastiAudio icon on the taskbar for previous, play and next.'),
    yes('taskbarProgress', 'Song progress on the taskbar icon', false),
    range('zoom', 'Interface size', 100, 70, 160, 5, '%'),
  ] },
  { id: 'keys', label: 'Shortcuts', items: [
    yes('mediaCard', "Show songs in Windows' media controls", true, 'Puts the song in the volume popup, on the lock screen and in taskbar widgets, and lets the media keys on your keyboard or headset work. Restart to apply.'),
    yes('globalKeys', 'Use the shortcuts below from any program', false, 'They need Ctrl, Alt or the Windows key, except F13 to F24.'),
    ...combos(GLOBAL_KEYS, 1),
  ] },
  { id: 'inkeys', label: 'Keys and mouse', items: [
    ...combos(APP_KEYS, 2),
    pick('mouseBack', 'Mouse back button', 'prev', MOUSE), pick('mouseForward', 'Mouse forward button', 'next', MOUSE),
    pick('mouseMiddle', 'Middle-click the player bar', 'mute', MOUSE),
    pick('mouseWheel', 'Scroll over the player bar', 'volume', { none: 'Does nothing', volume: 'Volume', seek: 'Skip back or forward', song: 'Previous or next song' }),
    pick('trayMiddle', 'Middle-click the tray icon', 'toggle', MOUSE),
    custom('keyReset', 'keyReset', 'Put all shortcuts back', null),
  ] },
  { id: 'updates', label: 'Updates', items: [
    pick('updates', 'Updates', 'auto', { auto: 'Update automatically', ask: 'Only tell me', off: 'Only when I check' }, 'ToastiAudio looks when it opens and every few hours.'),
    yes('updateNotice', 'Show the slice of toast when there is an update', false, 'With automatic updates it counts down 5 seconds, and you can cancel. Pointing at it stops the count. With this off, updates install when you close ToastiAudio.'),
    custom('update', 'update', 'This version', null),
  ] },
  { id: 'system', label: 'App', items: [
    pick('uiLang', 'Language / اللغة', 'en', { en: 'English', ar: 'العربية' }),
    pick('performance', 'Low-power mode', 'auto', { auto: 'Automatic', on: 'On', off: 'Off' }, 'Turns off the visualiser, blur and heavy animation. Automatic uses it on PCs with 4 or fewer threads or under 7 GB of memory.'),
    yes('gpu', 'Use the graphics card', true, 'Turn off if the window flickers. Restart to apply.'),
    range('cacheMB', 'Space for converted files', 1000, 200, 10000, 200, ' MB', 'Formats such as APE and WMA are converted once, then reused.'),
    custom('cache', 'cache', 'Storage', null),
    custom('defaultApp', 'defaultApp', 'Open music files with ToastiAudio', null, 'Opens Windows settings, where you choose the file types.'),
    custom('backup', 'backup', 'Backup', null, 'Your settings and playlists in one file, for a new PC or a reinstall. Music files and sign-ins are not included.'),
    custom('reset', 'reset', 'Settings', null),
    custom('about', 'about', 'About ToastiAudio', null, "Copyright © 2026 therealbrott. Free software under GPL v3, with no warranty. If you share it or your own version, share the source code and keep the credit. Please don't sell it."),
  ] },
  { id: 'lab', label: 'Experimental', items: [
    yes('captions', 'Auto captions', false, 'Writes timed captions on this PC when a song has no lyrics. Needs a one-time model download and uses a lot of power while it listens. Singing is hard to hear, so expect mistakes.'),
    pick('captionModel', 'Caption model', 'base', { tiny: 'Tiny, fastest', base: 'Base', small: 'Small, most accurate' }, 'Download size on a graphics card: 120, 210 or 590 MB. On the processor: 40, 80 or 250 MB.'),
    pick('captionDevice', 'Run captions on', 'auto', { auto: 'Automatic', webgpu: 'Graphics card', wasm: 'Processor' }),
    custom('language', 'captionLang', 'Song language', ''),
    yes('ytSignIn', 'Sign in to YouTube Music', false, 'Shows your private playlists and liked music in the sidebar. You need a free key from Google, which takes about 10 minutes to make. ToastiAudio can only read, never change anything.'),
    custom('ytAccount', 'ytAccount', 'Your Google key', null),
    yes('loopback', 'Visualise Spotify and YouTube', false, 'Listens to everything this PC is playing, including other programs. Nothing is recorded.'),
  ] },
];

// What most people need. The settings page opens on these, and everything is under Advanced.
export const MAIN = { id: 'main', label: 'Main settings', items: ['uiLang', 'theme', 'folders', 'spotifyClientId', 'spotifyPlayer', 'lyrics', 'motion', 'visualizer', 'miniStyle', 'closeToTray', 'updates', 'update'].map((k) => SECTIONS.flatMap((s) => s.items).find((i) => i.key === k)) };

export const DEFAULTS = Object.fromEntries(SECTIONS.flatMap((s) => s.items).filter((i) => i.def !== null).map((i) => [i.key, i.def]));
Object.assign(DEFAULTS, { volume: 0.8, muted: false, repeat: 'off', shuffle: false, showPanel: true, breadAsked: false, lastVolume: 0.5, smart: false, ownExtensions: [] });

const COMBO = /^(Ctrl\+)?(Alt\+)?(Shift\+)?(Super\+)?([A-Z0-9]|F([1-9]|1\d|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete|Comma|Period|Slash|Semicolon|Quote|Minus|Equal|BracketLeft|BracketRight|Backslash|Backquote|Num(\d|add|sub|mult|div|dec))$/;
// Shortcuts that work everywhere need a modifier, so they never swallow normal typing.
export const goodCombo = (c, plain) => COMBO.test(c) && (plain || /^(Shift\+)?F(1[3-9]|2[0-4])$/.test(c) || /(Ctrl|Alt|Super)\+/.test(c));
// Drops unknown keys and wrong types, so a theme or settings file from someone else is safe to load.
export function cleanSettings(input) {
  const items = Object.fromEntries(SECTIONS.flatMap((s) => s.items).map((i) => [i.key, i]));
  const out = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (!(k in DEFAULTS) || typeof v !== typeof DEFAULTS[k] || Array.isArray(v) !== Array.isArray(DEFAULTS[k])) continue;
    const it = items[k];
    if (it?.type === 'select' && !(v in it.options)) continue;
    if (it?.type === 'combo' && v && !goodCombo(v, it.plain)) continue;
    if (it?.type === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) continue;
    if (it?.type === 'range') { if (!Number.isFinite(v)) continue; out[k] = Math.min(it.max, Math.max(it.min, v)); continue; }
    if (['folders', 'extensions', 'ownExtensions'].includes(k) && !v.every((f) => typeof f === 'string')) continue;
    if (k === 'eq' && (v.length !== 10 || !v.every(Number.isFinite))) continue;
    out[k] = v;
  }
  return out;
}
export const LOOK_KEYS = [...SECTIONS[0].items, ...SECTIONS[1].items].map((i) => i.key).filter((k) => k in DEFAULTS && !['bgImage', 'followWindows', 'dayTheme', 'nightTheme'].includes(k));
