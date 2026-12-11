# Languages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** YouputDesk's own text can be shown in English, Turkish, Sorani Kurdish (`ckb`) or Arabic. The default follows YouTube Music's language, and Sorani and Arabic lay out right to left.

**Architecture:** Typed message tables live in `src/shared/i18n/`. English is the shape, and the other languages match it. Main works out which language to use from the setting, YouTube Music's `HL` and the system languages, then pushes it to the page overlay and the small windows. Shared pure functions that return text take a messages argument, which defaults to English.

**Tech Stack:** Electron 45, electron-vite, TypeScript, Preact, vitest (with jsdom).

**Spec:** `docs/superpowers/specs/2026-12-10-languages-design.md`

## Global Constraints

- Languages: `type Lang = 'en' | 'tr' | 'ckb' | 'ar'`. The setting `ui.language: 'auto' | Lang` defaults to `'auto'`.
- Native names in the picker: English, Türkçe, کوردی, العربية. The first option is *YouTube Music's language*.
- Right to left: `ckb` and `ar`.
- Digits: Western (0–9) in every language. Format numbers with `Intl.NumberFormat(lang + '-u-nu-latn')`.
- Not translated: brand names (YouTube Music, YouputDesk, Discord, AMOLED, LRCLIB, Unison), key names (Ctrl, Alt, Shift, Win, Super), song data, logs.
- What's new: English is required, and a missing language falls back to English.
- House style for every language: plain, short and concrete, no longer than the English.
- No new dependencies.
- No commits, pushes or pull requests until the user asks (standing rule). Work stays uncommitted on `feature/languages`.
- Tests: `npx vitest run --dir tests`. Typecheck: `npm run typecheck`. Build: `npx electron-vite build`.

## Review Focus

1. **The language changes while a panel, toast or small window is open.** Everything updates without a reload, and the tray and App menu are rebuilt. *(Task 2 test: `language.test.ts` "notifies on ui.language and ytm.language changes")*
2. **YouTube Music reports a tag we don't have (`de`, `pt-BR`), an empty one, or junk from the page.** Main stores only a short `[a-z]{2,3}(-[A-Za-z0-9]+)*` tag, and resolution falls back without crashing. *(Task 1 test: `resolveLanguage` cases. Task 2 test: `cleanHl` rejects junk.)*
3. **Sentences with numbers and names in Arabic and Sorani** (plurals, word order). Each language builds its own sentence through a function, and Arabic uses all six plural forms. *(Task 7 test: functions return non-empty text for 0, 1, 2, 3, 11, 100, and Arabic plurals are spot-checked.)*
4. **Settings from an older version** have no `ui.language` or `ytm`. `withDefaults` fills them in. *(Task 1 test in `settings.test.ts`)*
5. **Right to left mixed with left-to-right song titles and key names.** Song titles and `<Keys>` get `dir="auto"` / `dir="ltr"`, so "Ctrl+Alt+L" doesn't turn into "L+Alt+Ctrl". *(Task 6 test: `Keys` renders with `dir="ltr"`.)*

---

### Task 1: i18n core and the setting

**Files:**
- Create: `src/shared/i18n/index.ts`, `src/shared/i18n/en.ts`, `src/shared/i18n/tr.ts`, `src/shared/i18n/ckb.ts`, `src/shared/i18n/ar.ts`
- Modify: `src/shared/settings.ts` (add `ui.language`, main-only `ytm: { language: string }`, defaults)
- Test: `tests/i18n.test.ts`, `tests/settings.test.ts`

**Interfaces:**
- Produces:
  - `type Lang = 'en' | 'tr' | 'ckb' | 'ar'`, `type LanguageSetting = 'auto' | Lang`;
  - `LANGUAGES: readonly { id: Lang; name: string; rtl: boolean }[]`;
  - `isRtl(lang: Lang): boolean`;
  - `toLang(tag: string | undefined | null): Lang | null`, which reads only the language part, so `tr-TR` → `tr` and `ckb-IQ` → `ckb`;
  - `resolveLanguage(setting: LanguageSetting, ytmHl: string, system: readonly string[]): Lang`;
  - `messages(lang: Lang): Messages`;
  - `formatNumber(lang: Lang, n: number, maxFractionDigits?: number): string`;
  - `plural(lang: Lang, n: number, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }): string`;
  - `type Messages = typeof en` widened to `string` and functions;
  - `type Translation = DeepPartial<Messages>`.
