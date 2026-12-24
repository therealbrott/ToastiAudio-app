# ToastiAudio

A Windows music player for your own files, YouTube Music, Spotify and internet radio.

## Install

Download the newest `ToastiAudio-Setup` file from [Releases](https://github.com/therealbrott/ToastiAudio-app/releases/latest) and run it. It installs for your account only, so it needs no admin rights. Windows may warn about an unknown publisher because the installer is not signed. If you are happy to go ahead, choose **More info**, then **Run anyway**.

Then choose **Find music on this PC**, or drop files on the window.

## What it plays

| Source | How it plays | Needs |
| --- | --- | --- |
| Your files | MP3, FLAC, WAV, M4A, AAC, OGG, Opus and WebM play directly. WMA, AIFF, ALAC, APE, WavPack, TTA, DSD, AC3, DTS, AU, tracker modules (IT, XM, S3M, MOD, MO3) and game music (NSF, SPC, VGM) are converted once, then reused. | Nothing |
| YouTube Music | YouTube's own embedded player. The video stays visible, and YouTube may show ads. | Internet |
| Spotify | Search and playlists come from Spotify. ToastiAudio plays your own file or the YouTube Music version, so the Spotify app stays closed. You can switch to the Spotify app in settings, which needs Premium. | The setup below |
| Radio | Station search, or paste a stream link. | Internet |

Playlists: open M3U, M3U8, PLS, XSPF and CUE files, or paste a YouTube or Spotify playlist link. Save any playlist as M3U8. A CUE file opens the audio it points to but does not split it into tracks. MIDI files are not supported.

The equaliser, crossfade and speed settings change your own files and radio. Spotify and YouTube do not let other apps change their sound.

## Spotify

You sign in on Spotify's page with your own account, and ToastiAudio never sees your password. Spotify first needs a Client ID, which names the app rather than a person:

1. Someone with Premium creates an app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard), with **Web API** ticked and the redirect URI `http://127.0.0.1:43879/callback`.
2. They add up to five friends under **User Management** and share the Client ID with them.
3. Each person pastes it in **Settings, Streaming** and chooses **Connect Spotify**.

No Client ID? **Settings, Streaming, Open Spotify data file** reads the zip Spotify sends when you ask for your [account data](https://www.spotify.com/account/privacy/).

Spotify asks you to sign in again about every 180 days.

## Updates

ToastiAudio checks for a new version when it opens and installs it when you close the app. You can make it ask first, or turn that off, under **Settings, Updates**.

## Lyrics and captions

Lyrics come from inside the file, then from an LRC, TTML or TXT file with the same name beside it (or in a `lyrics` folder), then from [LRCLIB](https://lrclib.net). You can limit this to your files or turn it off.

Auto captions are under **Settings, Experimental** and are off by default. They run Whisper on your PC and download a model the first time. Singing is hard to transcribe, so expect mistakes.

## Older PCs

Low-power mode turns itself on when a PC has 4 or fewer threads or under 7 GB of memory. It removes the visualiser, blur and heavy animation. You can force it on or off under **Settings, App**.

## Phone remote

Turn it on under **Settings, Phone remote** and scan the code while your phone is on the same Wi-Fi. See [docs/ROADMAP.md](docs/ROADMAP.md) for what comes next.

## What leaves your PC

| Service | What it receives | Turn it off |
| --- | --- | --- |
| LRCLIB | Title, artist, album and length of the song you play | Settings, Lyrics |
| Deezer | Title and artist of songs with no album or art | Settings, Music folders |
| YouTube, Spotify, Radio Browser | Your searches and what you play there | Do not use them |
| Hugging Face | A model download, never your audio | Auto captions are off by default |

There are no accounts, analytics or ads in ToastiAudio itself.

## Keys

| Key | Does |
| --- | --- |
| Space | Play or pause |
| Ctrl + Left, Right | Previous, next |
| Shift + Left, Right | Skip back, forward |
| Ctrl + Up, Down | Volume |
| S, R, M, L | Shuffle, repeat, mute, lyrics |
| Ctrl + F | Search |
| F11 | Full screen |

## Build it yourself

```
npm install
npm install-scripts approve electron-winstaller ffmpeg-static
npm start
npm run dist
```

`npm run dist` puts the installer in `release`.

## Who made it

| Who | Did what | Share of the work |
| --- | --- | --- |
| [therealbrott](https://github.com/therealbrott) | The idea, the direction, the feature choices and trying it on a real PC | About 40% |
| Claude | Writing and testing the code | About 60% |

The shares are therealbrott's own estimate.

The code is MIT licensed. The installer includes [FFmpeg](https://ffmpeg.org), a separate program under the GPL.
