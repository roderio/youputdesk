# Privacy

YouputDesk has **no accounts, no analytics and no telemetry**. Its only server is the optional Listening Rooms relay,
which is used just while you're in a room and keeps nothing after it ends. Nothing about you is collected by the
people who make it.

## What stays on your PC

Everything YouputDesk keeps is stored in your user profile: `%APPDATA%\YouputDesk` on Windows and
`~/.config/YouputDesk` on Linux. The Windows portable version uses a `YouputDesk-data` folder next to the exe
instead.

| What | Why |
| --- | --- |
| Your Google sign-in (cookies) | So you stay signed in to YouTube Music. Encrypted with Windows (DPAPI), so only your Windows account on this PC can use it. On Linux it's encrypted with your desktop's keyring (GNOME Keyring or KWallet); without a keyring, Chromium only obfuscates it |
| Settings, themes, EQ presets, shortcuts | Your preferences |
| Lyrics cache | Lyrics you've already viewed (from lrclib.net and Unison), so they load instantly and work offline |
| Listening history | Only if **Listening stats** is on (off by default): the songs you play, when, and for how long, for the Stats panel. It's never sent anywhere. A recap card is a picture made on your PC; it goes only where you share it. To erase just this, open Settings and use **Stats → Delete listening history** |
| Window and mini player position | To reopen where you left it |

## What goes where

| Service | When | What it receives |
| --- | --- | --- |
| **YouTube Music / Google** | Always. YouputDesk is a window onto music.youtube.com | The same as using YouTube Music in a browser. Governed by [Google's privacy policy](https://policies.google.com/privacy) |
| **lrclib.net** | Only if **Online lyrics** is on, when you view lyrics for a song that isn't cached | The song title, artist, album and length. Nothing about you |
| **unison.betterlyrics.org** | Only if **Online lyrics** and **Word-by-word lyrics** are on: when you view lyrics for a song Unison hasn't been asked about yet, when you press **Try again**, and about once a week for songs you view again, to check their saved lyrics | The song's YouTube video ID. Nothing about you |
| **Discord** | Only if **Show what I'm listening to on Discord** is on (off by default) | The current song, artist and cover, sent to the Discord app on your PC, which shows it on your profile |
| **YouputDesk rooms relay** (Cloudflare Workers) | Only if **Listening rooms** is on, while you're in a room | A random ID for this app (others in the room see only an ID made from it for that room, which can't be turned back into it), the name you choose, and the room's songs (YouTube video ID, title, artist, length), queue and playback (play, pause, position, ads). Also votes (to skip a song or go on without someone) and whether you're listening on your own. Kept only while the room exists; nothing is logged |
| **YouTube Music / Google**, for adding a playlist to a room | Only when you add a playlist, album or song to a room from YouTube Music's menus | The app asks YouTube Music for that playlist's songs, as you, from YouTube Music's page, like YouTube Music itself does. Nothing goes anywhere else |
| **GitHub** | Only if **Automatic updates** is on (installed version only) | A request for the latest version number, then the update download |

None of the optional features run until you've made your choice on the privacy screen shown the first time
YouputDesk opens. Change them anytime in **Settings → Privacy**.

YouputDesk also blocks YouTube Music from using your camera, microphone, location or connected devices.

## Deleting your data

- **Settings → Privacy → Delete all my data** signs you out and erases everything listed above.
- **Uninstalling** YouputDesk on Windows (Settings → Apps) removes the app and all of its data. On Linux,
  uninstalling leaves `~/.config/YouputDesk`; delete that folder to remove your data.
- For the portable version, delete the exe and its `YouputDesk-data` folder.
