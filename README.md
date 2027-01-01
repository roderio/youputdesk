<div align="center">

<img src="resources/icon.png" width="96" alt="YouputDesk logo">

# YouputDesk

**A desktop app for YouTube Music on Windows and Linux (beta)**, with an equalizer, synced lyrics, themes, a mini player and global hotkeys.

[![Latest release](https://img.shields.io/github/v/release/roderio/youputdesk?label=release)](https://github.com/roderio/youputdesk/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/roderio/youputdesk/total)](https://github.com/roderio/youputdesk/releases)
[![CI](https://github.com/roderio/youputdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/roderio/youputdesk/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/github/license/roderio/youputdesk)](LICENSE)

### [⬇ Download](https://github.com/roderio/youputdesk/releases/latest) · [Website](https://roderio.github.io/youputdesk/)

<img src="docs/screenshots/demo.gif" width="800" alt="YouputDesk: equalizer, synced lyrics and the mini player">

</div>

YouputDesk runs the real music.youtube.com, so Google sign-in, your library and Premium all work as usual.
It then adds what the browser tab can't do:

- **Equalizer**: 10 bands, presets, bass boost, loudness normalization and a limiter so boosts never distort
- **Smooth transitions**: songs fade out at the end and the next one fades in, and silent endings are skipped
- **Synced lyrics**: word by word where [Unison](https://unison.betterlyrics.org) has them, line by line from [LRCLIB](https://lrclib.net) otherwise. Click a line to jump there
- **Full screen**: the cover, lyrics and controls, with your queue, search and playlists, or your room in a panel beside them
- **Tray and mini player**: keeps playing when closed; a small always-on-top player you can drag anywhere
- **Windows integration**: taskbar play/pause buttons and progress, media keys and the Windows media overlay

| | |
| --- | --- |
| **Themes**: built-in palettes, an "Album Art" theme that follows the cover, a theme editor, import/export | <img src="docs/screenshots/themes-panel.png" width="300" alt="Theme picker with AMOLED, Midnight, Sakura and other palettes"> |
| **Shortcuts**: in-app and global hotkeys, all rebindable, with conflict warnings (`Ctrl+/` lists them) | <img src="docs/screenshots/shortcuts-panel.png" width="300" alt="Shortcuts panel listing rebindable hotkeys"> |
| **Listening Rooms**: listen with friends in sync. Start a room, share the Join button on your Discord status or a link, and everyone hears the same song at the same moment, with a shared queue. Add songs, albums or whole playlists (50 at a time) from YouTube Music's right-click and ⋮ menus or from your own queue, and shuffle or repeat the room's queue. Members can vote to skip a song or go on without someone, you can listen on your own and press Catch up to rejoin. You choose who gets in and who controls playback | <img src="docs/screenshots/rooms-panel.png" width="300" alt="Room panel with three listeners, room settings and a shared queue"> |
| **Ad alerts and accessibility**: a banner and Windows notification when an ad plays, one-key skip when YouTube allows it, high contrast, reduced motion and screen reader announcements | <img src="docs/screenshots/settings-panel.png" width="300" alt="Settings panel with ad alerts and accessibility options"> |

Plus:

- **In your language**: English, Turkish, Kurdish (Sorani) and Arabic, right to left where needed. It follows
  YouTube Music's language unless you pick one in Settings
- **The new player for everyone**: YouTube Music's new player bar, with the controls in the middle, even if
  YouTube Music gave you the classic one. Settings → Window → Player layout switches back
- **Listening stats**: your top songs, artists and listening time by week, month and year, with a recap card to share.
  Off until you turn it on, and the history stays on your PC
- **Discord**: "Listening to…" status, with a Join room button while you're in a room
- **Private by default**: no accounts, no analytics, and nothing leaves your PC until you allow it

## Install

**Windows:** pick whichever you like. All of them work on Windows 10 and 11, on both Intel/AMD (x64) and ARM PCs.

**Installer** (recommended): download **`YouputDesk-Setup-<version>.exe`** from the
[latest release](https://github.com/roderio/youputdesk/releases/latest) and open it. It installs in a few
seconds without admin rights and updates itself.

**Scoop:**

```powershell
scoop bucket add roderio https://github.com/roderio/scoop-bucket
scoop install youputdesk
```

**winget:**

```powershell
winget install roderio.YouputDesk
```

New versions can take a few days to reach winget. The app updates itself either way.

**Portable:** download `YouputDesk-<version>-portable.exe` (or the smaller `-x64` / `-arm64` one for your PC)
and run it from anywhere, even a USB stick. It keeps its data in a `YouputDesk-data` folder beside the exe and
doesn't update itself. Your Google sign-in is encrypted for your Windows account, so on another PC you'll be
asked to sign in again.

To uninstall, go to Windows Settings → Apps (or `scoop uninstall youputdesk`). Uninstalling also
removes all of YouputDesk's data.

### Linux (beta)

For x64 and ARM64 (`arm64`/`aarch64`) PCs. Download from the
[latest release](https://github.com/roderio/youputdesk/releases/latest):

**.deb** (recommended on Ubuntu, Debian and Mint): download `youputdesk_<version>_amd64.deb` (or `_arm64.deb`)
and install it:

```sh
sudo apt install ./youputdesk_*_amd64.deb
```

It updates itself, and asks for your password to install each update.

**AppImage** (other distros): download `YouputDesk-<version>-<arch>.AppImage`, make it executable and run it:

```sh
chmod +x YouputDesk-*.AppImage
./YouputDesk-*.AppImage
```

It updates itself. From version 0.5.5 on, the AppImage no longer needs FUSE 2 (`libfuse2`); earlier
versions do (`libfuse2t64` on Ubuntu 24.04).

Why the .deb on Ubuntu: Ubuntu 24.04 and later block what Chromium's sandbox needs unless an app ships a
security profile. The .deb installs one; an AppImage can't, so it starts without the sandbox there, and
YouputDesk tells you so once. The sandbox is what keeps a malicious web page from reaching your files.

Linux support is new and hasn't been tried on every desktop yet. If something doesn't work, please
[open an issue](https://github.com/roderio/youputdesk/issues/new/choose). Known limits: GNOME only shows a
tray icon with the AppIndicator extension (so "Close to tray" starts off on Linux), global hotkeys on Wayland
need a desktop that supports the GlobalShortcuts portal, and Discord status may not reach Discord installed as
a Flatpak or Snap.

To uninstall, delete the AppImage or run `sudo apt remove youputdesk`. Your data stays in
`~/.config/YouputDesk`; delete that folder to remove it too.

## FAQ

**Windows says "Windows protected your PC". Is it safe?**
The installer isn't code-signed yet, so SmartScreen doesn't recognize it. Click **More info → Run anyway**.
Releases are built only by GitHub Actions from this public source code, and they'll be signed through the
SignPath Foundation once the project's application is approved (see the
[code signing policy](#code-signing-policy)). Installing with Scoop skips this dialog.

**Does YouTube Music Premium work?**
Yes. It's the real YouTube Music website, so signing in with your Google account works as it does in a browser.

**Why not just use the browser or the installable web app?**
They can't add an equalizer, synced lyrics, global hotkeys, a tray mini player, ad alerts or Discord status.
YouputDesk adds them without changing anything about your account.

**Does it block ads?**
No. It tells you when an ad starts and lets you skip with one key when YouTube shows a Skip button.

**Something broke after YouTube Music changed. What now?**
[Open an issue](https://github.com/roderio/youputdesk/issues/new/choose). YouTube Music changes its page
from time to time, and fixes reach installed copies through the automatic updater.

## Privacy & security

No accounts, no analytics, no tracking. The first time it opens, YouputDesk asks which optional features
may talk to other services (Discord status, online lyrics, update checks, listening rooms), and nothing is
sent until you choose. See [PRIVACY.md](PRIVACY.md) for exactly what goes where, and [SECURITY.md](SECURITY.md) for how the
app is hardened and how to report a vulnerability.

If Google ever refuses sign-in ("This browser or app may not be secure"), press `Alt` →
**App → Sign-in identity** and try another option.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to build and run
it locally, and [Discussions](https://github.com/roderio/youputdesk/discussions) for questions and shared themes.
To improve a translation or add a language, start with the [translation glossary](docs/translations.md).
If you like YouputDesk, a ⭐ helps other people find it.

## Code signing policy

Free code signing for Windows releases is provided by [SignPath.io](https://about.signpath.io), with a
certificate from the [SignPath Foundation](https://signpath.org). *(Application pending: releases are unsigned
until it's approved.)*

- Only release builds made by GitHub Actions from this repository's tagged commits are signed. Nothing built
  on a personal machine is.
- Committers and reviewers: [roderio](https://github.com/roderio)
- Approvers: [roderio](https://github.com/roderio)
- Every team member uses multi-factor authentication for GitHub and SignPath.

**Privacy:** this program will not transfer any information to other networked systems unless specifically
requested by the user or the person installing or operating it. The optional features that contact other
services (Discord status, online lyrics, update checks) stay off until you allow them on first launch. See
[PRIVACY.md](PRIVACY.md).

## Disclaimer

YouputDesk is an independent open-source project. It is not affiliated with, endorsed by or sponsored by
Google LLC or YouTube. YouTube and YouTube Music are trademarks of Google LLC.
