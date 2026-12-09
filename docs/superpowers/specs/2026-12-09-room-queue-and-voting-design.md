# Listening Rooms: adding songs, queue controls, voting and staying in sync — design

Date: 2026-12-09. Builds on `2026-12-08-listening-rooms-design.md` (the rooms design), which still holds where this
document is silent.

## Why

Found while testing rooms.

- The Room panel's only way to add a song is **Add the song that's playing**. To add a different song, you first
  have to start it on the page. With control, that changes the song for the whole room; without, the room's song
  comes back and a pop-up offers to add yours. Either way, you leave the song everyone is listening to just to add
  one, and clicking a song by accident does the same.
- The room has no shuffle or repeat, and people without control can't do anything about a song or a wait they don't
  like.

## Goals

1. **Adding songs** without leaving the room's song: from YouTube Music's right-click and ⋮ menus (songs, albums,
   playlists), whole playlists, and your own queue. With caps, so one person can't bury everyone else's picks.
2. **Shuffle, Repeat queue and Repeat one** for the room.
3. **Voting** for members without the power to act: vote to skip the song, and vote to stop waiting for someone's ad.
4. **Staying in sync on purpose:** ask before a click on another song changes anything, let people **listen on their
   own** for a while, and give them a **Catch up** button.

It ships as one PR, built in four parts in this order. The typing fix on `fix/overlay-typing` (keys typed in the
app's text fields no longer set off YouTube Music's hotkeys) ships in the same PR.

## Non-goals

- Searching for songs inside the Room panel. YouTube Music's own search plus the right-click menu covers it.
- **Play next** in the room from the menu. Reordering already exists in the Room panel.
- Taking turns or interleaving people's songs.
- Removing many songs at once.
- Voting on anything else (removing songs, kicking, settings).
- A hidden random play order (see Shuffle).

## Anti-goals (a failure even if it works)

- Adding a song changes or interrupts what anyone is hearing.
- A click on a song changes what the whole room hears without the person meaning to.
- A playlist add sends anything to a server other than YouTube Music (from your own app, as you) and the YouputDesk
  relay (as today).
- The app's own menu items break or hide YouTube Music's items when YouTube Music changes its page.
- A vote lets members overrule the host or officers, or someone listening on their own holds the room up.

## Decided by the user

- **Anyone in the room can add anything, with caps:** at most **50 songs per add**, at most **200 songs waiting** in
  the room's queue.
- **Songs are looked up from YouTube Music, inside the app** (approach 1 below).
- Ways to add: **Add to room queue** when right-clicking a song or a playlist; a whole playlist; the queue that's
  playing.
- **My queue holds your own songs by default, with an option to include YouTube Music's picks.**
- **A long playlist goes in 50 at a time**, picking up where it left off, **and** there's an option to add its first
  50 again.
- **Shuffle, Repeat queue and Repeat one** buttons.
- **Vote to skip**, and **vote to stop waiting** for someone ("don't wait for Sam").
- **Hosts and officers are out of voting:** they act immediately and aren't counted.
- **A vote needs at least 2 votes**, as well as more than half, so one member can't skip alone.
- **Play for everyone on a playlist plays only its first song.**
- **An alert before a song change takes someone out of sync, and a Catch up button.**
- Mockups of these were shown and accepted with the voting correction above.

## Approaches considered (for adding songs)

1. **Look songs up from YouTube Music, inside the app (chosen).** The app adds its own item to YouTube Music's menus,
   reads the song or playlist ID the menu already carries, and asks YouTube Music's data API for the songs, from the
   page, with the person's own signed-in session. Nothing on screen changes; private playlists and Liked songs work.
2. **Let YouTube Music load the playlist into your own queue, then read it off the screen.** No API calls, but it
   rewrites your Up next list while you're in a room, and it depends on how the page looks.
3. **The relay fetches playlists.** Private playlists wouldn't work, and the relay would start talking to YouTube on
   its own, against the rooms design's privacy promise that the relay only passes messages along.

The other three parts have one sensible way each, described below.

## Part 1: Adding songs

Proposed; my calls unless marked as the user's.

### The menu item

