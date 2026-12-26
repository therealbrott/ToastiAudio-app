# ToastiAudio

A Windows music player for your own files, YouTube Music, Spotify and internet radio.

## Install

Download the newest `ToastiAudio-Setup` file from [Releases](https://github.com/therealbrott/ToastiAudio-app/releases/latest) and run it. It installs for your account only, so it needs no admin rights. Windows may warn about an unknown publisher because the installer is not signed. If you are happy to go ahead, choose **More info**, then **Run anyway**.

Then choose **Find music on this PC**, or drop files on the window.

## What it plays

| Source | How it plays | Needs |
| --- | --- | --- |
| Your files | MP3, FLAC, WAV, M4A, AAC, OGG, Opus and WebM play directly. WMA, AIFF, ALAC, APE, WavPack, TTA, DSD, AC3, DTS, AU, tracker modules (IT, XM, S3M, MOD, MO3) and game music (NSF, SPC, VGM) are converted once, then reused. | Nothing |
| YouTube Music | YouTube's own embedded player. A **Music / Video** switch above the cover hides or shows the video, and YouTube may show ads. | Internet |
| Spotify | Search and playlists come from Spotify. ToastiAudio plays your own file or the YouTube Music version, so the Spotify app stays closed. You can also use Spotify's web player, which works with a free account, or Spotify's own player or app with Premium. A song Spotify cannot play comes from YouTube Music instead. A song YouTube Music does not have plays from Spotify's web player: sign in to it once when ToastiAudio asks, and a free account is enough. | The setup below |
| Radio | Station search, or paste a stream link. | Internet |

Playlists: open M3U, M3U8, PLS, XSPF and CUE files, or paste a YouTube or Spotify playlist link. Save any playlist as M3U8. A CUE file opens the audio it points to but does not split it into tracks. MIDI files are not supported.

The equaliser, crossfade and speed settings change your own files and radio. Spotify and YouTube do not let other apps change their sound.

## Spotify

You sign in on Spotify's page with your own account, and ToastiAudio never sees your password. Spotify first needs a Client ID, which names the app rather than a person:

1. Someone with Premium creates an app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard), with **Web API** ticked and the redirect URI `http://127.0.0.1:43879/callback`.
2. They add up to five friends under **User Management** and share the Client ID with them.
3. Each person pastes it in **Settings, Advanced, Streaming** and chooses **Connect Spotify**.

