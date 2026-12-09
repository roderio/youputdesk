# Room queue, controls, voting and staying in sync — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let room members add songs, playlists and their own queue without leaving the room's song, give the room shuffle and repeat, let members vote to skip or to stop waiting, and make leaving the room's song a deliberate choice with a Catch up button.

**Architecture:** All room rules stay in the pure state machine in `src/shared/room/` (used by the relay and the app). The relay gains message cases only. The app gains a YouTube Music lookup (main world, pure parsers), a menu item injected into YouTube Music's popup, an ask-first prompt, and Room panel controls.

**Tech Stack:** TypeScript, Electron 45 + electron-vite, Preact (overlay in closed shadow roots), Cloudflare Durable Object relay, Vitest (+ jsdom where a DOM is needed).

**Spec:** `docs/superpowers/specs/2026-12-09-room-queue-and-voting-design.md` (builds on `2026-12-08-listening-rooms-design.md`).

## Global Constraints

- Caps: **50 songs per add** (`MAX_ADD = 50`), **200 songs waiting** (`MAX_QUEUE = 200`); the playing song doesn't count. Played list for Repeat queue keeps at most 200 (`MAX_PLAYED = 200`).
- Votes pass with **more than half of those who may vote and at least 2 votes** (`MIN_VOTES = 2`). Hosts and officers never vote and aren't counted.
- Officers gain Skip (the user's rule "hosts and officers act immediately"). Shuffle, repeat, play, pause, seek and reorder stay with `control` (host, or everyone when "Everyone can control" is on).
- `PROTOCOL_VERSION` stays 1; `MAX_MESSAGE_BYTES` becomes `32 * 1024`. The relay is redeployed (by the user) before the app ships.
- **Optimized (the user's ask):** no new `setInterval` polling (menus via `MutationObserver`, sync via the existing player loop); one `view` per command, including a 50-song add; `played` never leaves the relay (the view carries `playedCount`); Room panel queue rows are memoized so a vote or ad change doesn't re-render 200 rows; YouTube Music lookups fetch only the pages needed for the next 50.
- Copy: sentence case, contractions, no "please", no "successfully", no "!" (project style). Exact strings below are from the spec.
- Comments in the project's style: say why, in plain words. No attribution lines in commits.
- Commit only after each task's tests pass; the final PR also carries the uncommitted typing fix already on this branch (`src/preload/overlay/typing.ts`, `mount.tsx`, `tests/overlay-typing.test.ts`). Rename the branch `fix/overlay-typing` → `feature/room-queue-and-voting` before Task 1.

## Review Focus

1. **A room stored by the old relay** (no `repeat`, `played`, `voting`, `votes`, `solo`) restored after the redeploy: it must load with defaults, not crash or refuse commands. → Task 5 test `restores an old room without the new fields`.
2. **Someone leaves, drops or goes solo mid-vote** so the remaining votes now pass (or `MIN_VOTES` can no longer be met): the room acts on the recount at the next commit. → Task 3 tests `a vote passes when a voter leaves` and `a vote can't pass below 2 voters`.
3. **Repeat edge cases:** Repeat queue with a single-song room, Skip under Repeat one, Repeat queue switched on after songs already played. → Task 2 tests.
4. **YouTube Music changes its menu or API:** a menu without a queue target, or an unrecognised popup, adds nothing and throws nothing; a lookup response missing fields yields a toast, not a partial add with blank titles. → Task 7 tests `ignores a menu without a queue target`, Task 6 tests `returns null for a response it doesn't recognise`.
5. **Duplicates inside one batch and unavailable songs in a playlist** (no `videoId`, no length): skipped, and they don't count toward the 50. → Task 6 test `pickBatch skips duplicates within the batch and unplayable songs`.

---

### Task 1: Room shape, caps and adding many

**Files:**
- Modify: `src/shared/room/types.ts`, `src/shared/room/members.ts`, `src/shared/room/playback.ts`
- Test: `tests/room-playback.test.ts`, `tests/room-members.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `Member.solo: boolean`
  - `Room.repeat: 'off' | 'queue' | 'one'`, `Room.played: QueueItem[]`, `Room.voting: boolean`, `Room.votes: { skip: string[]; continue: Record<string, string[]> }` (`continue` is keyed by the member being waited on)
  - `RoomError` gains `'queue-full'`
  - `MAX_ADD = 50`, `MAX_QUEUE = 200`, `MAX_PLAYED = 200`, `MIN_VOTES = 2`
  - `type AddResult = { ok: true; room: Room; added: number; skipped: number; full: boolean } | { ok: false; error: RoomError }`
- Produces (members.ts): `upgradeRoom(room: Room): Room` (fills missing new fields with defaults: `repeat 'off'`, `played []`, `voting true`, `votes {skip: [], continue: {}}`, each member `solo false`); `Permission` gains `'skip'` (host, officer, or `everyoneControls`); `newRoom` and `member()` set the new defaults.
- Produces (playback.ts): `addMany(room, by, items: NewItem[], uids: string[], now: number, allowDuplicates = false): AddResult`; `add` now fails with `'queue-full'` when 200 are waiting. Export `type NewItem` from playback.ts (protocol.ts already has the same alias; keep one, in `types.ts`, and import it in both).

- [ ] **Step 1: Write failing tests** in `tests/room-playback.test.ts` (use the file's existing room builders):

```ts
it('adds many in one step and reports what happened', () => {
  const r = addMany(withSong, 'host', [a, b, c], ['u1', 'u2', 'u3'], NOW) as Extract<AddResult, { ok: true }>
  expect(r.ok).toBe(true)
  expect(r.room.queue.map((q) => q.uid)).toEqual(['u1', 'u2', 'u3'])
  expect([r.added, r.skipped, r.full]).toEqual([3, 0, false])
})
it('skips songs already waiting, and duplicates within the batch', () => {
  const r = addMany(queuedA, 'host', [a, b, b], ['u1', 'u2', 'u3'], NOW) as Extract<AddResult, { ok: true }>
  expect(r.room.queue.map((q) => q.videoId)).toEqual([a.videoId, b.videoId])
  expect([r.added, r.skipped]).toEqual([1, 2])
})
it('adds duplicates when asked to', () => {
  const r = addMany(queuedA, 'host', [a], ['u1'], NOW, true) as Extract<AddResult, { ok: true }>
  expect(r.added).toBe(1)
})
it('the song that is playing can be added again', () => { /* addMany(withSong playing a, [a]) → added 1 */ })
it('adds as many as fit under 200 and says it was full', () => {
  // room with 190 waiting, add 50 → added 10, full true, queue length 200
})
it('refuses more than 50 at once', () => { /* 51 items → { ok: false, error: 'bad-input' } */ })
it('a silent room starts the first added song', () => { /* playback.item = first, queue = rest */ })
it('add refuses when the queue is full', () => { /* 200 waiting → add(...) → { ok: false, error: 'queue-full' } */ })
```

In `tests/room-members.test.ts`:

```ts
it('officers can skip, members only with everyone controls', () => {
  expect(can(room, officerId, 'skip')).toBe(true)
  expect(can(room, memberId, 'skip')).toBe(false)
  expect(can({ ...room, everyoneControls: true }, memberId, 'skip')).toBe(true)
})
it('upgradeRoom fills the new fields of an old room', () => {
  const old = JSON.parse(JSON.stringify(room)); delete old.repeat; delete old.played; delete old.voting; delete old.votes
  for (const m of old.members) delete m.solo
  const up = upgradeRoom(old)
  expect([up.repeat, up.played, up.voting, up.votes]).toEqual(['off', [], true, { skip: [], continue: {} }])
  expect(up.members.every((m) => m.solo === false)).toBe(true)
})
```

- [ ] **Step 2: Run** `npx vitest run tests/room-playback.test.ts tests/room-members.test.ts` — Expected: FAIL (`addMany`, `upgradeRoom` not exported; `'skip'` not a permission).
- [ ] **Step 3: Implement** the types, defaults, `'skip'`, `upgradeRoom`, `addMany` and the `add` cap. `addMany` checks `findMember`, `1 ≤ items.length ≤ MAX_ADD` and `uids.length === items.length` (else `bad-input`), drops invalid items as skipped, builds the queue in one pass with a `Set` of waiting video IDs, and starts the first item when the room is silent (as `add` does). `skip()` checks `can(room, by, 'skip')` instead of `'control'`.
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npx vitest run --dir tests` — Expected: all pass (existing tests that build members by hand may need `solo: false`; fix the builders, not the logic).
- [ ] **Step 5: Commit** `git commit -am "Rooms: add many songs at once, with caps"`

### Task 2: Shuffle and repeat

**Files:**
- Modify: `src/shared/room/playback.ts`
- Test: `tests/room-playback.test.ts`

**Interfaces:**
- Consumes: Task 1 room shape.
- Produces: `shuffle(room: Room, by: string, rand: () => number): Result` (needs `control`; Fisher–Yates over `queue`); `setRepeat(room: Room, by: string, mode: Room['repeat']): Result` (needs `control`). `nextSong` pushes the finished or skipped song onto `played` (dropping the oldest past `MAX_PLAYED`) and, when the queue is empty and `repeat === 'queue'`, makes `played` the queue (same uids: they're no longer queued, so they're unique) and clears `played`. `ended` with `repeat === 'one'` restarts the same item as a new song (new `seq`, position 0). `skip` always moves on.

- [ ] **Step 1: Write failing tests:**

```ts
it('shuffle reorders the queue once, for control only', () => {
  const r = shuffle(room3, 'host', seeded(1)); expect(r.ok && r.room.queue.map((q) => q.uid)).not.toEqual(['q1', 'q2', 'q3'])
  expect(shuffle(room3, memberId, seeded(1))).toEqual({ ok: false, error: 'not-allowed' })
})
it('repeat queue brings played songs back in order when the queue runs out', () => {
  // play q1 → end → q2 → end (queue empty, repeat queue) → plays q1 again, queue [q2]
})
it('repeat queue with a single song keeps playing it', () => {})
it('repeat one restarts the song at its end with a new seq', () => {})
it('skip under repeat one moves on', () => {})
it('played keeps at most 200', () => {})
it('setRepeat needs control', () => {})
```

- [ ] **Step 2: Run** `npx vitest run tests/room-playback.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** in `playback.ts`. `rand` is injected so tests are deterministic; the hub passes `Math.random`.
- [ ] **Step 4: Run** — Expected: PASS; full suite passes.
- [ ] **Step 5: Commit** `git commit -am "Rooms: shuffle, repeat queue and repeat one"`

### Task 3: Voting and listening on your own (room rules)

**Files:**
- Create: `src/shared/room/votes.ts`
- Modify: `src/shared/room/playback.ts` (solo in `counted`/`stillLoading`, `tick` runs the recount), `src/shared/room/members.ts` (`setVoting`)
- Test: `tests/room-votes.test.ts`

**Interfaces:**
- Consumes: Task 1 (`votes`, `voting`, `solo`, `MIN_VOTES`, `'skip'`), `mayContinueWithout`.
- Produces (votes.ts):
  - `skipVoters(room: Pick<Room,'members'|'everyoneControls'>): string[]` — connected, not solo, `!can(room, id, 'skip')`
  - `continueVoters(room, target: string): string[]` — connected, not solo, not `target`, `!mayContinueWithout(room, id, target)`
  - `needed(voters: number): number` — `Math.max(MIN_VOTES, Math.floor(voters / 2) + 1)`
  - `passes(votes: string[], voters: string[]): boolean` — counts only votes from current voters; false when `voters.length < MIN_VOTES`
  - `voteSkip(room, by, seq, on: boolean, now): Result` — `voting` on, `by` in `skipVoters`, `seq` current (else `not-allowed` / `stale`); adds or removes the vote; if it passes, moves on like `skip`
  - `voteContinue(room, by, target, on: boolean, now): Result` — `target` currently waited on (in an ad, counted); `by` in `continueVoters`; if it passes, `continuedWithout` for `target`
  - `recount(room: Room, now: number): Room` — acts on votes that pass after members changed; drops `continue` entries for members no longer waited on; called from `tick`
- Produces (playback.ts): `setSolo(room, by, on: boolean, now): Result`; `counted` and `stillLoading` skip solo members; `newSong` clears `votes.skip`.
- Produces (members.ts): `setVoting(room, by, on: boolean): Result` (needs `'settings'`; turning off clears all votes).

- [ ] **Step 1: Write failing tests** in `tests/room-votes.test.ts`:

```ts
it('hosts and officers are not voters', () => { expect(skipVoters(room)).toEqual([m1, m2, m3]) })
it('needs more than half and at least 2', () => { expect([needed(1), needed(2), needed(3), needed(4)]).toEqual([2, 2, 2, 3]) })
it('one member can never skip alone', () => { /* host + m1: voteSkip(m1) → ok, song unchanged */ })
it('a skip vote that passes moves on and resets', () => {})
it('taking a vote back', () => {})
it('a vote passes when a voter leaves', () => { /* 2 of 4 voted; two others leave → tick → skipped */ })
it("a vote can't pass below 2 voters", () => {})
it('voting off refuses votes and clears them', () => {})
it('vote to go on without someone in an ad', () => { /* passes → target.continuedWithout, hold released */ })
it('the person being waited on and solo members do not vote', () => {})
it('solo members are not waited on for ads or loading', () => {})
it('a stale seq vote is refused', () => {})
```

- [ ] **Step 2: Run** `npx vitest run tests/room-votes.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Keep votes as arrays of member IDs (small, visible in the view already).
- [ ] **Step 4: Run** — Expected: PASS; full suite passes.
- [ ] **Step 5: Commit** `git commit -am "Rooms: vote to skip, vote to go on, and listening on your own"`

### Task 4: Protocol

**Files:**
- Modify: `src/shared/room/protocol.ts`
- Test: `tests/room-protocol.test.ts`

**Interfaces:**
- Produces: `ClientMessage` gains
  `{ t: 'addMany'; items: NewItem[]; allowDuplicates?: boolean }` (1–50 items; any bad item rejects the message),
  `{ t: 'shuffle' }`, `{ t: 'setRepeat'; mode: 'off' | 'queue' | 'one' }`,
  `{ t: 'voteSkip'; seq: number; on: boolean }`, `{ t: 'voteContinue'; id: string; on: boolean }`,
  `{ t: 'setVoting'; on: boolean }`, `{ t: 'setSolo'; on: boolean }`.
  `ServerMessage` gains `{ t: 'added'; added: number; skipped: number; full: boolean }`.
  `RoomView` = room without `banned`, `requests`, `played`, plus `requests` (as today) and `playedCount: number`. `MAX_MESSAGE_BYTES = 32 * 1024`.

- [ ] **Step 1: Write failing tests:** each new message parses; `addMany` with 0 or 51 items, a bad item, or a non-boolean `allowDuplicates` → `null`; a 50-item message with 200-character titles and artists parses (under 32 KiB); `viewFor` has no `played` and has `playedCount`.
- [ ] **Step 2: Run** `npx vitest run tests/room-protocol.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS; full suite passes.
- [ ] **Step 5: Commit** `git commit -am "Rooms: protocol for adding many, shuffle, repeat, votes and solo"`

### Task 5: Relay

**Files:**
- Modify: `relay/src/hub.ts`
- Test: `tests/room-hub.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: hub cases for every new message. `addMany` calls `addMany(room, by, m.items, m.items.map(() => this.io.uid()), now, m.allowDuplicates)`, commits once, then sends the sender `{ t: 'added', ... }` (also when `added` is 0). `shuffle` passes `Math.random`. `restore()` runs `upgradeRoom` on the stored room.

- [ ] **Step 1: Write failing tests:** `addMany sends one view to everyone and an added answer to the sender`; `restores an old room without the new fields` (save a room JSON without them, restore, send `voteSkip`/`add` — works); `shuffle and setRepeat reach everyone`; `a skip vote that passes moves the room on`.
- [ ] **Step 2: Run** `npx vitest run tests/room-hub.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Also run `cd relay && npx tsc --noEmit` — Expected: no errors.
- [ ] **Step 4: Run** — Expected: PASS; full suite passes. Run `node relay/scripts/smoke.mjs` against a local `wrangler dev` — Expected: "smoke: ok, both see the same room".
- [ ] **Step 5: Commit** `git commit -am "Relay: handle adding many, shuffle, repeat, votes and solo"`

### Task 6: Looking songs up from YouTube Music

**Files:**
- Create: `src/shared/room/ytm.ts` (pure parsers), `src/shared/room/adding.ts` (pure batching and toast text), `src/preload/ytm-api.ts` (main-world requests), `tests/fixtures/ytm/*.json` (saved, trimmed live responses)
- Test: `tests/room-ytm.test.ts`, `tests/room-adding.test.ts`

**Interfaces:**
- Produces (ytm.ts):
  - `parsePlaylistPage(json: unknown): { title: string | null; items: NewItem[]; continuation: string | null } | null` — skips entries without a `videoId` or a length; null for an unrecognised shape
  - `parseSong(json: unknown): NewItem | null`
- Produces (adding.ts):
  - `pickBatch(source: NewItem[], waiting: Set<string>, from: number, max = MAX_ADD): { items: NewItem[]; next: number }` — starts at `from` (0 when `from >= source.length`), skips video IDs in `waiting` and repeats within the batch
  - `addedText(what: { kind: 'song' | 'list'; title: string; from: number; reachedEnd: boolean }, r: { added: number; skipped: number; full: boolean }): string` — the spec's toast strings exactly
- Produces (ytm-api.ts): `fetchPlaylistPage(playlistId: string, continuation: string | null): Promise<unknown>`, `fetchSong(videoId: string): Promise<unknown>` — run in the main world via `contextBridge.executeInMainWorld`, using `ytcfg.get('INNERTUBE_API_KEY')`, `ytcfg.get('INNERTUBE_CONTEXT')`, and, when the `SAPISID` cookie is there, an `Authorization: SAPISIDHASH <ts>_<sha1>` header made with `crypto.subtle` (the scheme YouTube Music's own requests use). Endpoints: `browse` with `browseId: 'VL' + playlistId` (albums' `OLAK5uy_` IDs too), `next`/`player` for a song — verify against the live API in a test profile and save trimmed responses as fixtures.

- [ ] **Step 1: Save fixtures** from the live API (a public playlist with more than 100 songs: first page and one continuation; an album; a song; one entry with no `videoId`). Trim each to a few items.
- [ ] **Step 2: Write failing tests:** parsers on each fixture (titles, artists, lengths in seconds, continuation token); `returns null for a response it doesn't recognise`; `pickBatch skips duplicates within the batch and unplayable songs`; `pickBatch picks up where it left off and wraps after the end`; `addedText` for every spec string.
- [ ] **Step 3: Run** `npx vitest run tests/room-ytm.test.ts tests/room-adding.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** — Expected: PASS; full suite passes.
- [ ] **Step 6: Commit** `git add -A src/shared/room src/preload/ytm-api.ts tests && git commit -m "Rooms: look up songs and playlists from YouTube Music"`

### Task 7: Adding from the app — menu item, Add menu, My queue

**Files:**
- Create: `src/preload/room-adding.ts` (runs an add: lookup → `pickBatch` → `addMany`, remembers progress), `src/preload/room-menu.ts` (YouTube Music menu item)
- Modify: `src/shared/ipc.ts` + `src/main/room.ts` (a per-room note store in main: `IPC.roomNoteGet`/`IPC.roomNoteSet`, cleared on leave), `src/preload/room.ts` (`added` case → toast via `addedText`; take the My queue snapshot when the phase first becomes `in`), `src/preload/page.ts` (`readUpNext(): { mine: NewItem[]; picks: NewItem[] }` in the main world), `src/shared/settings.ts` (`room.queueIncludesPicks: boolean`, default false), `src/preload/overlay/RoomPanel.tsx`, `src/preload/overlay/styles.ts`, `src/shared/selectors.ts`
- Test: `tests/room-menu.test.ts` (jsdom), `tests/settings.test.ts`

**Interfaces:**
- Consumes: Task 6.
- Produces: `addSong(videoId)`, `addPlaylist(playlistId, { again: boolean })`, `addMyQueue()` in `room-adding.ts`; progress notes keyed `list:<playlistId>` and `queue` hold `{ from: number }`; the snapshot note is `upnext`.
- Menu: a `MutationObserver` on `ytmusic-popup-container` (selector in `SEL`) sees a `ytmusic-menu-popup-renderer` appear; a main-world read finds the menu's `queueAddEndpoint.queueTarget` (`videoId` or `playlistId`). In a room, insert at the top **Add to room queue**, or for a playlist with a progress note **Add the next 50** and **Add the first 50 again**; clicking closes the menu and runs the add. Its items get a page-level style tag that copies YouTube Music's menu item look. No item outside a room or without a target.
- Room panel: **Add ▾** with **The song that's playing**, **My queue (N songs)** (greyed with "Your queue was empty when you joined"), **Include YouTube Music's picks** checkbox, the tip line, and "Up next · N of 200".

- [ ] **Step 1: Write failing tests** (`tests/room-menu.test.ts`, jsdom, with the main-world read injected as a function): `adds Add to room queue to a song menu in a room`; `offers next 50 and first 50 again for a playlist with progress`; `ignores a menu without a queue target`; `adds nothing outside a room`; `removes its items when the menu closes`. In `tests/settings.test.ts`: `queueIncludesPicks defaults to false`.
- [ ] **Step 2: Run** `npx vitest run tests/room-menu.test.ts tests/settings.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Write `room-menu.ts` around an injectable `readTarget(popup: Element) => { videoId?: string; playlistId?: string } | null` so the test needs no main world.
- [ ] **Step 4: Run** — Expected: PASS; full suite and `npm run -s typecheck` pass.
- [ ] **Step 5: Check in the app** (two test profiles, local relay, signed out): right-click a song, an album and a public playlist → items appear only in a room; adds show the right toasts; nobody's song changes; My queue with and without picks.
- [ ] **Step 6: Commit** `git commit -am "Rooms: add from YouTube Music's menus, and add your own queue"`

### Task 8: Room panel controls — shuffle, repeat, votes, voting setting

**Files:**
- Modify: `src/shared/room/ui.ts`, `src/preload/overlay/RoomPanel.tsx`, `src/preload/overlay/Ambient.tsx` (waiting bar vote), `src/shared/room/wait.ts`, `src/preload/overlay/styles.ts`
- Test: `tests/room-ui.test.ts`, `tests/room-wait.test.ts`

**Interfaces:**
- Consumes: Task 3 (`skipVoters`, `continueVoters`, `needed`).
- Produces (ui.ts): `skipVote(view, you): { count: number; needed: number; voted: boolean } | null` (null when you can skip directly, voting is off, or you may not vote); `rowActions` unchanged. (wait.ts): `WaitLine` gains `vote: { count: number; needed: number; voted: boolean } | null`.
- Panel: under the playing song, **Shuffle**, **Repeat queue**, **Repeat one** (pressed state from `view.repeat`; only with control, else shown read-only), and **Vote to skip (N of M)** when `skipVote` isn't null (pressing again takes it back). Room settings: **Let members vote** switch. Member rows: "on their own" status for `solo`. `QueueRow` wrapped in `memo` with primitive props (`uid`, `title`, `artist`, `byName`, `index`, `canRemove`, `canMove`) so unrelated view changes skip it.
- Waiting bar: **Vote to go on (N of M)** for lines where `vote` isn't null.

- [ ] **Step 1: Write failing tests:** `skipVote is null for the host and officers`; `skipVote counts and needs at least 2`; `skipVote is null when voting is off`; `wait lines offer a vote to members who can't continue`.
- [ ] **Step 2: Run** `npx vitest run tests/room-ui.test.ts tests/room-wait.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS; full suite and typecheck pass.
- [ ] **Step 5: Commit** `git commit -am "Rooms: shuffle, repeat and voting in the Room panel"`

### Task 9: Player bar, ask-first prompt, listening on your own, Catch up

**Files:**
- Modify: `src/shared/room/gate.ts` (`GateCtx.canSkip`; `next` uses it; new commands `shuffle` and `repeat`), `src/shared/room/sync.ts` (`SyncOpts.personalPause` → `away: boolean`), `src/preload/room-controls.ts` (gate YouTube Music's shuffle and repeat buttons; stop song-starting clicks and open the prompt), `src/preload/room-sync.ts` (prompt instead of `playNow` in `pageStart`; `keepGoing` uses `fillerId`; sitting out sets `outOfSync`; `catchUp()`), `src/preload/room.ts` (`RoomUi.personalPause` → `away: null | 'paused' | 'own'`, plus `outOfSync: boolean`, `songPrompt: SongTarget | null`; `setAway(kind)` sends `setSolo`), `src/preload/page.ts` (`clickTarget(el): SongTarget | null` and `playTarget(t)` in the main world), `src/preload/overlay/Ambient.tsx` (the away / out-of-sync bar), `src/preload/overlay/Modals.tsx` (the prompt), `src/main/discord.ts` + `src/shared/room/presence.ts` (a solo member's status shows their own song and keeps Join room), `src/shared/room/ui.ts` (`fillerId(view): string | null`)
- Test: `tests/room-gate.test.ts`, `tests/room-sync.test.ts`, `tests/room-ui.test.ts`, `tests/room-presence.test.ts`

**Interfaces:**
- Consumes: Task 3 (`setSolo`), Task 7 (`addSong`, `addPlaylist`).
- Produces: `type SongTarget = { videoId?: string; playlistId?: string; item?: NewItem }`; `gate('shuffle' | 'repeat', …)` → `{ do: 'room', message: { t: 'shuffle' } | { t: 'setRepeat', mode } }` with control, else blocked with "Only the host can shuffle in this room" / "Only the host can change repeat in this room"; `fillerId(view)` → the host if connected and not solo, else the longest-present connected non-solo member, else null.
- Prompt choices: **Play for everyone** (only with control; `playNow` of the song, or of a playlist's first song only), **Add to the room's queue** (`addSong`/`addPlaylist`), **Listen on my own** (`setAway('own')`, then `playTarget`), **Cancel**.
- Bar texts: "You're listening on your own · Catch up", "Paused on your own · Catch up", "Out of sync with the room · Catch up". A personal pause is `away: 'paused'`; Play or Catch up ends it. Catch up: `setAway(null)` and clears sitting out.
- While `away` is set, the player bar and media keys act on your own player only (`gate` returns `local`).
- **Out of sync** means the sync loop has stopped following the room for you without you choosing it: today that's sitting out a song that wouldn't load or play (`m.sittingOut`), which is also what a failed resync after a reconnect ends in. Set `outOfSync` there; there's no separate timer (keeps to the no-polling constraint).

- [ ] **Step 1: Write failing tests:** gate — `officers skip directly`, `shuffle and repeat need control`, `away controls stay local`; sync — `away hands off the player but reports the end`; ui — `fillerId skips a solo host`, `fillerId is null when everyone is solo`; presence — `a solo member shows their own song and keeps Join room`.
- [ ] **Step 2: Run** `npx vitest run tests/room-gate.test.ts tests/room-sync.test.ts tests/room-ui.test.ts tests/room-presence.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Only clicks whose main-world target has a `watchEndpoint` or a playlist play endpoint are stopped; the ⋮ button, like buttons and links elsewhere pass through.
- [ ] **Step 4: Run** — Expected: PASS; full suite and typecheck pass.
- [ ] **Step 5: Check in the app** (three test profiles, local relay): click a song with and without control → prompt; each choice does what it says; listening on your own shows "on their own" to others and the room doesn't wait for your ads; Catch up returns you in sync; a personal pause shows the paused bar; YouTube Music's shuffle and repeat buttons drive the room.
- [ ] **Step 6: Commit** `git commit -am "Rooms: ask before leaving the room's song, listen on your own, catch up"`

### Task 10: Docs, privacy and release notes

**Files:**
- Modify: `PRIVACY.md` (the spec's playlist line, votes and solo), `README.md` (rooms row: adding, shuffle and repeat, voting), `src/shared/whats-new.ts` (0.6.0 Listening Rooms text mentions adding playlists, voting and Catch up), `relay/README.md` (redeploy before shipping)
- Test: `tests/whats-new.test.ts` (existing checks still pass)

- [ ] **Step 1: Edit** the four files.
- [ ] **Step 2: Run** `npx vitest run --dir tests`, `npm run -s typecheck`, `cd relay && npx tsc --noEmit`, `npx electron-vite build` — Expected: all pass.
- [ ] **Step 3: Commit** `git commit -am "Rooms: docs and privacy for adding, voting and catching up"`

### Final

- [ ] Whole-branch review; fix Critical and Important findings test-first.
- [ ] Ask the user to redeploy the relay (`cd relay && npx wrangler deploy`), then run the smoke test against it.
- [ ] Ask the user before pushing and opening the PR.