- While you're in a room, YouTube Music's right-click and ⋮ menus get one more item at the top: **Add to room
  queue**, with the app's people icon, styled like YouTube Music's own items.
- For a playlist or album that's partly in the room's queue already, a second item shows under it: **Add the first
  50 again** (the user's option). The first item then reads **Add the next 50**.
- The items only show when the menu has a target the app can add: the menu's own **Add to queue** entry carries
  `queueAddEndpoint.queueTarget` with either a `videoId` (a song) or a `playlistId` (a playlist or an album). I
  checked in the app that a song's right-click menu carries the `videoId`. If there's no such target (an artist page,
  say), nothing is added.
- Outside a room, nothing is added to the menus.
- The app adds its items to the page's DOM when the menu opens and removes them when it closes. YouTube Music's own
  items are never touched. If the menu's structure isn't recognised, the app adds nothing.

### Looking up songs

- **A song:** title, artist and length come from YouTube Music's data API for that `videoId`.
- **A playlist or album:** the app asks YouTube Music's data API for the playlist's songs, following its "more"
  pages. Songs with no `videoId` (unavailable ones) are skipped.
- The requests go from the page's main world, the same way YouTube Music's own requests go: its own API key, context
  and sign-in header, so private playlists and Liked songs work.
- If the lookup fails (YouTube Music changed its API, no connection), a toast says "Couldn't get that playlist's
  songs from YouTube Music." Nothing is sent to the room.

### The Room panel's Add menu

The **Add the song that's playing** button becomes an **Add ▾** button:

```
Up next · 14 of 200
  + Add ▾
    The song that's playing
    My queue (12 songs)
    ☐ Include YouTube Music's picks
  Tip: right-click any song, album or playlist to add it
```

### My queue

In a room, each person's Up next list isn't their own queue: when the room moves to a song, the app starts it the way
clicking a song does, and YouTube Music fills Up next with its own mix. So **"the queue that's playing" means the list
you had before you started or joined the room.**

- When you start or join a room, the app keeps a copy of your Up next list as it is at that moment, after the song
  that's playing, in two parts: **your songs** (the list itself) and **YouTube Music's picks** (its Automix section).
  It's kept in main's memory (so a page reload doesn't lose it), and dropped when you leave the room.
- **My queue (N songs)** adds your songs. A playlist or album you started counts. A radio started from a single song
  counts as it is, because YouTube Music doesn't mark which of its songs you chose (user's choice: your songs only).
- **Include YouTube Music's picks** (user's option) adds the Automix songs after yours; the count follows it. It's
  off by default and remembered as a setting (`room.queueIncludesPicks`).
- My queue is greyed out with "Your queue was empty when you joined" when there's nothing to add.
- Adding it again picks up where it left off, like a playlist.

### Caps, duplicates and feedback

- One add sends at most **50 songs** (user).
- **A long playlist goes in 50 at a time** (user). **Your app remembers how far you've added each playlist, and My
  queue, for as long as you're in this room** (my call; in main's memory, dropped when you leave). The next add
  carries on from there, even after the earlier songs have played, and also leaves out songs still waiting in the
  queue. Adding a 120-song playlist again brings in songs 51–100, then 101–120; after the end, it starts from the top
  again.
