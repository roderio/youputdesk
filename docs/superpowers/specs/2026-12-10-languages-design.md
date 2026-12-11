# Languages: Turkish, Sorani Kurdish and Arabic

## Why

YouputDesk's own text is English only. People who use YouTube Music in Turkish, Kurdish or Arabic get a mix: YouTube Music in their language, with YouputDesk's panels, tray and menus in English. This change lets YouputDesk speak their language too, starting with Turkish, Sorani Kurdish and Arabic.

## Decided

- **Kurdish means Sorani** (Central Kurdish, `ckb`), in Arabic script and laid out right to left.
- **By default, YouputDesk follows YouTube Music's language.**
- **The translations live in typed message tables in code** (approach 1 below).

## Approaches

1. **Typed message tables in code (picked).** `src/shared/i18n/en.ts` sets the shape. `tr.ts`, `ckb.ts` and `ar.ts` must match it, so `npm run typecheck` fails if a language is missing a string. There is no new dependency, and main, the preload and the small windows all use it the same way.
2. **The i18next library with JSON files.** Plural rules are built in and the format is familiar. But it adds a dependency to every bundle, typecheck can't see the keys, and a missing string quietly falls back to English.
3. **Hand-rolled JSON loaded at runtime.** This is the easiest for outside translators. But nothing checks it at build time, and each process needs its own loading code.

## Goals

- All of YouputDesk's own text can be shown in English, Turkish, Sorani or Arabic:
  - the overlay panels and modals (`src/preload/overlay/`);
  - the toasts (`src/preload/actions.ts` and the other toast and banner text in the preload);
  - What's new;
  - the tray menu and tooltip, the App menu, dialogs and notifications;
  - the mini player, the offline screen and the updater window;
  - the shortcut names and the built-in theme names.
- Sorani and Arabic lay out right to left.
- Changing the language takes effect at once, with no restart.

## Non-goals

- Translating YouTube Music itself, or song, artist and album names.
- Translating the website, the privacy policy page and the README.
- Translating developer-only text: logs, DevTools messages and error stack traces.
- Changing the direction of Windows' native menus. They follow the system, and Electron can't flip them, so only their text changes.
- Other languages for now, though adding one later should mean one new file plus its entry in the list.

## Anti-goals

- A translation that reads like a machine wrote it, or that's longer and wordier than the English. The house style still applies: plain, short and concrete.
- English bleeding through: a string someone forgot, showing up in English inside a Turkish panel.
- Breaking the English UI while making room for right to left.

## Design

### The setting

- Add `ui.language: 'auto' | 'en' | 'tr' | 'ckb' | 'ar'`, default `'auto'`. `withDefaults` fills it in for older settings files.
- The picker is the first row of Settings, called **Language**. Its first option is *YouTube Music's language*. The other options show each language in its own name and script: English, Türkçe, کوردی, العربية.

### Which language `'auto'` means

- `page.ts` already runs in YouTube Music's page. It reads `ytcfg.get('HL')` once the config exists and sends it to main.
- Main keeps the last value it saw in a new main-only key, `ytm.language`. That way the tray, the App menu and the offline screen use it before the page has loaded.
- `'auto'` resolves in this order:
  1. YouTube Music's language, if it's one we have. Only the language part counts, so `tr-TR` means `tr`.
  2. Otherwise, before YouTube Music has ever loaded, the first supported language in `app.getPreferredSystemLanguages()`.
  3. Otherwise, English.
- YouTube Music has no Kurdish interface, so Sorani is always picked by hand.
- One pure function, `resolveLanguage(setting, ytmHl, systemLanguages)`, makes this choice. Main resolves the language and sends the result to the overlay and the small windows, so every surface agrees.

### Message tables

- `src/shared/i18n/en.ts` exports `en`, a nested object grouped by surface: `settings`, `room`, `lyrics`, `themes`, `eq`, `shortcuts`, `modals`, `toasts`, `tray`, `menu`, `dialogs`, `mini`, `offline`, `updater` and `whatsNew`. Its type is `Messages`.
- `tr.ts`, `ckb.ts` and `ar.ts` are typed `Messages`, so typecheck catches a missing or extra key.
- A string with a value in it is a small function, for example `(n: number) => string`. Each language writes its own plural logic. Arabic has six plural forms, and `Intl.PluralRules('ar')` picks between them.
- `src/shared/i18n/index.ts` holds:
  - `LANGUAGES` (id, native name, `rtl` flag);
  - `messages(lang)`;
  - `isRtl(lang)`;
  - `resolveLanguage(...)`;
  - `formatNumber(lang, n)`.