- `tr`, `ckb` and `ar` are typed `Translation` until Task 7 makes them `Messages`. `messages()` deep-merges a translation over `en`.

- [ ] **Step 1: Write the failing tests.** `tests/i18n.test.ts`:
  - `resolveLanguage('ar', 'tr', ['en'])` → `'ar'`.
  - `resolveLanguage('auto', 'tr-TR', [])` → `'tr'`.
  - `resolveLanguage('auto', 'de', ['ckb-IQ', 'en'])` → `'ckb'`.
  - `resolveLanguage('auto', '', ['fr'])` → `'en'`.
  - `resolveLanguage('auto', 'ar', ['tr'])` → `'ar'`.
  - `isRtl('ckb')` and `isRtl('ar')` are true, `isRtl('tr')` is false.
  - `formatNumber('ar', 1.5, 1)` → `'1.5'` (Western digits).
  - `messages('tr')` falls back to English for a key `tr` lacks.

  `tests/settings.test.ts`: `withDefaults(DEFAULT_SETTINGS, {})` has `ui.language === 'auto'` and `ytm.language === ''`.
- [ ] **Step 2:** Run `npx vitest run tests/i18n.test.ts tests/settings.test.ts`. Expect it to fail because the module doesn't exist yet.
- [ ] **Step 3:** Implement the above. `en.ts` starts with a `common` group only. `resolveLanguage` checks the setting, then `toLang(ytmHl)`, then the first `toLang` hit in `system`, then `'en'`.
- [ ] **Step 4:** Run the tests and `npm run typecheck`. Both should pass.

### Task 2: Getting the language everywhere