No Client ID? **Settings, Advanced, Streaming, Open Spotify data file** reads the zip Spotify sends when you ask for your [account data](https://www.spotify.com/account/privacy/).

Spotify asks you to sign in again about every 180 days.

### Spotify's web player, on a free account

Under **Settings, Advanced, Streaming**, set **Play Spotify songs with** to **Spotify's web player, hidden**, open the Spotify window once to sign in, then close it. It runs out of sight in the Edge or Chrome on your PC, with its own sign-in and its own extensions. It can use 1 GB of memory, and free accounts still get Spotify's adverts.

### Spotify's own player, on Premium

This needs your own Premium account. Under **Settings, Advanced, Streaming**, set **Play Spotify songs with** to **Spotify's own player (Premium)**, then follow the three steps there. ToastiAudio downloads [Spotify Soloist](https://developer.spotify.com/documentation/soloist) from Spotify, and you make your own key for it. Do not share the key.

## Updates

ToastiAudio checks for a new version when it opens and installs it when you close the app. Under **Settings, Advanced, Updates** you can make it only tell you, or turn that off. You can also turn on a slice of toast that pops up when an update is ready, counts down 5 seconds and restarts the app. You can cancel it, and pointing at it stops the count.

## YouTube Music playlists

Turn on **Settings, Advanced, Streaming, Show YouTube Music playlists** and paste the link of any Public or Unlisted playlist. It appears in the sidebar and is read again each time you open it. No sign-in is needed.

For private playlists and your liked music, **Settings, Advanced, Experimental, Sign in to YouTube Music** connects your own account. It needs a free key that you make at Google, and the steps are shown there. ToastiAudio can only read your account, and the key stays on your PC, encrypted.

## Sharing

Right-click a song and choose **Copy song link**. Spotify songs give a Spotify link, and YouTube songs a YouTube Music link. Spotify playlists also have **Copy YouTube Music link**, which makes a link that plays up to 50 of their songs there, with no account needed. YouTube makes these lists temporary, so press Save on YouTube Music to keep one.

## Likes and shuffle

Press the heart to like a song. If Spotify is connected, your likes and Spotify's Liked Songs stay the same. If you connected before 0.2.4, Spotify asks for your OK once more. You can turn this off under **Settings, Advanced, Streaming**.

Shuffle spreads artists out and leaves songs you just heard for later. Press it a second time for smart shuffle, which adds a new song after every three of yours. Liking a song brings similar ones forward, and skipping a new song early keeps that artist away. New songs play from YouTube Music, so on an older PC you can limit it to your own songs under **Settings, Advanced, Playback**.

## Mini player

The button at the bottom right (bottom left in Arabic) makes the window small. There are three styles: a small app with your list, the cover with controls, and a slim bar.

## Windows media controls and shortcuts

ToastiAudio shows the song, artist and cover in the Windows media controls, so media keys and taskbar widgets can control it. Shortcuts that work from other programs are off until you turn them on under **Settings, Advanced, Shortcuts**. Keys and mouse buttons inside the window are under **Settings, Advanced, Keys and mouse**.

## Browser extensions

**Settings, Advanced, Streaming** can add SponsorBlock to the YouTube player, or your own unpacked extension. uBlock Origin Lite does not work in the engine ToastiAudio runs on.

## Lyrics and captions

Lyrics come from inside the file, then from an LRC, TTML or TXT file with the same name beside it (or in a `lyrics` folder), then from [LRCLIB](https://lrclib.net). You can limit this to your files or turn it off.

Auto captions are under **Settings, Advanced, Experimental** and are off by default. They run Whisper on your PC and download a model the first time. Singing is hard to transcribe, so expect mistakes.

## Arabic / العربية

Choose **العربية** under **Settings, Main settings, Language / اللغة**. The whole app switches at once and reads from right to left, and so do the tray menu and the phone remote. Your music keeps playing.

## Search and artists

Search forgives spelling. In Arabic, أ إ آ ا count as the same letter, and so do ة and ه, and ى and ي. عمرو دياب finds Amr Diab, and 3amr diab finds عمرو دياب. If nothing fits, it tries swapped letters, typos, missing spaces and a keyboard left in the other language, and offers to search YouTube Music.

Spotify songs are matched to YouTube Music and to your own files even when one title is in Arabic and the other in English letters, such as أزمة مجتمع and Azmet Mogtama3. The artist and the length have to fit too.

Streaming searches keep loading as you scroll. When YouTube Music runs out of songs, videos follow.

The Artists page shows an artist once, even when your files spell the name in different ways. Open one, or right-click any song and choose **Songs by**, to see their songs on this PC, on YouTube Music, or on Spotify if it is connected. You can turn the joining off under **Settings, Advanced, Music folders**.

## Older PCs

Low-power mode turns itself on when a PC has 4 or fewer threads or under 7 GB of memory. It removes the visualiser, blur and heavy animation. You can force it on or off under **Settings, Advanced, App**.

## Phone remote

Turn it on under **Settings, Advanced, Phone remote** and scan the code while your phone is on the same Wi-Fi. See [docs/ROADMAP.md](docs/ROADMAP.md) for what comes next.

## What leaves your PC

| Service | What it receives | Turn it off |
| --- | --- | --- |
| Spotify | If connected: your searches, and the songs you like | Settings, Advanced, Streaming |
| YouTube Music | With smart shuffle on: the title and artist of songs it finds similar ones for | Settings, Advanced, Playback |
| Google | Only if you sign in to YouTube Music: requests for your playlists and liked music | Off by default |
| LRCLIB | Title, artist, album and length of the song you play | Settings, Lyrics |
| Deezer | Title and artist of songs with no album or art | Settings, Music folders |
| YouTube, Spotify, Radio Browser | Your searches and what you play there | Do not use them |
| GitHub | A check for new versions, and the SponsorBlock download if you add it | Settings, Updates |
| SponsorBlock | Which YouTube video you play, as a shortened code | Off by default |
| Hugging Face | A model download, never your audio | Auto captions are off by default |

There are no accounts, analytics or ads in ToastiAudio itself.

## Keys

You can change these in settings.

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
| [therealbrott](https://github.com/therealbrott) | The idea, the direction, coding, the feature choices and trying it on a real PC | About 40% |
| Claude | Writing and testing the code | About 60% |

The roles and shares are as therealbrott describes them.

## License

Copyright © 2026 therealbrott. Licensed under [GPL v3](LICENSE), with required credit.

- **You can** use it for anything, at home or at work, and share or change it.
- **If you share it or your own version,** share the source code under the same license, and keep the credit written in [NOTICE.md](NOTICE.md).
- **Please don't sell it.** ToastiAudio is free. This is a request, not a rule.

NOTICE.md also lists the software it's built on. Versions up to 0.2.4 were released under the MIT license.
