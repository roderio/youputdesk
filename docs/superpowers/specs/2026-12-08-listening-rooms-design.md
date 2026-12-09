# Listening Rooms — design

Status: draft, awaiting approval. Date: 2026-12-08.

## Why

Friends who are already on a Discord call want to listen to the same music at the same moment, and to join each other
the way Spotify users join from a friend's Discord status. Today YouputDesk only shows "Listening to <song>" on Discord;
there is no way to listen together.

Success: a friend clicks your Discord status, YouputDesk opens into your room, and within a few seconds they hear the
same song at the same position. The host keeps control of who's in the room and who can change the music.

## Goals

- A host starts a room. Friends join from a link, mainly the button on the host's Discord status.
- Everyone hears the same song at the same position, give or take about a second.
- A shared queue that friends add songs to.
- The host decides who can control playback, and can hand out an officer role.
- Ads on free accounts pause the whole room until every ad has finished.

## Non-goals

- Streaming audio between people. Each person plays the song from their own YouTube Music account.
- Voice or text chat. Friends already talk on Discord.
- Guests. Only people signed in to YouTube Music (a Google account) can use rooms.
- Anything outside YouputDesk. A web browser or the phone app can't join a room.

## Anti-goals (a failure even if it works)

- One friend's ad, slow network or frozen app holding the whole room hostage with no way out.
- Strangers getting into a room the host meant to keep private.
- Sending anything the user didn't agree to. Rooms go behind a privacy prompt like online lyrics do.
- Drift that people can hear: two people on the same Discord call hearing the same song a few seconds apart.

## Constraints from the project

- YouputDesk is Electron around music.youtube.com. Playback is driven through the page's player in the preload
  (`src/preload/page.ts`: `playerCommand`, `readPlayer`), and the main process gets the state through `player`
  (`src/main/player.ts`).
- Ads are detected already (`src/preload/ads.ts`), along with the Skip button.
- Discord Rich Presence lives in `src/main/discord.ts` (`@xhayper/discord-rpc`, local IPC). The status currently
  carries one button, "Listen on YouTube Music". Discord shows status buttons to other people, not to yourself.
- The app is single-instance (`requestSingleInstanceLock` in `src/main/index.ts`). There is no link handler
  (`youputdesk://`) yet.
- The website is GitHub Pages at https://roderio.github.io/youputdesk/ (`docs/site`, `.github/workflows/pages.yml`).
- Settings use electron-store (`src/shared/settings.ts`). Every network feature is off until the privacy screen has
  been seen and the feature turned on (`privacy.consented` plus a per-feature switch).
- There is no sign-in detection today. YouTube Music's page knows (`ytcfg` `LOGGED_IN`, and the avatar button in
  place of "Sign in").

## Approaches considered

1. **A small relay on Cloudflare (Workers + Durable Objects)** — chosen. One Durable Object per room holds the
   room's state and the WebSocket of every member. It works on any network, a room survives the host leaving, and
   Cloudflare's free plan covers a group of friends. Costs: a Cloudflare account and a one-time deploy, and song IDs
   and display names pass through it (hence the privacy prompt).
2. **Peer-to-peer with the host's app as the hub (WebRTC).** It still needs a server for friends to find each
   other, plus a paid relay (TURN) for the networks where a direct connection fails. A room has to be rebuilt when
   the host leaves. Rejected: more work and less dependable.
3. **A ready-made realtime service (Firebase or similar).** No server code, but the data lives with a third party.
   And since the app can't keep a key secret, anyone could spam or wipe rooms unless the access rules are written
   carefully. Rejected.

Discord itself can't carry the messages: apps can set a status but not talk to each other through it.

## Decided by the user

- **Who it's for:** friends on a Discord call, joining from the host's Discord status.
- **Control.** The host decides.
  - The room starts host-led: only the host plays, pauses, skips, seeks and reorders.
  - The host can switch on "Everyone can control", which lets every member do those things.
  - Friends can always add songs to the queue.
- **Officers.** The host can make any member an officer, and take it back. Officers can remove songs from the queue
  and kick members.
- **Who can get in.** The host picks one of three modes and can change it at any time. Anyone who can see the
  host's Discord profile sees their status (including people in large servers), so the modes differ in whether the
  status offers a way in:
  - **Invite-only:** no Join button on the Discord status. The host shares the link by hand, for example in the
    call's chat, and anyone with the link joins.
  - **Accepted users only** (the default for a new room): the status shows the Join button. Clicking it, or opening
    the link, sends a request, and the person gets in once the host or an officer accepts.
  - **Public:** the status shows the Join button, and anyone who clicks it joins straight away.
  - There is no list or directory of rooms. "Public" means public to whoever can see the host's status or link.
- **Ads.**
  - When anyone in the room is in an ad, everyone's music pauses.
  - Everyone sees a message naming who is in an ad, with a countdown taken from the ad's own time left, and whether
    the ad is skippable (and in how long).
  - The person in the ad gets their usual Skip button.
  - The room resumes, together, once every member's ad has finished.
  - **"Continue without <name>"** is always shown while the room waits: no delay before it appears. Using it lets
    the room play on, and that member catches up when their ad ends.
- **Guests are excluded.** Rooms need a signed-in YouTube Music account; signed-out users see why and a way to
  sign in.
- **Transport:** the Cloudflare relay.

## Proposed (my calls, open to correction)