**Files:**
- Create: `src/main/language.ts`
- Modify: `src/shared/ipc.ts`, `src/preload/page.ts`, `src/preload/index.ts`, `src/preload/store.ts`, `src/main/ipc.ts`, `src/main/index.ts`, `src/preload/overlay/mount.tsx`
- Test: `tests/language.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - IPC channels `IPC.ytmLanguage = 'page:ytm-language'` (page → main, a string) and `IPC.language = 'app:language'` (main → every window, a `Lang`);
  - in main, `cleanHl(raw: unknown): string`, `currentLanguage(): Lang`, `m(): Messages`, `onLanguage(cb: (lang: Lang) => void): void`, `setupLanguage(): void`;
  - in `page.ts`, `ytmLanguage(): string | null`, which reads `ytcfg.get('HL')` through `inPage`;
  - the preload store gets a `language: Lang` field, plus `useT(): Messages` and `currentMessages(): Messages`;
  - `appInfo` also returns `language`.

- [ ] **Step 1: Write the failing tests.** `tests/language.test.ts` (pure parts):
  - `cleanHl('tr-TR')` → `'tr-TR'`.
  - `cleanHl('<script>')`, `cleanHl(42)` and `cleanHl('x'.repeat(40))` → `''`.
  - A small `LanguageTracker` class (in `src/shared/i18n/tracker.ts`, so it's testable without Electron) with `update({ setting, hl, system }): Lang | null`. It returns the new language only when it changed.
- [ ] **Step 2:** Run the tests. Expect a fail.
- [ ] **Step 3:** Implement.
  - The preload polls `ytmLanguage()` alongside the signed-in check and sends it once it's known and whenever it changes.
  - Main stores it in `ytm.language`.
  - `setupLanguage` watches `store.onDidChange('ui')` and `store.onDidChange('ytm')`, plus `getPreferredSystemLanguages()` at start, and broadcasts `IPC.language` on change.
  - `mount.tsx` sets `lang` and `dir` on both shadow hosts from `state.language`.
- [ ] **Step 4:** Run the tests and typecheck. Both should pass.

### Task 3: Overlay and preload text into tables

**Files:**
- Modify: every file in `src/preload/overlay/*.tsx`, plus `src/preload/actions.ts`, `room.ts`, `room-controls.ts`, `room-adding.ts`, `room-menu.ts`, `room-sync.ts`, `keys.ts` and `ads.ts`
- Modify: `src/shared/shortcuts.ts` (move labels and group names out, keyed by `ActionId`), `src/shared/themes.ts` (built-in names keyed by id), `src/shared/eq.ts` (built-in preset display names keyed by preset name, while stored keys stay English), `src/shared/platform.ts` (`notificationsHelp` takes messages)
- Modify: `src/shared/room/ui.ts`, `gate.ts`, `wait.ts`, `adding.ts` and `presence.ts`. Each text-returning function gets a last parameter `t: Messages['room'] = en.room`.
- Modify: `src/shared/settings.ts`. `PLAYER_LAYOUTS` loses `label`, which now comes from the table.
- Test: `tests/overlay-text.test.ts`, plus the existing room and shortcut tests, which must still pass unchanged

**Interfaces:**
- Consumes: `useT()` and `currentMessages()` from Task 2.
- Produces: the `en` groups `settings`, `room`, `lyrics`, `themes`, `eq`, `shortcuts`, `modals`, `toasts`, `toolbar` and `common`.
- Produces: a **Language** row at the top of `SettingsPanel`. It's a select with `auto` and then `LANGUAGES` by native name, and it calls `updateSettings('ui', { language })`.

- [ ] **Step 1: Write the failing tests.** `tests/overlay-text.test.ts`:
  - (a) A source scan: no overlay `.tsx` file has JSX text or `title=`/`aria-label=`/`placeholder=`/`data-tip=` literals with an ASCII letter, except an allowlist (`YouputDesk`, `YouTube Music`, `Discord`, `LRCLIB`, `Unison`, `AMOLED`, `dB`, `Hz`, `%`).
  - (b) jsdom: `SettingsPanel` rendered with `language: 'tr'` and a stub `tr.settings.title` contains that stub text.
- [ ] **Step 2:** Run the tests. Expect a fail.
- [ ] **Step 3:** Move every string into `en.ts` and use it.
  - Sentences with values become functions that take the values.
  - Keep `aria-valuetext` and the seconds and percent formatting going through `formatNumber`.
- [ ] **Step 4:** Run `npx vitest run --dir tests` and typecheck. Both should pass.

### Task 4: Main process and the small windows

**Files:**
- Modify: `src/main/tray.ts`, `index.ts` (App menu, identities), `notifications.ts`, `data.ts`, `sandbox.ts`, `updater.ts`, `discord.ts`, `taskbar.ts`, `window.ts`, `splash.ts`, `offline.ts`, `mini.ts` and `lyrics.ts` (only the text a person sees)
- Modify: `src/shared/update-ui.ts`. The fun lines and the phase text take messages.
- Modify: `src/shared/ipc.ts`. `MiniPrefs`, `UpdateStatus` and `OfflineStatus` each gain `language: Lang`.
- Modify: `src/renderer/{mini,offline,updater}/*.ts` and their `index.html`. The HTML keeps its English as the text shown before the script runs. On every status or prefs push, the script sets `document.documentElement.lang/dir` and fills text by `id` from `messages(language)`.
- Test: `tests/offline.test.ts`, `tests/update-ui.test.ts` (extend), plus a new `tests/small-windows.test.ts` (jsdom)

**Interfaces:**
- Consumes: `m()`, `onLanguage()` and `currentLanguage()` from Task 2.
- Produces: the `en` groups `tray`, `menu`, `dialogs`, `notifications`, `discord`, `mini`, `offline` and `updater`.
- Produces, in each renderer: `applyText(lang: Lang): void`, exported for the jsdom test.

- [ ] **Step 1: Write the failing test.** `tests/small-windows.test.ts`: load the offline HTML into jsdom, call `applyText('ar')`, and expect `dir === 'rtl'`, `lang === 'ar'`, and the heading to equal `messages('ar').offline.heading`. Do the same for the mini player's "Nothing playing".
- [ ] **Step 2:** Run the test. Expect a fail.
- [ ] **Step 3:** Implement. `onLanguage` rebuilds the tray menu and tooltip and the App menu, and re-pushes the mini, offline and updater status.
- [ ] **Step 4:** Run the tests and typecheck. Both should pass.

### Task 5: What's new in four languages

**Files:**
- Modify: `src/shared/whats-new.ts`, the `WhatsNew` modal in `src/preload/overlay/Modals.tsx`
- Test: `tests/whats-new.test.ts`

**Interfaces:**
- Produces:
  - `type LocalText = { en: string } & Partial<Record<Exclude<Lang, 'en'>, string>>`;
  - `title` and `text` become `LocalText`;
  - `localText(t: LocalText, lang: Lang): string`.

- [ ] **Step 1: Write the failing tests.**
  - `localText({ en: 'A', tr: 'B' }, 'tr')` → `'B'`.
  - `localText({ en: 'A' }, 'ar')` → `'A'`.
  - Every note has a non-empty `en`, and no language is `''`.
- [ ] **Step 2:** Run the tests. Expect a fail.
- [ ] **Step 3:** Convert all 11 releases and write the `tr`, `ckb` and `ar` text for each.
- [ ] **Step 4:** Run the tests. They should pass.

### Task 6: Right-to-left layout

**Files:**
- Modify: `src/preload/overlay/styles.ts` (logical properties, `.flip`, font stack), `src/preload/overlay/ui.tsx` (`Keys` gets `dir="ltr"`), `mount.tsx` (the drawer side follows YouTube Music's `document.documentElement.dir` through a `ytm-rtl` class on the host), song text elements (`dir="auto"`), and `src/renderer/*/*.css`
- Test: `tests/rtl.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - (a) Scan `styles.ts` for `\b(left|right)\s*:` and `margin-left`/`padding-right` and the like, with an allowlist for the centring `left: 50%` / `translateX(-50%)` and the EQ's vertical sliders.
  - (b) jsdom: `<Keys accelerator="Ctrl+Alt+L" />` renders an element with `dir="ltr"`.