- Arabic and Sorani use Western digits (0–9). That matches the key names, the times shown next to them, and YouTube Music. *(my call)*

### Using it

- **Overlay (Preact):** the preload store keeps the resolved `language`, and a `useT()` hook returns its table. Components read `t.settings.playback.title`, so a language change re-renders them.
- **Other preload code** (toasts in `actions.ts`, the ad banner, the room toasts) calls `currentMessages()` from the store when it builds a message.
- **Main:** `m()` returns the current table. When the language changes, main rebuilds the tray menu and the App menu, and sends the new language to the mini player, offline and updater windows.
- **Small windows** (mini, offline, updater): each gets its language from its preload by IPC. At startup it sets `<html lang dir>` and fills its text from the shared table, so the hard-coded English in the HTML goes away. On a change it fills the text again.
- **Shortcuts and themes:** `ACTIONS[id].label` and the built-in theme names move into the tables, keyed by id. The names of user-made themes stay as written. Brand names (YouTube Music, AMOLED, YouputDesk, Discord) aren't translated.
- **Discord status:** its text ("Paused · …", the button labels) follows the user's language, since it's the user's own status. *(my call)*

### What's new

- Each note's `title` and `text` become `{ en: string } & Partial<Record<'tr' | 'ckb' | 'ar', string>>`. English is required. A missing language shows the English text. *(decided: English fallback allowed)*
- All 11 existing releases get translated now. Later releases may ship with English only for some languages. A test still makes sure every note has English and no language is left as an empty string.

### Right to left

- When the resolved language is Sorani or Arabic, both overlay shadow roots and the small windows' `<html>` get `dir="rtl"` and the right `lang`.
- The overlay styles switch from `left`/`right` to start and end. That means `inset-inline-*`, `margin-inline-*`, `padding-inline-*`, `text-align: start` and `border-inline-*`. Switches, sliders' value labels, chevrons and the room menu then mirror on their own. Icons that point a way (next, previous, back, open-in-new) get a `.flip` class that mirrors them in right to left. Play/pause, the EQ's vertical sliders and the seek bar's direction stay as they are, matching YouTube Music.
- **The drawer opens on the same side as our toolbar buttons, wherever YouTube Music put its top bar.** It follows YouTube Music's own direction (`document.dir`), not ours. So Arabic YouputDesk on an English YouTube Music keeps the drawer on the right, with its contents right to left. *(my call)*
- Fonts: the overlay's font stack gains Segoe UI and Noto Sans Arabic as fallbacks, so Arabic and Sorani letters (ڕ ۆ ێ ڵ) render cleanly on Windows and on Linux with Noto installed.

## Tests

- **Tables:** every language has the same keys as English. No string is empty. Every function returns a non-empty string for 0, 1, 2, 3, 11 and 100.
- **Arabic plurals:** spot checks of the forms for 0, 1, 2, 3, 11 and 100.
- **`resolveLanguage`:** the explicit setting wins. With `'auto'`, YouTube Music's `tr-TR` gives `tr`, and an unsupported `de` falls back to the system language, then English. `ckb` from the system list is honoured.
- **Settings:** an older settings file gets `ui.language: 'auto'`.
- **What's new:** every note has English, no translation is empty, and a missing language falls back to English.
- **Overlay (jsdom):** SettingsPanel rendered in Turkish shows a Turkish heading. In Arabic, the shadow host has `dir="rtl"`.
- **Small windows:** the offline screen's text and `dir` follow the language passed in.
- **No leftover English:** a check that the overlay `.tsx` files have no capitalised English text between JSX tags outside `i18n`, with a short allowlist for brand names.

## Checks in the app

Run a separate profile (`YOUPUTDESK_PROFILE=lang-test npx electron .`) and check:

- Each language in Settings: the panels, a toast, What's new, the tray menu, the App menu, the mini player and the offline screen.
- Arabic and Sorani for right to left, with screenshots.
- `'auto'`, by setting the test profile's YouTube Music language to Turkish.

## Left to the builder

- Exact key names and grouping inside the tables.
- How a component gets parameters into a sentence, as long as word order is left to each language.
- Wording within the house style.

## Review of the text

Claude writes the Turkish, Sorani and Arabic text. The user checks the Sorani and Arabic before release. All the UI text sits in `src/shared/i18n/{tr,ckb,ar}.ts`, and the What's new text sits in `src/shared/whats-new.ts`, so the review needs only those files.

Design approved on 2026-12-10.
