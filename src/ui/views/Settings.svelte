<script>
  import { lang, tr } from '../lib/i18n.svelte.js';
  import { app } from '../lib/app.svelte.js';
  import { player } from '../lib/player.svelte.js';
  import { APP_KEYS, DEFAULTS, EQ_BANDS, EQ_PRESETS, GLOBAL_KEYS, MAIN, SECTIONS, THEMES, goodCombo } from '../../shared/settings.js';
  import { call, comboOf, finder, showCombo } from '../lib/util.js';
  import FindMusic from '../parts/FindMusic.svelte';
  let section = $state(app.view.section || 'main'), q = $state(''), fonts = $state([]), outputs = $state([]), remote = $state.raw(null), left = $state('');
  const s = $derived(app.settings);
  const shown = $derived.by(() => {
    const w = q.trim().toLowerCase();
    if (!w) return section === 'main' ? [MAIN] : SECTIONS.filter((x) => x.id === section);
    const f = finder(w);
    return SECTIONS.map((x) => ({ ...x, items: x.items.filter((i) => f(`${x.label} ${i.label} ${i.help || ''} ${tr(x.label)} ${tr(i.label)} ${tr(i.help || '')}`)) })).filter((x) => x.items.length);
  });
  const set = (k, v) => app.set({ [k]: v });
  const show = (it) => (it.key === 'balance' ? (s.balance === 0 ? tr('Centre') : `${Math.round(Math.abs(s.balance) * 100)}% ${s.balance < 0 ? tr('left') : tr('right')}`) : `${it.step < 1 ? +s[it.key].toFixed(2) : s[it.key]}${tr(it.unit)}`.replace(/^-/, lang.rtl ? '\u200e-' : '-'));
  let recording = $state(null), used = $state(null), more = $state(!!app.view.section);
  $effect(() => { if (section === 'system' || q) call('storage').then((n) => { used = n; }); });
  $effect(() => { const want = app.view.section; if (want) { section = want; more = want !== 'main'; q = ''; } });
  // Global shortcuts rest while new keys are being pressed, so the old ones can be typed.
  function record(key) { if (key === recording) return; recording = key; call('pauseKeys', !!key); }
  function pressed(e, key) {
    if (recording !== key) return;
    if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return record(null);
    const c = comboOf(e); if (!c) return;
    const mine = key in APP_KEYS ? APP_KEYS : GLOBAL_KEYS;
    if (!goodCombo(c, mine === APP_KEYS)) return app.toast(tr('Hold Ctrl, Alt or the Windows key too'));
    const other = Object.keys(mine).find((x) => x !== key && s[x] === c);
    app.set({ [key]: c, ...(other ? { [other]: '' } : {}) }, true).then(() => record(null));
  }
  const updateText = () => { const u = app.update; return { checking: tr(', checking…'), latest: tr(', up to date'), available: tr('. {0} is available', u.version), downloading: tr('. Downloading {0} {1}%', u.version || '', u.percent || 0), ready: tr('. {0} is ready', u.version), error: `. ${tr(u.error)}` }[u.step] || ''; };
  let fetching = $state(''), adding = $state(false);
  async function addYt(e) {
    e.preventDefault(); const f = e.currentTarget.elements[0]; if (!f.value.trim()) return;
    adding = true; const y = await app.try(() => call('ytAddLink', f.value)); adding = false;
    if (y) { f.value = ''; app.yt = { ...app.yt, links: y.links }; app.toast(tr('Added {0}', y.links.at(-1).name)); }
  }
  const EXT = { sponsorblock: 'SponsorBlock' };
  async function extend(id, on) {
    fetching = id;
    await app.set({ extensions: on ? [...s.extensions, id] : s.extensions.filter((x) => x !== id) }, true);
    const wrong = (await call('syncExtensions').catch((e) => ({ [id]: e.message })))[id];
    if (wrong) { app.toast(tr('{0} was not added: {1}', EXT[id], tr(wrong))); await app.set({ extensions: s.extensions.filter((x) => x !== id) }, true); }
    fetching = ''; player.freshYt();
  }
  async function own(list, dir) {
    if (!list) return;
    app.settings.ownExtensions = list;
    const wrong = await call('syncExtensions'); if (dir === undefined && wrong[list.at(-1)]) app.toast(tr('That extension did not load: ') + tr(wrong[list.at(-1)]));
    player.freshYt();
  }
  async function restore() {
    const b = await call('importAll'); if (!b) return;
    await app.set(b.settings, true);
    const have = new Set(app.playlists.map((p) => p.id)), add = b.playlists.filter((p) => !have.has(p.id));
    if (add.length) app.savePlaylists([...app.playlists, ...add]);
    if (b.likes.length) await app.like(b.likes.toReversed(), true);
    app.toast(tr('Backup loaded')); call('scan');
  }
  const custom = $derived(!Object.values(THEMES).some((t) => Object.entries(t).every(([k, v]) => s[k] === v)));
  async function loadFonts() { if (fonts.length) return; try { fonts = [...new Set((await queryLocalFonts()).map((f) => f.family))]; } catch { app.toast(tr('Windows did not share the font list')); } }
  async function loadOutputs() { const l = await navigator.mediaDevices.enumerateDevices(); outputs = l.filter((d) => d.kind === 'audiooutput' && !['default', 'communications'].includes(d.deviceId)); }
  loadOutputs().catch(() => {});
  $effect(() => { s.remoteOn; s.remotePort; const id = setTimeout(async () => { remote = await call('remoteInfo').catch(() => null); }, 700); return () => clearTimeout(id); });
  $effect(() => { const f = () => { left = player.sleepAt > 0 ? tr('Stops in {0} min', Math.max(1, Math.ceil((player.sleepAt - Date.now()) / 60e3))) : player.sleepAt ? tr('Stops after this song') : tr('Off'); }; f(); const i = setInterval(f, 5000); return () => clearInterval(i); });
