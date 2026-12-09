# Player layout: the new YouTube Music player for everyone

## Why

YouTube Music gives some people the classic player bar (controls on the left) and others the newer one (controls in the middle). YouputDesk wants everyone on the new one by default, so it looks the same for everyone. People who prefer the classic player can still get it back.

## What we found

- YouTube Music sends each page a list of experiment flags (`ytcfg` → `EXPERIMENT_FLAGS`). The new player bar is behind `music_web_enable_wiz_miniplayer`.
- Switching that flag on before YouTube Music's code reads it gives a classic profile the new player (`ytmusic-wiz-player-controls`), with no classic shuffle button. This was tested on a signed-out test profile on 2026-12-09.
- Wrapping `ytcfg` in an accessor broke the page. The fix may only touch the flag list.

## Design (approved: "Setting, New default")

- **Setting:** `ui.playerLayout: 'new' | 'auto'`, default `'new'`. It shows as **Player layout** in Settings → Window, a select with *New (default)* and *YouTube Music's choice*. The hint says it applies the next time YouTube Music loads.
- **Reading it in time:** the preload asks main for this one value at start with a small synchronous IPC (`ui:playerLayout`). The normal settings fetch is async and can arrive after YouTube Music has read its flags. Main answers only our own main frame.
- **Setting the flag:** for `'new'`, a self-contained main-world function (via `executeInMainWorld`) sets the flags in `ytcfg.data_.EXPERIMENT_FLAGS`. It runs:
  - once at preload start;
  - after every script the parser adds (a `MutationObserver`, disconnected at `DOMContentLoaded`);
  - after every later `ytcfg.set` call, by wrapping `set` as a plain function. No accessors.

  For `'auto'`, nothing is installed.
- **The flags to force** are a constant list (`NEW_PLAYER_FLAGS`), for now just `music_web_enable_wiz_miniplayer`.

## Found while testing

- **Repeat one read as "Repeat all" on the new bar.** `src/preload/page.ts` had two backspace characters where `\b` was meant (`/␈one␈|1/i`), so the label "Repeat one" never matched. It had been like this since the first commit. It's fixed, with tests in `tests/player-toggles.test.ts`. Forcing the new player would have handed this bug to everyone.
- **Turning shuffle on jumps to another song.** It happens on both bars, including with YouTube Music's own button, so it's YouTube Music's behaviour, not ours.

## Release

The next release's What's new should say the player changed for some people, and that Settings → Window → Player layout switches it back. Entries are added when the release is cut.

## Non-goals

- Forcing the classic layout (turning the flag off).
- Changing any other YouTube Music experiment.
- Switching layouts without reloading the page.

## If YouTube changes it

If the flag is renamed or removed, nothing breaks: people get what YouTube Music gives them, as today. The app already supports both player bars.

## Checks

- **Unit tests:** the flags are set when the config already exists, and after a later `ytcfg.set`. Nothing breaks without `ytcfg`. The setting default fills in for older settings files.
- **In the app:** a classic profile gets the new bar with *New*, and the classic bar with *YouTube Music's choice*. Shuffle, repeat, the mini player and the room controls work on the new bar.