- **Room tab.** A new "Room" tab in the panel, next to Lyrics:

  ```
   Room · 3 listening            [Invite] [Leave]
   ● You (host)  ● Sam (officer)  ● Alex
   Who can join: Accepted users only ▾    Everyone can control [ off ]
   ─────────────────────────────
   Now: Bohemian Rhapsody · Queen
   Up next
    1. Dreams · Fleetwood Mac      added by Sam
    2. Hey Ya! · OutKast           added by you
   [+ Add the song that's playing]
  ```

  Every song row and the page's own menus get an "Add to room" action. The minimum is "add the song that's
  playing"; adding from search results and song menus is the builder's call.
- **Removing songs.**
  - The host and officers can remove any song.
  - A member can remove the songs they added.
  - With "Everyone can control" on, anyone can remove any song.
- **Accepting join requests.** In "Accepted users only" mode, the host and officers both see and accept requests.
- **"Continue without <name>".** Only the host and officers can press it. The person in the ad can't skip the wait
  for themselves (their Skip button does that), and other members shouldn't overrule them.
- **Kicking.** A kicked member is removed and can't rejoin that room. They're blocked by a random ID their app
  keeps, which is good enough between friends. Kicking the host isn't possible.
- **The host leaving.** Host passes to the longest-present officer, otherwise the longest-present member. The room
  ends when its last member leaves.
- **Joining late.** A late joiner starts at the current song and position.
- **Names.** A member's display name defaults to their YouTube Music account name. They can change it in the Room
  tab before joining. No email or account ID is sent.
- **Room size.** Up to 10 members.
- **Invite link.**
  - Each room has an unguessable ID, and its link is `https://roderio.github.io/youputdesk/join#<id>`.
  - That page tries to open `youputdesk://join/<id>`. If nothing opens, it offers the download.
  - The app registers the `youputdesk://` protocol on Windows and Linux, and handles it on first launch and in
    `second-instance`.
  - The ID goes after `#`, so it isn't sent to GitHub.
- **Discord status.**
  - In Accepted users only and Public rooms, the status button becomes "Join room" with the invite link. A second
    button keeps "Listen on YouTube Music".
  - In Invite-only rooms the status shows the song as usual, with no Join button.
  - The builder also tries Discord's own Join button (party plus join secret over local RPC) on two accounts. It's
    kept if it works with a Listening status, and dropped quietly if not. The link button doesn't depend on it.
- **Keeping in sync.**
  - The relay owns the room's playback state: song, whether it's playing, the position, and the time that position
    was taken.
  - Each app plays from that state and corrects drift: a seek when it's off by more than about 1.5 s, nothing below.
  - When a song ends, the room moves to the next song in the room queue. YouTube Music's own queue and autoplay are
    ignored while in a room. With an empty room queue, the room plays YouTube Music's suggestion from the host's
    app, so the music doesn't just stop.
- **Ad waiting.**
  - Each app reports when its ad starts and ends, with time left and whether it's skippable.
  - The relay holds the room while any member is in an ad and resumes once none are.
  - Ads at the start of a song (the usual case) hold everyone at 0:00.
- **Controls.** A member without permission sees the play, skip and seek controls as unavailable, with a short
  reason, rather than having their press undone.
- **Acting on the page itself** (song tiles, search results, "Play" in menus):
  - A member without control who starts a song from the page gets "Add to room?" instead. The room keeps playing.
  - A member with control who does the same plays that song for the whole room.
- **Other ways in** (media keys, global shortcuts, tray, mini player, taskbar buttons):
  - Play and pause from a member without control is a **personal pause**. The Room tab then shows "Back to room",
    which resyncs them to the room.
  - Next, previous and seek from a member without control do nothing and show a short notice.
- **Songs a member can't play** (private uploads, region-blocked, age-restricted):
  - That member sits the song out with a notice, and rejoins at the next song. The room doesn't skip it for everyone.
  - "Add the song that's playing" refuses private uploads and podcast episodes, since friends couldn't play them.
- **Starting a song together.** Each new song waits until every member has loaded it, then all start at 0:00.
  - The wait is capped at 5 seconds. Anyone still loading after that joins late with a seek.
  - Ads are different: the room waits for them in full, as decided above.
- **Dropped connections.**
  - A member whose connection drops (sleep, network blip, restart) stays in the room for 30 seconds, shown as
    "reconnecting". Ad waiting ignores them meanwhile.
  - Coming back within 30 seconds restores them as they were, host and officer roles included. After that they count
    as having left, and the host role passes on as described.
- **"Continue without <name>" when nobody can press it.** If the member being waited on is the host, or no host or
  officer is free (all of them are in ads), every member can press it.
- **Discord status while in a room.**
  - In a room, the status stays up through pauses and ads, so the "Join room" button doesn't keep vanishing. This
    overrides the usual paused and ad hiding rules.
  - If Discord status is off when the host starts a room, the Room tab offers to turn it on, under its own consent
    as today.
- **Privacy.** Rooms are off until turned on, like Discord status and online lyrics. The prompt says what's sent:
  song IDs and titles, display names, and the room's queue, to the YouputDesk relay. The relay keeps room state only
  while the room exists: no logs of who listened to what.
- **Relay location.** In this repo, under `relay/`, deployed with Wrangler by the maintainer. The app's relay URL is
  a constant in `src/shared/config.ts`.

## Left to the builder

- The message protocol between app and relay, and its versioning: an older app joining a newer room should get a
  clear "update YouputDesk" message.
- How "Add to room" hooks into YouTube Music's song menus.
- How sign-in is detected, robustly.
- Rate limits on the relay: per connection, and on creating rooms.
- How to test: unit tests for the room state machine (permissions, ad waiting, host hand-off), which should live in
  shared code that both the relay and the app can import, plus an in-app check with two test profiles.
