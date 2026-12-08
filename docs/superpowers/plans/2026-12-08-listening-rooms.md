# Listening Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Friends on a Discord call join the host's room from their Discord status and hear the same YouTube Music
song at the same moment, with a shared queue, host-controlled permissions, and ad waiting.

**Architecture:**
- **The room logic** is a pure state machine in `src/shared/room/`, used by both the relay and the app's tests.
- **The relay** is a Cloudflare Worker in `relay/`. It runs one Durable Object per room, and that object holds a thin
  `Hub` around the state machine and the members' WebSockets.
- **In the app:**
  - The main process owns the WebSocket connection (`src/main/room.ts`).
  - The preload drives YouTube Music to match the room (`src/preload/room-sync.ts`).
  - The overlay adds a Room tab and an ad-wait banner.

**Tech Stack:** Electron 45 (Node's global `WebSocket` in main), Preact overlay, electron-store, vitest. Relay:
Cloudflare Workers plus Durable Objects, using wrangler and `@cloudflare/workers-types`.

**Spec:** `docs/superpowers/specs/2026-12-08-listening-rooms-design.md`

## Global Constraints

- **Branch and commits:**
  - Work on the branch `feature/listening-rooms`, cut from `main`.
  - Commit after each task.
  - No attribution lines in commits or PRs.
  - Don't merge, push tags or deploy the relay. The maintainer deploys with `wrangler deploy` from their own
    account.
- **Who can use rooms:**
  - Rooms need a signed-in YouTube Music account. Guests see why, and a Sign in button.
  - Rooms are off until the user turns them on, behind the privacy rules (`privacy.consented && privacy.rooms`).
- **Sent and stored:**
  - Sent to the relay: song IDs, titles, artists and durations, display names, a random client ID, and room
    actions. Never email, Google account IDs or cookies.
  - The relay keeps room state only while the room exists. No logs of who listened to what.
- **Room rules:**
  - Up to 10 members.
  - The drift threshold is 1.5 s: seek when off by more, do nothing below.
  - The start-of-song load hold is capped at 5 s.
  - The disconnect grace is 30 s.
- **Join modes and roles:**
  - Join modes: `invite` (no Discord Join button), `accepted` (the default: button plus approval), `public` (button
    plus instant join).
  - Roles: `host`, `officer`, `member`.
  - Officers can remove any song, kick members and accept requests.
  - The host also controls playback and settings, and assigns officers.
- **Links:** the invite link is `https://roderio.github.io/youputdesk/join#<roomId>`, and the app link is
  `youputdesk://join/<roomId>`.
- **Copy:** user-facing text follows the app's voice: plain, short, second person, no jargon.

## Review Focus

1. **Two members press Skip at once.** The room must skip once, not twice. Every playback command carries the `seq`
   of the song it was aimed at, and a stale `seq` is ignored. Test in Task 2.
2. **The relay restarts mid-room** (a deploy, or eviction). The room and its queue must survive. The hub saves to
   Durable Object storage on every change and restores on start. Test in Task 4.
3. **Members' computer clocks disagree.** Positions use relay time: every message carries `serverNow`, and clients
   keep an offset. Test in Task 7.
4. **A broken or outdated client sends bad messages.** They must be ignored with an error to that client only. The
   room never crashes and never changes. Test in Task 3.
5. **The same person reconnects, or opens the app twice.** The same `clientId` replaces the old connection rather
   than adding a second member. Test in Task 1 (model) and Task 4 (hub).

---

### Task 1: Room model — members, roles, join modes, presence

**Files:**
- Create: `src/shared/room/types.ts`, `src/shared/room/members.ts`
- Test: `tests/room-members.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type Role = 'host' | 'officer' | 'member'`
  - `type JoinMode = 'invite' | 'accepted' | 'public'`
  - `interface Member { id: string; name: string; role: Role; joinedAt: number; connected: boolean;
    disconnectedAt: number | null; ad: AdInfo | null; loaded: boolean; cantPlay: boolean; continuedWithout: boolean }`
  - `interface AdInfo { timeLeft: number; skippable: boolean; skippableIn: number | null; reportedAt: number }`
  - `interface QueueItem { uid: string; videoId: string; title: string; artist: string; duration: number; addedBy: string }`
  - `interface Playback { item: QueueItem | null; seq: number; playing: boolean; position: number; at: number;
    loadHoldUntil: number | null }`
  - `interface Room { id: string; mode: JoinMode; everyoneControls: boolean; members: Member[];
    requests: { id: string; name: string; at: number }[]; banned: string[]; queue: QueueItem[]; playback: Playback }`
  - `type RoomError = 'not-allowed' | 'full' | 'banned' | 'needs-approval' | 'unknown-member' | 'bad-input' | 'stale'`
  - `type Result = { ok: true; room: Room } | { ok: false; error: RoomError }`
  - Constants: `MAX_MEMBERS = 10`, `GRACE_MS = 30_000`, `LOAD_HOLD_MS = 5_000`, `DRIFT_S = 1.5`
- Produces (`members.ts`), all pure, all taking `now: number`:
  - `newRoom(id: string, host: { id: string; name: string }, now: number): Room` (mode `accepted`)
  - `join(room, who: { id; name }, now): Result`. Outcomes:
    - Banned gives `banned`; full gives `full`.
    - In `accepted` mode a new person is added to `requests` and gets `needs-approval`.
    - An existing member ID reconnects in place.
  - `leave(room, id, now): Room` (hands off the host role)
  - `disconnect(room, id, now): Room` and `expire(room, now): Room`. Members disconnected for `GRACE_MS` or longer
    are removed, with host hand-off.
  - `accept(room, by, requestId, now): Result`, `deny(room, by, requestId): Result`
  - `kick(room, by, target): Result`. It bans the target, and the host can't be kicked.
  - `setRole(room, by, target, role: 'officer' | 'member'): Result` (host only)
  - `setMode(room, by, mode): Result`, `setEveryoneControls(room, by, on: boolean): Result` (host only)
  - `can(room, id, action: 'control' | 'removeAny' | 'kick' | 'accept' | 'settings' | 'continueWithout'): boolean`

- [ ] **Step 1: Create the branch and commit the spec**

```bash
git switch -c feature/listening-rooms
git add docs/superpowers/specs/2026-12-08-listening-rooms-design.md docs/superpowers/plans/2026-12-08-listening-rooms.md
git commit -m "Listening Rooms: design and plan"
```

- [ ] **Step 2: Write the failing tests** in `tests/room-members.test.ts`

```ts
const T = 1_000_000
const host = { id: 'h', name: 'Host' }
describe('joining', () => {
  it('starts in accepted mode with the creator as host', () => {
    const r = newRoom('r1', host, T)
    expect(r.mode).toBe('accepted')
    expect(r.members).toMatchObject([{ id: 'h', role: 'host', connected: true }])
  })
  it('queues a request in accepted mode and admits on accept', () => {
    const r = newRoom('r1', host, T)
    const j = join(r, { id: 's', name: 'Sam' }, T)
    expect(j).toEqual({ ok: false, error: 'needs-approval' })
    // join() on needs-approval still returns the room with the request via a separate call:
    const withReq = requestJoin(r, { id: 's', name: 'Sam' }, T)
    expect(withReq.requests).toHaveLength(1)
    const a = accept(withReq, 'h', 's', T)
    expect(a.ok && a.room.members.map((m) => m.id)).toEqual(['h', 's'])
  })
  it('lets anyone in straight away in public and invite modes', () => { /* setMode → join → ok */ })
  it('refuses the 11th member', () => { /* 10 members → join gives 'full' */ })
  it('refuses a kicked member', () => { /* kick → join gives 'banned' */ })
  it('reconnects the same id in place instead of adding a member', () => {
    // disconnect('s') then join('s') → still 2 members, s.connected true, role kept
  })
})
describe('roles', () => {
  it('only the host makes officers', () => { /* setRole by 's' → not-allowed */ })
  it('officers kick and accept, but members cannot', () => { /* can(...) matrix */ })
  it('nobody kicks the host', () => { /* kick(r, officer, 'h') → not-allowed */ })
})
describe('presence', () => {
  it('keeps a dropped member for 30 seconds', () => {
    const r = disconnect(withMembers(['h', 's']), 's', T)
    expect(expire(r, T + 29_999).members).toHaveLength(2)
    expect(expire(r, T + 30_000).members).toHaveLength(1)
  })
  it('gives the host role back to a host who returns within 30 seconds', () => { /* disconnect h, join h at T+10s → role host */ })
  it('hands host to the longest-present officer, else the longest-present member', () => { /* leave h */ })
})
```

Add `requestJoin(room, who, now): Room` to the interface list: `join` reports `needs-approval`, and the hub then calls
`requestJoin`. `withMembers` is a small test helper that builds a public room.

- [ ] **Step 3: Run them and watch them fail**

Run: `npx vitest run tests/room-members.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 4: Implement `types.ts` and `members.ts`** to the interfaces above. Use immutable updates (return new
  objects). Order `members` by `joinedAt`. Hand-off picks the first connected officer by `joinedAt`, otherwise the
  first connected member.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/room-members.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/shared/room tests/room-members.test.ts
git commit -m "Rooms: member, role and join-mode model"
```

### Task 2: Room model — queue, playback, ad and load holds

**Files:**
- Create: `src/shared/room/playback.ts`
- Test: `tests/room-playback.test.ts`

**Interfaces:**
- Consumes: Task 1's types, `can`.
- Produces (pure, all taking `now`):
  - `add(room, by, item: Omit<QueueItem, 'uid' | 'addedBy'>, uid: string): Result`. It rejects `duration <= 0`
    (live streams, podcasts without a length) with `bad-input`.
  - `remove(room, by, uid): Result`. Allowed for the song's adder, anyone who `can(...,'removeAny')`, or anyone when
    `everyoneControls` is on.
  - `move(room, by, uid, toIndex): Result` (needs control)
  - `play(room, by, seq, now)`, `pause(room, by, seq, now)`, `seek(room, by, seq, position, now)`,
    `skip(room, by, seq, now)`, `playNow(room, by, item, uid, now)`. All need `control`, which means the host, or
    anyone while `everyoneControls` is on.
  - `ended(room, by, seq, now): Result`. Any member may report it, and only the first report for a `seq` advances.
  - `loaded(room, by, seq, now)`, `cantPlay(room, by, seq, now)`
  - `adStart(room, by, info: Omit<AdInfo, 'reportedAt'>, now)`, `adEnd(room, by, now)`
  - `continueWithout(room, by, target, now): Result`
  - `positionAt(pb: Playback, now): number` (position plus elapsed time while playing and not held)
  - `isHeld(room, now): boolean`, `waitingOn(room, now): Member[]`
  - `tick(room, now): Room`. It ends the load hold at `loadHoldUntil`, and resumes when the ad hold clears.

**Rules the tests pin:**
- **Advancing:**
  - A new song (from `skip`, `ended` or `playNow`) shifts the next queue item into `playback.item` and bumps `seq`.
  - It resets every member's `loaded`, `cantPlay` and `continuedWithout`.
  - It sets `loadHoldUntil = now + LOAD_HOLD_MS`, with `position 0` and `playing true`.
  - An empty queue sets `item: null`. The host's app then plays YouTube Music's suggestion and reports it with
    `playNow` (Task 7).
- **The load hold** ends early when every connected member has reported `loaded` or `cantPlay`.
- **The ad hold:**
  - The room is held while any connected member has `ad !== null` and `continuedWithout === false`.
  - While held, `positionAt` doesn't advance.
  - When the hold clears, `at = now` and playback continues from the held position.
- **`continueWithout`:**
  - Allowed for the host and officers.
  - Also allowed for any member when the member being waited on is the host, or when no host or officer is
    connected and free of ads.
  - It sets the target's `continuedWithout = true` until the next song.
- **Stale actions:** a playback command whose `seq` isn't `playback.seq` returns `stale` and changes nothing
  (Review Focus 1).

- [ ] **Step 1: Write the failing tests** in `tests/room-playback.test.ts`. Name and assert each rule above:

```ts
it('skips once when two members press Skip for the same song', () => {
  const r1 = ok(skip(room, 'h', room.playback.seq, T))
  expect(skip(r1, 'h', room.playback.seq, T + 10)).toEqual({ ok: false, error: 'stale' })
})
it('holds everyone while a member is in an ad, and resumes from the same spot', () => {
  const held = ok(adStart(playingAt(30), 's', { timeLeft: 15, skippable: false, skippableIn: 5 }, T))
  expect(isHeld(held, T + 5000)).toBe(true)
  expect(positionAt(held.playback, T + 5000)).toBe(30)
  const back = tick(ok(adEnd(held, 's', T + 15000)), T + 15000)
  expect(back.playback).toMatchObject({ position: 30, at: T + 15000, playing: true })
})
it('waits for every ad, not just the first to finish', () => { /* two members in ads, one ends → still held */ })
it('lets the host continue without someone, and that member is ignored until the next song', () => {})
it('lets any member continue without the host', () => {})
it('starts a new song when everyone has loaded, or after 5 seconds', () => {})
it('a member who can\'t play the song doesn\'t hold the room', () => {})
it('refuses a live stream or a song without a length', () => { /* add duration 0 → bad-input */ })
it('lets a member remove only their own songs, unless everyone controls', () => {})
it('lets only the host control playback until everyone-controls is on', () => {})
it('advances to the next queued song when the current one ends, once per song', () => {})
it('ignores an ad from a member who has disconnected', () => {})
```

- [ ] **Step 2: Run them and watch them fail.** Run: `npx vitest run tests/room-playback.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `playback.ts`.** Keep the hold state derived from `members` (not a separate flag), so
  `tick` only has to notice the transition from held to free and re-stamp `at`.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `npx vitest run`: everything passes.
- [ ] **Step 5: Commit.** `git commit -m "Rooms: queue, playback, ad and load holds"`

### Task 3: Protocol — messages, validation, per-member views

**Files:**
- Create: `src/shared/room/protocol.ts`
- Test: `tests/room-protocol.test.ts`

**Interfaces:**
- `PROTOCOL_VERSION = 1`
- `type ClientMessage`, a union on `t`:
  - `hello { v, clientId, name, create?: boolean }`
  - `leave`, `accept { id }`, `deny { id }`, `kick { id }`, `setRole { id, role }`, `setMode { mode }`,
    `setEveryoneControls { on }`
  - `add { item }`, `remove { uid }`, `move { uid, to }`
  - `play { seq }`, `pause { seq }`, `seek { seq, position }`, `skip { seq }`, `playNow { item }`, `ended { seq }`
  - `loaded { seq }`, `cantPlay { seq }`
  - `adStart { timeLeft, skippable, skippableIn }`, `adEnd`
  - `continueWithout { id }`, `ping`
- `type ServerMessage`, a union on `t`:
  - `welcome { you: string; view: RoomView; serverNow }`
  - `view { view: RoomView; serverNow }`
  - `pending { serverNow }` (waiting for approval)
  - `error { error: RoomError | 'version' | 'room-not-found'; serverNow }`
  - `kicked`, `pong { serverNow }`
- `type RoomView = Omit<Room, 'banned' | 'requests'> & { requests: Room['requests'] | null }`. `requests` is only
  filled for the host and officers.
- `parseClientMessage(raw: string): ClientMessage | null`. It checks types, string lengths and number ranges:
  - names 1–32 characters after trimming
  - `videoId` matching `/^[\w-]{11}$/`
  - title and artist up to 200 characters
  - durations 0–43200 s, positions 0–43200 s
  - IDs up to 64 characters
  - raw messages over 8 KB are rejected
- `viewFor(room: Room, memberId: string): RoomView`
- `serverMessage(m: ServerMessage): string`

- [ ] **Step 1: Write the failing tests:**
  - A valid example of every message type parses.
  - Each of these returns `null`: invalid JSON, an unknown `t`, a wrong type, a name that's too long, a bad
    `videoId`, a negative position, and anything over 8 KB.
  - `viewFor` hides `banned` from everyone and `requests` from plain members.
  - `hello` with `v !== 1` is answered with `error: 'version'` (tested in Task 4).
- [ ] **Step 2: Run and watch them fail.** Run: `npx vitest run tests/room-protocol.test.ts`
- [ ] **Step 3: Implement it.** Use hand-written validation; don't add a schema library.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Rooms: protocol and validation"`

### Task 4: Relay — hub and Cloudflare Durable Object

**Files:**
- Create: `relay/package.json`, `relay/tsconfig.json`, `relay/wrangler.toml`, `relay/src/index.ts`,
  `relay/src/hub.ts`, `relay/README.md`
- Test: `tests/room-hub.test.ts`. Root vitest imports `relay/src/hub.ts`, which must not import Cloudflare types at
  runtime.

**Interfaces:**
- `class Hub`:
  - `constructor(io: { send(clientId: string, data: string): void; close(clientId: string): void;
    save(room: Room | null): void; now(): number })`
  - `restore(room: Room | null): void`
  - `open(roomId: string, connId: string): void`
  - `message(connId: string, raw: string): void`
  - `closed(connId: string): void`
  - `alarm(): number | null`. It runs `expire` and `tick`, and returns the next time an alarm is needed.
- The hub maps connections to client IDs. A second connection with the same `clientId` closes the first
  (Review Focus 5).
- Every change calls `save` and then sends each connected member their `view`. Pending requesters get `pending` until
  they're accepted (then `welcome`) or denied (then `error: 'not-allowed'`, and closed).
- When the last member leaves, `save(null)` deletes the room.
- A kicked member gets `kicked`, and then their connection is closed.
- `relay/src/index.ts`:
  - The Worker routes `GET /rooms/<id>` with `Upgrade: websocket` to the Durable Object `ROOM` by name.
  - Room IDs must match `/^[A-Za-z0-9_-]{22}$/` (16 random bytes, base64url).
  - The Durable Object uses the hibernation WebSocket API, and `storage` for `save` and `restore`. The alarm drives
    `Hub.alarm`.
  - Origin checks are unnecessary (the app isn't a browser page). Limit to 60 messages per 10 s per connection and
    close the connection over that.
  - `GET /` returns a short text: "YouputDesk rooms relay".
- `relay/README.md` covers deploying: `npx wrangler login`, `npx wrangler deploy`, and where to put the URL
  (`ROOM_RELAY_URL` in `src/shared/config.ts`).

- [ ] **Step 1: Write the failing tests** with a fake `io` that records sends:
  - A host creates a room. Sam asks to join and gets `pending`. The host's view shows the request; accepting sends
    Sam `welcome`.
  - The same `clientId` opening twice closes the first connection, and there's still one member.
  - **Restore after a restart (Review Focus 2):** save, make a new `Hub`, `restore`, and the room and queue are
    equal.
  - A bad message gets `error: 'bad-input'` to the sender only. Nobody gets a `view`, and the room is unchanged
    (Review Focus 4).
  - `hello` with `v: 2` gets `error: 'version'`, then the connection is closed.
  - Joining a room ID that doesn't exist without `create` gets `error: 'room-not-found'`.
  - After the last member leaves, `save(null)` is called.
  - A kicked member gets `kicked` and is closed. Their next `hello` gets `error: 'banned'`.
- [ ] **Step 2: Run and watch them fail.** Run: `npx vitest run tests/room-hub.test.ts`
- [ ] **Step 3: Implement `hub.ts`, then `index.ts` and the wrangler config.** The wrangler config uses a
  `new_sqlite_classes` migration for `Room`, which works on the Workers free plan.
- [ ] **Step 4: Run them.** Expected: PASS. Then run `cd relay && npm install && npx tsc --noEmit`: no errors.
- [ ] **Step 5: Smoke test locally.** Run `cd relay && npx wrangler dev`, then connect two WebSocket clients
  (`relay/scripts/smoke.mjs` using Node's `WebSocket`): create, join with approval, add, skip. Expected: both get
  matching views.
- [ ] **Step 6: Commit.** Leave `relay/node_modules` out; add `relay/node_modules` and `relay/.wrangler` to
  `.gitignore`. `git commit -m "Rooms: Cloudflare relay"`

### Task 5: App connection, settings and sign-in check

**Files:**
- Modify:
  - `src/shared/settings.ts`: add `privacy.rooms: false` and `room: { name: string }` (page-writable), plus
    main-only `roomClient: { id: string }`, generated on first use with `crypto.randomUUID()`.
  - `src/shared/config.ts`: add `ROOM_RELAY_URL = 'wss://youputdesk-rooms.<account>.workers.dev'`. Leave a clear
    `TODO(maintainer)` comment; the maintainer fills in the account after deploying.
  - `src/shared/ipc.ts`: add `roomCommand` (page → main, a `ClientMessage` minus `hello`), `roomJoin` (page → main,
    `{ roomId | 'new' }`), `roomLeave`, `roomEvent` (main → page: `ServerMessage`, plus
    `{ t: 'connection', state: 'connecting' | 'open' | 'reconnecting' | 'closed' }`), and `signedIn`
    (page → main, a boolean).
  - `src/main/ipc.ts`, `src/main/index.ts` (`setupRoom()`).
  - `src/preload/page.ts`: add `isSignedIn(): boolean | null`, read from `ytcfg` `LOGGED_IN` in the page world.
- Create: `src/main/room.ts`, `src/shared/room/backoff.ts`
- Test: `tests/room-backoff.test.ts`, `tests/settings.test.ts` (extend it)

**Interfaces:**
- `backoff(attempt: number): number`: 1 s, 2 s, 4 s, 8 s, capped at 15 s, with no randomness (so it's testable).
  Reconnecting keeps retrying until the user leaves.
- `src/main/room.ts`:
  - `setupRoom()`, `joinRoom(roomId: string | 'new')`, `leaveRoom()`, and `currentRoom(): { roomId; you; view } | null`.
  - An `EventEmitter` `roomEvents` with `'view'` and `'left'`, used by Discord (Task 11).
  - `'new'` generates the ID: 16 random bytes, base64url.
  - It refuses to connect unless `privacy.consented && privacy.rooms` and the page has reported signed in. It sends
    `hello` with `roomClient.id` and `room.name`.
  - It keeps a `serverOffset = serverNow - Date.now()` and passes it on with each event.
  - It pings every 20 s.

- [ ] **Step 1: Write the failing tests.**
  - The backoff sequence is `[1000, 2000, 4000, 8000, 15000, 15000]`.
  - The settings defaults have `privacy.rooms === false`.
  - `room` is in `PAGE_WRITABLE`, and `roomClient` isn't.
- [ ] **Step 2: Run them and watch them fail; implement; run them and see them pass.**
- [ ] **Step 3: Check the connection by hand** against `wrangler dev` (`ROOM_RELAY_URL` overridden with the env
  variable `YOUPUTDESK_ROOM_RELAY` in development builds only). Start the app with a test profile and call `joinRoom`
  from the devtools. Expected: `welcome` reaches the page.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: app connection and settings"`

### Task 6: Room tab, consent and joining

**Files:**
- Create: `src/preload/overlay/RoomPanel.tsx`, `src/preload/room.ts` (page-side room state: the store slice and IPC
  glue), `src/shared/room/ui.ts`
- Modify:
  - `src/preload/store.ts`: add `Panel` `'room'`, and `room: RoomUi | null` in `UiState`.
  - `src/preload/overlay/Toolbar.tsx`: add `PANELS`, `{ id: 'room', icon: 'people', label: 'Room', action:
    'openRoom' }`.
  - `src/shared/shortcuts.ts`: add `openRoom`, unbound by default.
  - `src/preload/overlay/icons.tsx`: add `people`.
  - `src/preload/overlay/mount.tsx`, `src/preload/overlay/styles.ts`.
  - `src/preload/overlay/Modals.tsx`: add a rooms line to the first-run Privacy screen, and the rooms consent card.
  - `PRIVACY.md`.
- Test: `tests/room-ui.test.ts`

**Interfaces:**
- `src/shared/room/ui.ts`:
  - `rowActions(view: RoomView, you: string, item: QueueItem): ('remove' | 'moveUp' | 'moveDown')[]`
  - `memberActions(view, you, target: string): ('makeOfficer' | 'removeOfficer' | 'kick')[]`
  - `canAddCurrent(player: PlayerState | null): { ok: true } | { ok: false; reason: string }`. It refuses ads,
    `duration <= 0`, and video IDs that don't look like songs. Private uploads can't be detected reliably; they're
    caught by the other members' `cantPlay` instead.
- `RoomUi = { phase: 'idle' | 'connecting' | 'pending' | 'in' | 'reconnecting'; you: string | null;
  view: RoomView | null; serverOffset: number; error: string | null }`
- **The Room tab's states:**
  - **Signed out:** "Rooms need a YouTube Music account", with a Sign in button that clicks YouTube Music's own
    Sign in.
  - **Rooms off:** a consent card naming what's sent and to whom, with "Turn on rooms".
  - **Idle:** a Display name field (default: the YouTube Music account name if `page.ts` can read it, otherwise
    empty and required), and "Start a room". Joining happens through links (Task 10), not by typing a code.
  - **Pending:** "Waiting for the host to let you in…" and Cancel.
  - **In a room:** the layout from the spec's mockup:
    - Invite copies the link.
    - The "Who can join" select and the "Everyone can control" switch are host only.
    - The member list has role badges and a ⋯ menu, from `memberActions`.
    - Requests (host and officers) have Accept and Deny.
    - Queue rows show "added by" and actions from `rowActions`, with "+ Add the song that's playing".
    - Leave.
- **Errors** shown in the tab:
  - `version`: "Update YouputDesk to join this room."
  - `room-not-found`: "This room has ended."
  - `full`: "This room is full (10 people)."
  - `banned`: "You can't rejoin this room."
  - `not-allowed` after a request: "The host didn't let you in."

- [ ] **Step 1: Write the failing tests** for `rowActions`, `memberActions` and `canAddCurrent`, covering each role
  with `everyoneControls` on and off, and the host's own row (no kick).
- [ ] **Step 2: Run them and watch them fail; implement `ui.ts`; run them and see them pass.**
- [ ] **Step 3: Build the panel and the consent copy.** Add `privacy.rooms` to the first-run privacy screen,
  unchecked.
- [ ] **Step 4: Check it in the app** against `wrangler dev`, with two test profiles (`YOUPUTDESK_PROFILE=room-a`
  and `room-b`), both signed in. Screenshot every state above.
- [ ] **Step 5: Commit.** `git commit -m "Rooms: Room tab, consent and sign-in check"`

### Task 7: Playback sync

**Files:**
- Create: `src/shared/room/sync.ts`, `src/preload/room-sync.ts`
- Modify: `src/preload/page.ts` (add `loadVideo(videoId: string): boolean`), `src/preload/index.ts` (start the sync)
- Test: `tests/room-sync.test.ts`

**Interfaces:**
- `syncStep(local: { videoId: string; position: number; playing: boolean; ad: boolean } | null, view: RoomView,
  serverNow: number, opts: { personalPause: boolean; sittingOut: boolean })`. It returns one of:
  - `{ do: 'none' }`
  - `{ do: 'load'; videoId: string }`
  - `{ do: 'seek'; position: number }`
  - `{ do: 'play' }`, `{ do: 'pause' }`
  - `{ do: 'report'; message: 'loaded' | 'ended' }`

  `serverNow = Date.now() + serverOffset` (Review Focus 3).

  **Rules:**
  - Never act during your own ad, a personal pause, or while sitting out.
  - Load when the video ID differs, including when YouTube Music autoplayed something else.
  - Pause while the room is held or `loadHoldUntil` is in the future.
  - Seek only when `|local − positionAt(view.playback, serverNow)| > DRIFT_S`.
  - Report `loaded` once per `seq` when the right song is playing or buffered.
  - Report `ended` when `position >= duration − 0.5` on the room's song.
- `loadVideo(videoId)`:
  - Navigates YouTube Music inside the page by dispatching `yt-navigate` on `ytmusic-app` with
    `{ endpoint: { watchEndpoint: { videoId } } }`.
  - If the player's video ID hasn't changed within 3 s, it falls back to `location.assign('/watch?v=' + videoId)`.
  - Verify both paths in the app.
- **Can't play:** if after the song loads the player reports an error (an unavailable or age-gated video) or the
  video ID never matches within 10 s, send `cantPlay` and show a notice: "This song isn't available on your account.
  You'll rejoin at the next one."
- **Empty queue:** when `view.playback.item` is null and you're the host, `playNow` whatever YouTube Music plays
  next, so the room keeps going.
- **Rate:** run on the existing 1 s player loop, plus right after each room `view`.

- [ ] **Step 1: Write the failing tests:**
  - "seeks only when off by more than 1.5 seconds" (1.4 → none, 1.6 → seek)
  - "uses relay time, not the local clock" (the same view with a different `serverOffset` gives the same target)
  - "loads the room's song when YouTube Music autoplayed another"
  - "waits paused at 0:00 while the room holds for loading or ads"
  - "does nothing during your own ad or a personal pause"
  - "reports loaded once and ended once per song"
- [ ] **Step 2: Run them and watch them fail; implement `sync.ts`; run them and see them pass.**
- [ ] **Step 3: Implement `loadVideo` and `room-sync.ts`. Check them in two profiles against `wrangler dev`:**
  - Start, skip, seek and pause from the host; both stay within 1.5 s.
  - With autoplay on, the room's next song still wins.
  - A song unavailable to one profile makes that profile sit out.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: playback sync"`

### Task 8: Ad waiting

**Files:**
- Modify:
  - `src/preload/ads.ts`: export `readAdInfo(): { timeLeft: number; skippable: boolean; skippableIn: number | null } | null`.
    `timeLeft` comes from the ad's video element; `skippableIn` comes from YouTube's skip countdown text when
    present, otherwise null.
  - `src/preload/room-sync.ts`: send `adStart` when an ad begins and again every 5 s while it runs; send `adEnd`.
  - `src/preload/overlay/Ambient.tsx`: add a new `RoomWaitBanner`.
- Create: `src/shared/room/wait.ts`
- Test: `tests/room-wait.test.ts`

**Interfaces:**
- `waitLines(view: RoomView, you: string, serverNow: number): { id: string; text: string; canContinue: boolean }[]`.
  Each line reads like:
  - "Waiting for Sam's ad · 0:12 · skippable in 3s"
  - "Waiting for Sam's ad · 0:30 · can't be skipped"
  - "Waiting for Sam's ad · 0:12 · skippable now"

  The countdown is `timeLeft` minus the time since `reportedAt`, floored at 0:00. `canContinue` follows
  `can(...,'continueWithout')` and the any-member rule from Task 2.
- **The banner:**
  - It shows for everyone in the room while it's held, one line per member in an ad, each with "Continue without
    <name>" where `canContinue`. The button is always visible; it doesn't appear after a delay.
  - The member in the ad sees "Everyone's waiting for your ad", next to YouTube's Skip.
  - It respects `reduceMotion` and `announce`: it announces once when the hold starts.

- [ ] **Step 1: Write the failing tests** for `waitLines`: the countdown text, skippable states, two members in ads,
  and `canContinue` for each role, including the host being the one in the ad.
- [ ] **Step 2: Run them and watch them fail; implement; run them and see them pass.**
- [ ] **Step 3: Check it in the app.** Use a free test account in one profile and wait for a preroll. The other
  profile shows the banner and holds at 0:00; Continue without releases it.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: wait for ads together"`

### Task 9: Who can control — gating the app's controls and the page

**Files:**
- Create: `src/shared/room/gate.ts`
- Modify:
  - `src/preload/actions.ts`: run `playPause`, `next`, `previous`, `seekForward`, `seekBack` and `seekTo` through
    the gate. This covers in-app keys, global shortcuts, the tray, the mini player and the taskbar, because they all
    call `runAction`.
  - `src/preload/room-sync.ts`: handle the personal pause.
  - `src/preload/room.ts`: handle page clicks.
- Test: `tests/room-gate.test.ts`

**Interfaces:**
- `gate(cmd: 'playPause' | 'next' | 'previous' | 'seekBy' | 'seekTo', ctx: { inRoom: boolean; canControl: boolean;
  personalPause: boolean })` returns one of:
  - `{ do: 'local' }` (not in a room: behave as today)
  - `{ do: 'room'; message: ClientMessage }` (with control: send `play`, `pause`, `skip` or `seek` with the current
    `seq`; `previous` becomes `seek 0`)
  - `{ do: 'personalPause' }` or `{ do: 'backToRoom' }` (play/pause without control)
  - `{ do: 'blocked'; notice: string }` (next, previous and seek without control: "Only the host can skip in this
    room")
- **Starting songs from the page:**
  - A capturing click listener on YouTube Music's play buttons and song rows, on `/watch` navigations started by a
    click, notices when a member starts a song from the page.
  - With control, it's sent as `playNow` with that song's details from the player once loaded.
  - Without control, the room's song is restored and a toast asks "Add <title> to the room?" with an Add button,
    which sends `add`.
- **The personal pause:** the Room tab shows "Back to room", which clears it and resyncs.
- **The buttons in YouTube Music's own player bar** go through the same gate: intercept clicks on the play, next,
  previous and progress-bar seek in the capture phase while in a room.
- **Unavailable controls look unavailable:** without control, those player-bar buttons are dimmed (a class from the
  theme CSS), with a tooltip giving the reason.

- [ ] **Step 1: Write the failing tests** for each command × control × personal-pause combination, including
  "previous with control seeks the room to 0:00".
- [ ] **Step 2: Run them and watch them fail; implement the gate; run them and see them pass.**
- [ ] **Step 3: Wire it up and check it in the app.** A member without control: a media key pauses only them; Next
  shows the notice; clicking a song tile gives the Add prompt and the room's song keeps playing. With everyone
  controlling: the same click plays for the room.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: host-decided control everywhere"`

### Task 10: Invite links and the join page

**Files:**
- Create: `src/shared/room/links.ts`, `src/main/links.ts`, `docs/site/join/index.html`
- Modify:
  - `src/main/index.ts`: call `app.setAsDefaultProtocolClient('youputdesk')`. Handle `process.argv` on first launch
    and the `argv` of `second-instance`, and show the window.
  - `package.json`: add `build.protocols: [{ name: 'YouputDesk', schemes: ['youputdesk'] }]`, which covers the NSIS
    registry and the Linux `.desktop` `MimeType`.
  - `docs/site/sitemap.xml`: leave the join page out (it's for links only).
- Test: `tests/room-links.test.ts`

**Interfaces:**
- `inviteUrl(roomId: string): string` gives `https://roderio.github.io/youputdesk/join#<roomId>`.
- `parseAppLink(arg: string): { roomId: string } | null`. It accepts `youputdesk://join/<id>` and
  `youputdesk://join/<id>/` and rejects anything else, including IDs that fail `/^[A-Za-z0-9_-]{22}$/`.
- `findLinkInArgv(argv: string[]): string | null`
- **In main:** a parsed link opens the Room tab and joins. If rooms are off or the user is signed out, the tab
  explains what to do first, and keeps the link so it joins once they're ready.
- **`join/index.html`:**
  - Static, no third-party scripts, and the site's own styles.
  - It reads `location.hash` and validates it, then sets `location.href = 'youputdesk://join/' + id`.
  - It shows "Opening YouputDesk…" and, after 2 s, "Don't have it? Download YouputDesk" linking to the site's
    download section.
  - An invalid or missing hash shows "This invite link is incomplete."

- [ ] **Step 1: Write the failing tests** for `inviteUrl`, `parseAppLink` (valid, trailing slash, wrong host, wrong
  ID, injection attempts like `youputdesk://join/../../x`) and `findLinkInArgv`.
- [ ] **Step 2: Run them and watch them fail; implement; run them and see them pass.**
- [ ] **Step 3: Check it on Windows with a packaged build** (`npm run dist` or an unpacked dir build):
  - Clicking a `youputdesk://join/...` link in a browser opens the app into the join flow, whether the app was
    closed or already running.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: invite links and join page"`

### Task 11: Discord — Join room button

**Files:**
- Modify: `src/main/discord.ts`, `src/preload/overlay/RoomPanel.tsx`
- Create: `src/shared/room/presence.ts`
- Test: `tests/room-presence.test.ts`

**Interfaces:**
- `presenceButtons(room: { roomId: string; mode: JoinMode } | null, videoId: string):
  { label: string; url: string }[]`:
  - No room or `invite` mode: `[Listen on YouTube Music]` as today.
  - `accepted` or `public`: `[{ label: 'Join room', url: inviteUrl(roomId) }, Listen on YouTube Music]`.
- `presenceVisible(s: { playing: boolean; ad: boolean; showWhenPaused: boolean; inRoom: boolean }): boolean`. While
  in a room it's true through pauses and ads, so the Join button doesn't vanish.
- `discord.ts`:
  - Uses both helpers, and listens to `roomEvents` (Task 5) to refresh.
  - In a room during an ad, it shows the room's song (from the view), not the ad.
- **RoomPanel:** if `discord.enabled` is off while you're the host in `accepted` or `public` mode, show "Show a Join
  button on your Discord status?", with a button that turns Discord status on (the same setting as in Settings).
- **Optional spike** (keep it to one hour):
  - Set `party` and `secrets.join` on the activity and subscribe to `ACTIVITY_JOIN` via `@xhayper/discord-rpc`.
  - Test with two Discord accounts. If Discord shows its own Join for a Listening activity and the event arrives,
    route it to `joinRoom`. Otherwise drop it and note the result in `relay/README.md`.

- [ ] **Step 1: Write the failing tests** for both helpers across modes and states.
- [ ] **Step 2: Run them and watch them fail; implement; run them and see them pass.**
- [ ] **Step 3: Check it with a second Discord account.** The host's profile shows Join room in `accepted` and
  `public` modes, and not in `invite`. Clicking it opens the join page and then the app.
- [ ] **Step 4: Commit.** `git commit -m "Rooms: Join room on Discord status"`

### Task 12: Finish — copy, docs, What's new, end-to-end check

**Files:**
- Modify: `README.md` (feature list), `PRIVACY.md` (the rooms section, if not complete from Task 6),
  `src/shared/whats-new.ts` (add a `0.6.0` entry, not marked fixes, icon `people`, panel `'room'`),
  `docs/site/index.html` (feature card)
- Test: `tests/whats-new.test.ts` (it still passes)

- [ ] **Step 1: Write the What's new entry.** Title "Listening Rooms". Text: "Listen together with friends: start a
  room, share the Join button on your Discord status, and everyone hears the same song at the same moment, with a
  shared queue you control."
- [ ] **Step 2: Run the full suite and the type checks.** Run: `npx vitest run && npx tsc --noEmit && (cd relay &&
  npx tsc --noEmit)`. Expected: all pass.
- [ ] **Step 3: End-to-end check with three profiles against `wrangler dev`:**
  - **Profile A (host):** start the room in Accepted mode.
  - **Profile B:** opens the invite link and gets approved.
  - **Profile C:** joins after the mode changes to Public.
  - **Then:** make B an officer; B kicks C; C can't rejoin. Hand host to B by quitting A; A comes back within
    30 s and is host again.
  - Screenshot each step. Note anything that didn't match the spec.
- [ ] **Step 4: Commit.** `git commit -m "Listening Rooms: copy, docs and What's new"`
- [ ] **Step 5: Hand back to the maintainer.** Tell them what's needed before release:
  - Deploy the relay.
  - Set `ROOM_RELAY_URL`.
  - Check with real friends on a Discord call.