- [ ] **Step 2:** Run the tests. Expect a fail.
- [ ] **Step 3:** Implement. Add `.flip` to the next, previous, back and chevron icons. Add `:host([dir=rtl]) .flip { transform: scaleX(-1) }`.
- [ ] **Step 4:** Run the tests. They should pass.

### Task 7: Turkish, Sorani and Arabic tables

**Files:**
- Modify: `src/shared/i18n/tr.ts`, `ckb.ts` and `ar.ts`, all now typed `Messages` (not `Translation`)
- Test: `tests/i18n-tables.test.ts`

- [ ] **Step 1: Write the tests.**
  - Every language has exactly the keys of `en`, recursively.
  - Every string is non-empty.
  - Every function returns a non-empty string for 0, 1, 2, 3, 11 and 100 (strings where it takes a name).
  - Arabic `room.members` (or whichever count string exists) differs between 1, 2 and 11.
- [ ] **Step 2:** Write the three tables in full. Typecheck now fails on any missing key.
- [ ] **Step 3:** Run `npx vitest run --dir tests` and `npm run typecheck`. Both should pass.

### Task 8: Verify

- [ ] Run `npx vitest run --dir tests`, `npm run typecheck` and `npx electron-vite build`. All should pass.
- [ ] Run `YOUPUTDESK_PROFILE=lang-test npx electron .` (not the installed app). In each language, check Settings and the other panels, a toast (volume), What's new, the tray menu, the App menu (Alt) and the mini player. Take screenshots of Arabic and Sorani. Check the offline screen by starting with the network off, or with the offline window opened directly.
- [ ] `'auto'`: with the test profile's YouTube Music set to Turkish (`?hl=tr` once), YouputDesk shows Turkish, and the tray stays Turkish after a restart.
- [ ] Don't send OS media keys and don't turn on Discord status during the check.