</script>
<div class="wrap">
  <div class="menu"><input type="search" placeholder={tr('Search settings')} aria-label={tr('Search settings')} bind:value={q} />
    <button class:on={!q && section === 'main'} onclick={() => { q = ''; section = 'main'; }}>{tr(MAIN.label)}</button>
    <button class="adv" aria-expanded={more} onclick={() => { more = !more; if (!more && section !== 'main') section = 'main'; }}>{tr('Advanced')}</button>
    {#if more}{#each SECTIONS as x (x.id)}<button class="sub-item" class:on={!q && section === x.id} onclick={() => { q = ''; section = x.id; }}>{tr(x.label)}</button>{/each}{/if}
    <p class="sub">{tr('Version {0}', app.info.version)}</p></div>
  <div class="page">
    {#each shown as x (x.id)}<h1>{tr(x.label)}</h1>
      {#if ['motion', 'main'].includes(x.id) && app.low}<p class="banner">{tr('Low-power mode is on, so the visualiser and heavier animations are paused. Change it under Advanced, App.')}</p>{/if}
      {#each x.items.filter((i) => ({ soloist: s.spotifyPlayer === 'solo', web: s.spotifyPlayer === 'web', ytLinks: s.ytLists, ytAccount: s.ytSignIn })[i.type] ?? true) as it (it.key)}
        <div class="set" class:tall={['themes', 'eq', 'folders', 'spotify', 'soloist', 'web', 'import', 'extensions', 'remote', 'ytLinks', 'ytAccount'].includes(it.type)}>
          <div class="txt"><label for="s-{it.key}">{tr(it.label)}</label>{#if it.help}<p class="sub">{tr(it.help)}</p>{/if}</div>
          <div class="ctl">
            {#if it.type === 'toggle'}<input class="lever" id="s-{it.key}" type="checkbox" role="switch" checked={s[it.key]} onchange={(e) => set(it.key, e.target.checked)} />
            {:else if it.type === 'range'}<output dir="auto">{show(it)}</output><input id="s-{it.key}" type="range" dir={it.key === 'balance' ? 'ltr' : undefined} min={it.min} max={it.max} step={it.step} value={s[it.key]} oninput={(e) => set(it.key, +e.target.value)} ondblclick={() => set(it.key, it.def)} title={tr('Double-click to reset')} />
            {:else if it.type === 'select'}<select id="s-{it.key}" value={s[it.key]} onchange={(e) => set(it.key, e.target.value)}>{#each Object.entries(it.options) as [v, l] (v)}<option value={v}>{tr(l)}</option>{/each}</select>
            {:else if it.type === 'color'}<code>{s[it.key]}</code><input id="s-{it.key}" type="color" value={s[it.key]} oninput={(e) => app.set({ [it.key]: e.target.value, followWindows: false })} />
            {:else if it.type === 'combo'}{#if app.taken.includes(it.key)}<span class="sub">{tr('Used by another program')}</span>{/if}<button id="s-{it.key}" class:listening={recording === it.key} onclick={() => record(it.key)} onkeydown={(e) => pressed(e, it.key)} onblur={() => record(null)}>{recording === it.key ? tr('Press the keys…') : showCombo(s[it.key]) || tr('Not set')}</button>{#if s[it.key]}<button aria-label={tr('Clear {0}', tr(it.label))} onclick={() => set(it.key, '')}>{tr('Clear')}</button>{/if}
            {:else if it.type === 'keyReset'}<button id="s-keyReset" onclick={() => { app.set(Object.fromEntries(Object.keys({ ...GLOBAL_KEYS, ...APP_KEYS }).map((k) => [k, DEFAULTS[k]]))); app.toast(tr('Shortcuts are back to how they came')); }}>{tr('Reset shortcuts')}</button>
            {:else if it.type === 'soloist'}{@const step = app.solo.step}
              <ol class="steps">
                <li>{tr('With your Premium account, make a key on')} <button class="a" onclick={() => call('openLink', 'https://developer.spotify.com/dashboard/soloist')}>{tr("Spotify's key page")}</button>{tr(". It is only for you, so don't share it.")}</li>
                <li>{tr("Paste it here. ToastiAudio hands it to Spotify's player and keeps no copy.")}
                  <form class="row" onsubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements[0], k = f.value; f.value = ''; if (k.trim()) app.try(() => call('soloKey', k)); }}><input id="s-soloist" type="password" autocomplete="off" placeholder={tr('Key')} aria-label={tr('Spotify player key')} /><button disabled={step === 'getting'}>{tr('Save key')}</button></form></li>
                <li>{tr('Once only: open Spotify on your phone, on the same Wi-Fi, tap the devices button and pick ToastiAudio.')}</li>
              </ol>
              <p class="sub" role="status">{{ off: tr('Not running.'), getting: tr('Downloading from Spotify…'), key: tr('Waiting for your key.'), pair: tr('Running. Now pick ToastiAudio in Spotify on your phone.'), ready: tr('Ready. You can keep the Spotify app closed.'), error: tr(app.solo.message) }[step]}</p>{#if ['off', 'error'].includes(step)}<button onclick={() => app.try(() => call('soloStart'))}>{tr('Start it again')}</button>{/if}
            {:else if it.type === 'web'}{@const step = app.web.step}
              <ol class="steps">
                <li>{tr('Open the Spotify window and sign in once with your own account. This window is separate from your usual browser.')}</li>
                <li>{tr('Add any browser extensions you like there, from the Edge or Chrome store. Ones from Firefox or Safari need their Edge or Chrome version.')}</li>
                <li>{tr('Close that window. ToastiAudio then plays from it out of sight.')}</li>
              </ol>
              <p class="sub" role="status">{{ off: tr('Not running. It starts when you play a Spotify song.'), starting: tr('Starting…'), signin: tr('Not signed in yet. Open the Spotify window to sign in.'), window: tr('The Spotify window is open. Close it when you are done.'), ready: tr('Ready, and signed in.'), error: tr(app.web.message) }[step]}</p>
              <button id="s-web" class:main={step === 'signin'} disabled={['starting', 'window'].includes(step)} onclick={() => app.try(() => call('webOpen'))}>{tr('Open the Spotify window')}</button>{#if step === 'error'}<button onclick={() => app.try(() => call('webStart'))}>{tr('Try again')}</button>{/if}
            {:else if it.type === 'likes'}{@const l = app.likeState}
              <span class="sub" role="status">{!app.spotify ? tr('Connect Spotify first.') : { off: tr('Off.'), permission: tr('Spotify needs your OK once.'), working: tr('Matching your likes…'), ok: tr('Up to date.'), error: tr(l.message) }[l.step]}</span>{#if app.spotify && l.step === 'permission'}<button id="s-likes" class="main" disabled={app.spWaiting} onclick={() => app.connectSpotify()}>{tr('Allow on Spotify')}</button>{:else if app.spotify && ['ok', 'error'].includes(l.step)}<button id="s-likes" onclick={() => call('syncLikes')}>{tr('Check now')}</button>{/if}
            {:else if it.type === 'extensions'}
              {#each Object.entries(EXT) as [id, name] (id)}<label class="ext"><input class="lever" type="checkbox" role="switch" checked={s.extensions.includes(id)} disabled={!!fetching} onchange={(e) => extend(id, e.target.checked)} />{name}{#if fetching === id}<span class="sub" role="status">{tr('Getting it ready…')}</span>{/if}</label>{/each}
              {#each s.ownExtensions as dir (dir)}<div class="ext"><span title={dir}>{dir.split('\\').at(-1)}</span><button onclick={() => app.try(async () => own(await call('dropExtension', dir), dir))}>{tr('Remove')}</button></div>{/each}
              <button id="s-extensions" onclick={() => app.try(async () => own(await call('addExtension')))}>{tr('Add your own')}</button>
            {:else if it.type === 'update'}<span class="sub" role="status">{app.info.version}{updateText()}</span>{#if app.update.step === 'ready'}<button class="main" onclick={() => app.installNow()}>{tr('Restart and update')}</button>{:else if app.update.step === 'available'}<button class="main" onclick={() => call('getUpdate')}>{tr('Download {0}', app.update.version)}</button>{:else}<button id="s-update" disabled={['checking', 'downloading'].includes(app.update.step)} onclick={() => app.try(() => call('checkUpdate'))}>{tr('Check for updates')}</button>{/if}
            {:else if it.type === 'import'}
              <button class:main={app.spotify} disabled={!app.spotify || !!app.copying} title={app.spotify ? '' : tr('Connect Spotify first')} onclick={() => app.copyIn(() => call('spImport'))}>{tr('Copy from my account')}</button><button id="s-import" disabled={!!app.copying} onclick={() => app.copyIn(async () => (await call('fileImport')) || { lists: [], refused: [] })}>{tr('Open Spotify data file')}</button>
              {#if app.copying}<span class="sub" role="status">{app.copying.of ? tr('Copying playlist {0} of {1}', app.copying.n + 1, app.copying.of) : tr('Starting…')}</span>{/if}
              <details><summary>{tr('If copying from your account does not work')}</summary><p class="sub">{tr('Ask Spotify for your')} <button class="a" onclick={() => call('openLink', 'https://www.spotify.com/account/privacy/')}>{tr('account data')}</button>{tr('. It emails you a zip file, usually within a few days. Open that zip here. It works on free accounts.')}</p></details>
            {:else if it.type === 'clearHistory'}<span class="sub">{tr('{0} played', app.history.length)}</span><button id="s-clearHistory" onclick={() => app.clearHistory()}>{tr('Clear history')}</button>
            {:else if it.type === 'about'}<button id="s-about" onclick={() => app.try(() => call('openNotice'))}>{tr('License and credits')}</button>
            {:else if it.type === 'defaultApp'}<button id="s-defaultApp" onclick={() => call('defaultApps')}>{tr('Choose in Windows')}</button>
            {:else if it.type === 'backup'}<button onclick={() => app.try(restore)}>{tr('Load backup')}</button><button id="s-backup" onclick={() => app.try(async () => { await app.set({}, true); if (await call('exportAll')) app.toast(tr('Backup saved')); })}>{tr('Save backup')}</button>
            {:else if it.type === 'themes'}
              <div class="themes" id="s-theme">{#each Object.entries(THEMES) as [name, t] (name)}<button aria-pressed={!custom && s.theme === name} style:background={t.bg} style:color={t.text} onclick={() => app.set({ theme: name, ...t, followWindows: false })}><i style:background={t.panel}><u style:background={t.accent}></u></i>{tr(name)}</button>{/each}</div>
              {#if custom}<p class="sub">{tr('You are using your own colours.')}</p>{/if}
            {:else if it.type === 'font'}<input id="s-font" type="text" list="fonts" value={s.font} onfocus={loadFonts} onchange={(e) => set('font', e.target.value.trim().slice(0, 80) || DEFAULTS.font)} /><datalist id="fonts">{#each fonts as f (f)}<option value={f}></option>{/each}</datalist>
            {:else if it.type === 'image'}{#if s.bgImage}<button onclick={() => set('bgImage', '')}>{tr('Remove')}</button>{/if}<button id="s-bgImage" onclick={async () => { const p = await call('pickImage'); if (p) set('bgImage', p); }}>{tr('Choose a picture')}</button>
            {:else if it.type === 'themeFile'}<button onclick={() => app.try(async () => { const t = await call('importTheme'); if (t) app.set(t); })}>{tr('Load theme')}</button><button id="s-themeFile" onclick={() => app.try(async () => { await app.set({}, true); if (await call('exportTheme')) app.toast(tr('Theme saved')); })}>{tr('Save theme')}</button>
            {:else if it.type === 'output'}<select id="s-outputDevice" value={s.outputDevice} onfocus={loadOutputs} onchange={(e) => set('outputDevice', e.target.value)}><option value="">{tr('Windows default')}</option>{#each outputs as o (o.deviceId)}<option value={o.deviceId}>{o.label}</option>{/each}</select>
            {:else if it.type === 'sleep'}<span class="sub">{left}</span><select id="s-sleep" onchange={(e) => { player.sleep(+e.target.value); left = +e.target.value > 0 ? tr('Stops in {0} min', e.target.value) : +e.target.value ? tr('Stops after this song') : tr('Off'); }}><option value="0">{tr('Off')}</option><option value="-1">{tr('After this song')}</option>{#each [15, 30, 45, 60, 90, 120] as m (m)}<option value={m}>{tr('{0} minutes', m)}</option>{/each}</select>
            {:else if it.type === 'eq'}
              <div class="eq" dir="ltr" class:off={!s.eqOn}>{#each EQ_BANDS as hz, i (hz)}<label><output>{s.eq[i] > 0 ? '+' : ''}{s.eq[i]}</output><input type="range" min="-12" max="12" step="0.5" value={s.eq[i]} aria-label={tr('{0} hertz', hz)} oninput={(e) => app.set({ eq: s.eq.map((v, k) => (k === i ? +e.target.value : v)), eqOn: true })} /><span>{hz < 1000 ? hz : hz / 1000 + 'k'}</span></label>{/each}</div>
              <div class="acts">{#each Object.entries(EQ_PRESETS) as [n, v] (n)}<button aria-pressed={v.every((a, i) => a === s.eq[i])} onclick={() => app.set({ eq: v, eqOn: true })}>{tr(n)}</button>{/each}</div>
            {:else if it.type === 'folders'}
              {#each s.folders as f (f)}<div class="folder"><span dir="auto">{f}</span><button onclick={() => app.set({ folders: s.folders.filter((y) => y !== f) }, true).then(() => call('scan'))}>{tr('Remove')}</button></div>{/each}
              <FindMusic />{#if s.folders.length}<button disabled={app.scan.on} onclick={() => call('scan')}>{app.scan.on ? tr('Checking…') : tr('Rescan now')}</button>{/if}
            {:else if it.type === 'spotify'}
              {#if app.spotify}<p>{tr('Connected.')} {s.spotifyPlayer !== 'app' ? tr('Search and playlists come from Spotify, and ToastiAudio plays the songs. You can close the Spotify app.') : tr('Songs play in the Spotify app on this PC or your phone.')}</p><button onclick={async () => { await call('spLogout'); app.spotify = false; app.spLists = []; }}>{tr('Disconnect')}</button>
              {:else}<p>{tr('Paste a Client ID once, then sign in with your own Spotify account to search it and see your playlists.')}</p>
                <div class="row"><input id="s-spotifyClientId" type="text" placeholder={tr('Client ID')} aria-label={tr('Client ID')} value={s.spotifyClientId} oninput={(e) => set('spotifyClientId', e.target.value.trim())} /><button class="main" disabled={!s.spotifyClientId} onclick={() => app.connectSpotify()}>{tr('Connect Spotify')}</button></div>{#if app.spWaiting}<p class="sub" role="status">{tr('Finish signing in in your browser.')}</p>{/if}
                <details><summary>{tr('Where do I get a Client ID?')}</summary><p class="sub">{tr('Spotify only lets Premium accounts make one, for themselves and up to five people they add under User Management. So use your own, or ask a friend with Premium to share theirs and add you. Without either, you can still copy your playlists with a Spotify data file, below. To make one, create an app in the')} <button class="a" onclick={() => call('openLink', 'https://developer.spotify.com/dashboard')}>{tr('Spotify developer dashboard')}</button> {tr('with Web API ticked and the redirect URI')} <code class="copy">{app.info.redirect}</code> <button onclick={() => { navigator.clipboard.writeText(app.info.redirect); app.toast(tr('Copied')); }}>{tr('Copy')}</button></p></details>{/if}
            {:else if it.type === 'ytLinks'}
              {#each app.yt.links as l (l.id)}<div class="folder"><span dir="auto">{l.name}</span><button aria-label={tr('Remove {0}', l.name)} onclick={() => app.try(async () => { const y = await call('ytDropLink', l.id); app.yt = { ...app.yt, links: y.links }; })}>{tr('Remove')}</button></div>{/each}
              <form class="row" onsubmit={addYt}><input id="s-ytLinks" type="text" placeholder="https://music.youtube.com/playlist?list=…" aria-label={tr('Playlist link')} /><button class="main" disabled={adding}>{adding ? tr('Adding…') : tr('Add')}</button></form>
            {:else if it.type === 'ytAccount'}
              {#if app.yt.connected}<p>{tr('Connected. Your playlists are in the sidebar.')}</p><button id="s-ytAccount" onclick={async () => { await call('ytLogout'); app.yt = { ...app.yt, connected: false, lists: [] }; }}>{tr('Disconnect')}</button>
              {:else}
                <ol class="steps">
                  <li>{tr('Make a project in')} <button class="a" onclick={() => call('openLink', 'https://console.cloud.google.com/apis/library/youtube.googleapis.com')}>Google Cloud</button> {tr('and turn on YouTube Data API v3 there.')}</li>
                  <li>{tr('Set up the')} <button class="a" onclick={() => call('openLink', 'https://console.cloud.google.com/auth/overview')}>{tr('sign-in page')}</button> {tr('as External. Then press Publish app under')} <button class="a" onclick={() => call('openLink', 'https://console.cloud.google.com/auth/audience')}>{tr('Audience')}</button>{tr('. If you leave it in Testing, add yourself as a test user, and Google signs you out every 7 days.')}</li>
                  <li>{tr('Under')} <button class="a" onclick={() => call('openLink', 'https://console.cloud.google.com/auth/clients')}>{tr('Clients')}</button>{tr(', create one of the type Desktop app and paste its two codes here. They stay on this PC, encrypted.')}
                    <form class="row" onsubmit={(e) => { e.preventDefault(); const [a, b] = e.currentTarget.elements; app.connectYt(a.value, b.value); }}><input id="s-ytAccount" type="text" autocomplete="off" placeholder={tr('Client ID')} aria-label={tr('Google client ID')} /><input type="password" autocomplete="off" placeholder={tr('Client secret')} aria-label={tr('Google client secret')} /><button class="main">{tr('Sign in')}</button></form></li>
                  <li>{tr('Google warns that it has not checked this app. That is normal for a key you made yourself: choose Advanced, then continue.')}</li>
                </ol>{#if app.ytWaiting}<p class="sub" role="status">{tr('Finish signing in in your browser.')}</p>{/if}
              {/if}
            {:else if it.type === 'remote'}
              {#if remote?.length}<div class="qr">{#each remote.slice(0, 1) as r (r.ip)}<img src={r.qr} alt={tr('Code to scan with your phone camera')} width="200" height="200" /><div><p>{tr('Scan this with your phone camera while it is on the same Wi-Fi.')}</p><p class="sub">{tr('Anyone with this code can control playback, so share it only with people you trust.')}</p><button onclick={async () => { await call('remoteReset'); remote = await call('remoteInfo'); app.toast(tr('Old phones are disconnected. Scan the new code.')); }}>{tr('Disconnect all phones')}</button></div>{/each}</div>
                {#if remote.length > 1}<p class="sub">{tr('Not connecting? This PC has more than one network. Try:')}</p><div class="qr">{#each remote.slice(1) as r (r.ip)}<figure><img src={r.qr} alt={tr('Code for {0}', r.ip)} width="130" height="130" /><figcaption class="sub">{r.ip}</figcaption></figure>{/each}</div>{/if}
              {:else}<p class="sub">{s.remoteOn ? tr('No network found. Connect this PC to your Wi-Fi or router.') : tr('Turn on the switch above to get a code.')}</p>{/if}
            {:else if it.type === 'language'}<select id="s-captionLang" value={s.captionLang} onchange={(e) => { set('captionLang', e.target.value); }}>{#each Object.entries({ '': tr('Detect'), en: tr('English'), ar: tr('Arabic'), es: tr('Spanish'), fr: tr('French'), de: tr('German'), it: tr('Italian'), pt: tr('Portuguese'), ja: tr('Japanese'), ko: tr('Korean'), zh: tr('Chinese'), hi: tr('Hindi'), ru: tr('Russian'), tr: tr('Turkish') }) as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
            {:else if it.type === 'lookAgain'}<span class="sub">{app.lookup.of ? tr('{0} of {1}', app.lookup.n, app.lookup.of) : ''}</span><button id="s-lookAgain" disabled={!s.findAlbums || !!app.lookup.of} onclick={() => call('lookAgain')}>{tr('Look again')}</button>
            {:else if it.type === 'cache'}<span class="sub">{used === null ? '' : tr('{0} MB used', Math.round(used / 1e6))}</span><button id="s-cache" onclick={() => app.try(async () => { await call('clearCache'); app.toast(tr('Cache cleared')); used = await call('storage'); })}>{tr('Clear converted files and art')}</button><button onclick={() => call('openData')}>{tr('Open data folder')}</button>
            {:else if it.type === 'reset'}<button onclick={() => call('restart')}>{tr('Restart app')}</button><button id="s-reset" onclick={async () => { const old = $state.snapshot(app.settings); Object.assign(app.settings, await call('resetSettings')); app.toast(tr('Settings are back to normal'), { label: tr('Undo'), run: () => app.set(old) }); }}>{tr('Reset all settings')}</button>{/if}
          </div>
        </div>
      {/each}
    {:else}<p class="sub">{tr('No setting matches "{0}".', q)}</p>{/each}
  </div>
</div>
<style>
  .wrap { flex: 1; min-height: 0; display: grid; grid-template-columns: 178px minmax(0, 1fr); }
  .menu { padding-block: 18px 12px; padding-inline-start: 16px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; } .menu input { margin-bottom: 10px; } .menu button { background: none; text-align: start; } .menu button:hover { background: var(--soft); } .menu button.on { background: var(--panel); color: var(--link); font-weight: 600; } .adv::after { content: ''; display: inline-block; width: 6px; height: 6px; margin: 0 0 3px; margin-inline-start: 9px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); } .adv[aria-expanded='true']::after { transform: rotate(225deg); margin-bottom: 0; } .sub-item { padding-inline-start: 24px; } .menu p { margin: auto 0 0; margin-inline-start: 14px; font-size: .88em; padding-top: 12px; }
  .page { max-width: 860px; } h1 { margin: 0 0 8px; } .set + h1 { margin-top: 34px; }
  .set { display: grid; grid-template-columns: minmax(0, 1fr) minmax(150px, auto); gap: 6px 24px; align-items: center; padding: 11px 0; border-bottom: 1px solid var(--line); } .set.tall { grid-template-columns: minmax(0, 1fr); }
  .txt p { font-size: .92em; max-width: 58ch; } .txt label { font-weight: 550; }
  .ctl { display: flex; align-items: center; justify-content: end; gap: 10px; flex-wrap: wrap; } .tall .ctl { display: grid; justify-content: stretch; justify-items: start; gap: 12px; } .tall .ctl > :global(*) { max-width: 100%; }
  .ctl > input[type='range'] { width: 190px; } output { font-variant-numeric: tabular-nums; color: var(--dim-text); min-width: 56px; text-align: end; } select { max-width: 290px; }
  input[type='color'] { width: 52px; height: 32px; padding: 0; border: 1px solid var(--line); border-radius: min(var(--r), 8px); background: none; cursor: pointer; } input[type='color']::-webkit-color-swatch-wrapper { padding: 3px; } input[type='color']::-webkit-color-swatch { border: 0; border-radius: min(var(--r), 6px); }
  code { font: .93em Consolas, monospace; } .copy { user-select: all; background: var(--soft); padding: 2px 7px; border-radius: 5px; overflow-wrap: anywhere; }
  .lever { appearance: none; width: 46px; height: 26px; margin: 0; border-radius: 8px; background: color-mix(in srgb, var(--text) 26%, var(--bg)); position: relative; cursor: pointer; transition: background .2s; } .lever::after { content: ''; position: absolute; inset-block: 3px; inset-inline-start: 3px; width: 18px; border-radius: 5px; background: var(--bg); transition: transform .22s cubic-bezier(.2, 1.4, .4, 1); } .lever:checked { background: var(--accent); } .lever:checked::after { transform: translateX(22px); background: var(--on-accent); } :global([dir=rtl]) .lever:checked::after { transform: translateX(-22px); }
  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; width: 100%; } .themes button { display: grid; gap: 8px; padding: 9px; text-align: start; border: 2px solid var(--line); font-size: .93em; } .themes button:hover { border-color: var(--text); } .themes button[aria-pressed='true'] { border-color: var(--accent); } .themes i { display: grid; align-items: end; height: 34px; border-radius: 5px; overflow: hidden; } .themes u { height: 5px; width: 62%; }
  .eq { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); width: 100%; } .eq.off { opacity: .6; } .eq label { display: grid; justify-items: center; gap: 5px; font-size: .86em; } .eq input { writing-mode: vertical-lr; direction: rtl; height: 150px; width: 24px; } .eq output { min-width: 0; } .acts button[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
  .folder { display: flex; align-items: center; gap: 12px; width: 100%; } .folder span { flex: 1; overflow-wrap: anywhere; }
  .steps { margin: 0; padding-inline-start: 20px; display: grid; gap: 10px; width: 100%; } .steps .row { margin-top: 8px; }
  .ext { display: flex; align-items: center; gap: 12px; width: 100%; }
  .listening { outline: 2px solid var(--accent); }
  details { width: 100%; max-width: 64ch; } summary { cursor: pointer; } .a { background: none; padding: 0; min-height: 0; color: var(--link); text-decoration: underline; } .row { display: flex; gap: 8px; width: 100%; } .row input { flex: 0 1 360px; min-width: 0; } .row button { white-space: nowrap; flex: none; }
  .qr { display: flex; gap: 20px; flex-wrap: wrap; align-items: center; } .qr > div { flex: 1; min-width: 200px; display: grid; gap: 10px; justify-items: start; } .qr img { border-radius: 8px; display: block; } figure { margin: 0; text-align: center; }
  .banner { background: var(--panel); border-radius: var(--r); padding: 10px 14px; margin-bottom: 8px; }
  @media (max-width: 660px) { .wrap { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); } .menu { flex-direction: row; padding: 8px 10px; overflow-x: auto; } .menu input { margin: 0; flex: 0 0 130px; } .menu button { flex: none; } .menu p { display: none; } }
  @media (max-width: 1000px) { .set { grid-template-columns: minmax(0, 1fr); } .ctl { justify-content: start; } }
</style>
