# Phone linking and remote control

## Works now: remote on the same Wi-Fi

ToastiAudio runs a small web server (`src/main/remote.js`) that serves one page (`src/remote/index.html`). It is off until you turn it on. The QR code carries a random 192-bit token in the part of the link after `#`, which browsers do not send to servers. Every request needs the token, wrong guesses are limited, and **Disconnect all phones** replaces it.

| Call | Purpose |
| --- | --- |
| `GET /api/events?t=token` | Live state: song, position, volume, next 20 songs, theme colours |
| `POST /api/cmd` | `toggle`, `next`, `prev`, `seek`, `volume`, `shuffle`, `repeat`, `jump`, `play`, `queue` |
| `GET /api/search?q=` | Search the library |
| `GET /api/cover?id=` | Album art for a library song |

Any future phone app can use the same calls. Traffic is plain HTTP, so it is meant for a home network you trust.

## Step 1: more from the remote

- Lyrics that follow along on the phone.
- Browse albums, artists and playlists, not only search.
- Search YouTube Music, Spotify and radio from the phone.
- A name for each phone, so one can be disconnected without the others.

## Step 2: play on the phone

- Send library songs to the phone, using the same file and conversion code the PC uses (`src/main/media.js`), behind the same token.
- A switch for where sound comes out: PC, phone or both.
- Only for your own files. Spotify and YouTube have their own phone apps.

## Step 3: away from home

- Easiest and safest: install Tailscale on the PC and phone. The remote already listens on that connection, so its address only needs to be offered as a second QR code.
- Later, if friends want it without Tailscale: a small relay that both sides connect out to, with messages encrypted from end to end so the relay cannot read them. This costs money to run and needs a security review first.
- Not planned: opening a port on the router. The remote uses plain HTTP and should not face the internet.

## Step 4: installable phone app

- Phones only allow full install, lock-screen controls and offline use over HTTPS. Tailscale can supply a certificate, which makes the page installable without an app store.
- A wrapped Android app if lock-screen controls matter most.

## Listening together

Friends hear the same song at the same time by sharing the song's identity and position, not the sound. Each person plays their own copy or the same YouTube link. This builds on the relay in step 3.