- **Add the first 50 again** (user's option) takes the playlist's first 50 playable songs as they are, even if some
  are already queued.
- The room's queue holds at most **200 songs** waiting (user); the song that's playing doesn't count. An add that
  doesn't fit adds as many as fit; when the queue is full, nothing is added.
- **Duplicates (my call):** every add except "first 50 again" skips songs already waiting in the room's queue, so
  adding the same thing twice never doubles it. The relay checks too, for songs others added meanwhile. The song
  that's playing can always be added again.
- The relay enforces all of this from the shared room logic, so a modified app can't get around it.
- A toast says what happened: "Added *Song title* to the room." · "Added 24 songs to the room." · "Added the first 50
  songs of *Playlist*." · "Added the next 50 songs of *Playlist*." · "Added the last 20 songs of *Playlist*." ·
  "Added 12 of 50 songs: the room's queue is full (200 songs)." · "The room's queue is full (200 songs)." · "Those
  songs are already in the room's queue."

## Part 2: Shuffle and repeat

Room-wide, so only people with control can use them (the rooms design's control rules). Everyone sees the state.

- Three buttons in the Room panel under the song that's playing: **Shuffle**, **Repeat queue**, **Repeat one**.
  Repeat queue and Repeat one are one setting with three values (off, queue, one); pressing the lit one turns it off.
- In a room, YouTube Music's own shuffle and repeat buttons in the player bar drive the room's, through the same gate
  as play and pause, so nobody's player drifts. Without control, they do nothing and say why, like play and pause do.
- **Shuffle (my call)** reorders the room's queue once, in front of everyone, so everyone sees what's next. Songs
  added later go at the end. It's an action, not a mode.
- **Repeat queue:** the room remembers the songs it has played, in order (songs that ended or were skipped), up to
  200. When the queue runs out with Repeat queue on, those songs become the queue again (new IDs, same order) and
  the room plays on. This takes the place of the rooms design's "empty queue plays YouTube Music's suggestion" while
  Repeat queue is on. Repeat queue doesn't count against the 200 cap beyond the songs it puts back.
- **Repeat one:** when the song ends, it starts again from the top for everyone. Skip still moves on to the next song.
- The relay keeps the played list, and drops it when the room ends.

## Part 3: Voting

- **Who votes (user's rule):** only members who can't do the thing directly. The host and officers never vote and
  aren't counted; they skip and go on without someone immediately. Members listening on their own, reconnecting, or
  being waited on don't vote either.
- **Passing:** more than half of the members who may vote, **and at least 2 votes** (user). In a room of the host and
  one friend, the friend can't skip alone. With "Everyone can control" on, everyone can skip directly,
  so there's no skip vote. If nobody may vote, there's no vote button.
- **Vote to skip:** a **Vote to skip (1 of 3)** button on the playing song. Pressing it again takes the vote back.
  Votes reset when the song changes. When it passes, the song skips as if someone with control pressed Skip.
- **Vote to go on without Sam:** while the room waits for Sam's ad, members who can't press **Continue without Sam**
  see **Vote to go on (1 of 2)** in the waiting bar. When it passes, it does what Continue without Sam does. Votes
  reset when the wait ends.
- The counts update live as people vote, join or leave; a vote can pass because someone left.
- **The host can turn voting off** (my call) in room settings: **Let members vote**, on by default.

## Part 4: Staying in sync

### Ask first

- In a room, a click that would start a different song (the places the app already watches: list rows, cards, play
  buttons, links to a song) is stopped, and a small prompt opens:

```
You're in a listening room
  Play for everyone        (only with control)
  Add to the room's queue
  Listen on my own
  Cancel
```

- **Play for everyone** plays it for the room now, as with control today. For a playlist or album, **only its first
  song plays** (user); the rest isn't added. Add to room queue is there for that.
- **Add to the room's queue** adds it, the same as the menu item.
- **Listen on my own:** see below.
- **Cancel** does nothing.
- If a song change gets past the prompt anyway (a way of starting songs the app doesn't watch), the room's song comes
  back for everyone, as for members without control today, and the same prompt opens. A click never silently changes
  the whole room's song any more.

### Listen on my own

- You stay in the room: you see the queue, can add songs, and keep your roles. Your player plays what you picked, and
  the app stops following the room for you.
- Others see **on their own** next to your name. The room doesn't wait for your ads, and you don't count in votes.
- A bar stays on screen: **You're listening on your own · Catch up**.
- **Leave room** stays a separate button (my call, not objected to): friends often step away for one song and come
  back.
- Your Discord status follows what you hear, and keeps the Join room button (my call).
- **Your controls are yours** (my call): while you're on your own, the player bar and media keys control only your
  own player, never the room. The Room panel's buttons still act on the room, as your role allows.
- **The room's next song never comes from someone on their own** (my call): today, with an empty queue, the host's
  app gives the room whatever YouTube Music plays next for the host. If the host is on their own, the longest-present
  member who is in sync does that instead; if nobody is, the room stops at the end of the song.
- **A personal pause is listening on your own** (my call): today, someone without control who pauses gets a
  personal pause and a "Back to room" button. That becomes this same state, with the bar reading **Paused on your
  own · Catch up**, so someone who paused and walked away isn't counted in votes. Pressing Play catches you up, as
  today.
- **Being on your own ends only when you choose:** Catch up, Play after a personal pause, or Leave room. It doesn't
  end by itself.

### Catch up

- **Catch up** takes you back to the room's song at the room's moment, and you're in sync again.
- It also shows when you fall out of sync another way: a song that wouldn't play for you, or a sync that couldn't
  settle after your connection came back. The bar then reads **Out of sync with the room · Catch up**.

## Protocol and relay

New client messages, each checked like today's:

- `{ t: 'addMany', items: NewItem[], allowDuplicates?: boolean }`: 1 to 50 items. `allowDuplicates` is only for
  "first 50 again". The relay applies it in one step and answers the sender with
  `{ t: 'added', added: number, skipped: number, full: boolean }`.
- `add` stays, now also refusing when the queue is full (`queue-full`, a new `RoomError`).
- `{ t: 'shuffle' }` and `{ t: 'setRepeat'; mode: 'off' | 'queue' | 'one' }`: need control.
- `{ t: 'voteSkip'; seq: number; on: boolean }` and `{ t: 'voteContinue'; id: string; on: boolean }`.
- `{ t: 'setVoting'; on: boolean }`: needs the room-settings permission.
- `{ t: 'setSolo'; on: boolean }`: listening on your own, or caught up.

The room (and so its view) gains: `repeat`, `played` (relay-only list behind Repeat queue; the view needs only its
length), `voting`, the current votes (member IDs, already visible in the view's member list), and a `solo` flag per
member.

- `MAX_MESSAGE_BYTES` goes from 8 KiB to 32 KiB, to fit 50 songs with long titles.
- Size check: 200 waiting plus 200 played songs make a stored room well under the SQLite-backed Durable Object's 2 MB
  value limit; a `view` of 200 waiting songs is about 30–90 KB, sent to at most 10 members per change.
- `PROTOCOL_VERSION` stays 1. Older apps never send the new messages and ignore new fields. **The relay is deployed
  before the app ships** (the user deploys it), so a new app never meets an old relay.

## Privacy

PRIVACY.md gets one line: to add a playlist to a room, the app asks YouTube Music for that playlist's songs, as you,
like YouTube Music itself does. The relay gets the same kinds of song details it gets today, just more of them, plus
votes and whether you're listening on your own, and keeps them only while the room exists.

## Left to the builder

- Which YouTube Music API endpoints and fields to use (`browse` with `VL<playlistId>`, and `player` or `next` for a
  single song, are the likely ones), and how to read a playlist's name for the toast. Verify against the live API and
  keep the parsing in pure functions tested on saved sample responses.
- How to detect a menu opening and find its target (a `MutationObserver` on YouTube Music's popup container is the
  likely way; reading the target needs the page's main world, like `page.ts`).
- How to read the Up next list and tell its Automix section apart.
- How the prompt finds what a click would have played (the clicked item's data in the main world).
- Where selectors live (`src/shared/selectors.ts`), styling, and whether single songs go as `addMany` with one item.

## Testing

- Pure logic gets unit tests, test first: caps, duplicates, `addMany` parsing, shuffle, repeat (queue running out,
  Repeat one at the end, skip under Repeat one), vote counting (who may vote, passing, people leaving, resets), solo
  members left out of waits and votes, and parsing of saved YouTube Music responses.
- In the app, with three test profiles and the local relay: add from the menu (song, album, playlist, next 50, first
  50 again), My queue with and without picks, fill the queue to 200; shuffle and both repeats; vote to skip and to go
  on while one profile sits in a real ad; click a song and try each prompt choice; listen on my own and catch up.
  Check throughout that nobody else's song changes or pauses unless it should.
- Public playlists and albums can be looked up signed out, so the test profiles cover them. Private playlists and
  Liked songs need a signed-in Google account: the user checks those on the deployed relay after redeploying it.
