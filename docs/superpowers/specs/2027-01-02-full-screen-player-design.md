# Full-screen player: queue, search, room, shuffle and repeat

## Why

Full screen shows the cover, the song and the lyrics, but anything else (what plays next, another song, the room) means leaving it. People want to run a whole evening of music from full screen, alone or in a listening room.

## What it does

The cover, song, seek bar and controls stay on the left and the lyrics in the middle. **Shuffle** and **repeat** sit on either side of previous, play and next. Three buttons at the top right, **Queue**, **Search** and **Room**, open one panel on the right. The lyrics get narrower and stay visible. Pressing the same button again or Escape closes it.

### Queue, outside a room

"Now playing", then "Up next" with a picture, title, artist and length for each song. Clicking a song jumps to it; X removes it.

### Queue, in a room

A switch: **Room's queue** and **Your queue**. It opens on the room's, or on yours while you're listening on your own.

- **Room's queue:** a closed line "Last 5 songs" (opens above "Now playing", oldest first, with + to add one again), "Now playing", then "Up next" with who added each song. Remove and move follow the room's existing rules (`rowActions`).
- **Your queue:** "Add all to the room" above the songs, then the songs saved when you joined, each with + to add it. While you're listening on your own, it's the queue you're playing from instead, as outside a room.

### Search

Until something is typed: your playlists. One opens to its songs, with Play and Shuffle. Typing searches songs, videos, albums and playlists. A song can be played or added; an album or playlist opens first. In a room, + adds to the room's queue. Playing plays for everyone if you have control, and otherwise asks the same question a click on the page does (`playChoice` in `gate.ts`). Artists, podcasts and episodes are left out.

### Room

The people, the invite link, the vote to skip, who can join and Leave; or starting a room. The same parts as the Room panel.

### Last 5 songs (new in rooms)

Everyone in the room gets the same list, including people who join late, and it goes when the room ends. A song is added when it finishes, is skipped, or is replaced by "Play for everyone". A song on Repeat one isn't listed again each time it restarts. It shows in full screen and in the Room panel.

## Approaches

1. **Panel beside the lyrics (chosen).** The lyrics stay on screen while you pick the next song. Costs lyric width, so narrow windows need their own layout.
2. **Panel in place of the lyrics.** Simpler, and works at any width, but the lyrics go away every time you look at the queue.
3. **A sheet over everything.** The most room for search results, but it hides both the song and the lyrics, which makes it another screen rather than part of this one.

Windows of 1080 px and under use approach 2, since there isn't room for both. At 860 px and under the cover and controls are a row above the panel.

## How it works

### Your own queue

YouTube Music's queue element keeps its songs in a store. These were tried on the real site, signed out, on 2027-01-02:

| Action | How | Result |
| --- | --- | --- |
| Read | `ytmusic-player-queue` → `queue.store.store.getState().queue` (`items`, `automixItems`, `selectedItemIndex`) | the same order as the page |
| Jump | the row's own play button | plays it, also in YouTube Music's picks |
| Remove | `queue.removeItem(itemId)`, the queue's own method | gone from the store, the page and YouTube's copy |
| Add | `music/get_queue` for the song, then dispatch `ADD_ITEMS` | at the end, before YouTube Music's picks |
| Play a playlist shuffled | `watchPlaylistEndpoint` with `params: wAEB8gECGAE%3D` | shuffled, about 1.2 s |

`MOVE_ITEM` works too, but moving your own songs isn't part of this.

### Search and playlists

`search` on YouTube Music's own data API, called the way the app already reads playlists. The parsers are pure functions in `src/shared/room/ytm.ts`, tested on saved responses. Two searches go out at once: songs alone (more of them, with their lengths) and the mixed one (the top result, albums, playlists, videos). A result without a length is looked up before it's added to a room, as the app already does for a song added from the page. "Your playlists" is `browse` with `FEmusic_liked_playlists` and needs a signed-in account.

### The last 5 songs

`Room.recent` holds at most 5 songs, oldest first. `newSong()` adds the song that's leaving. It can't use `Room.played`, which is emptied by Repeat queue and misses "Play for everyone". `recent` goes out in the room's view. The app treats it as possibly missing, so an app on an older relay just doesn't show the line. `PROTOCOL_VERSION` stays 1.

**The relay has to be deployed for this part.** Nothing else depends on it.

### Keys

Escape closes the panel first, then full screen. Keys typed in the search box stay in it: they're stopped at the window, because one of YouTube Music's listeners takes the space bar before the overlay hears it. The controls don't fade away while the panel is open.

### Changing songs quickly

`loadVideo()` loads the song's page when YouTube Music hasn't switched within 3 seconds. Each song had its own timer, so picking several quickly loaded the page of an earlier one, which undid the later choice and closed full screen. Now only the newest song is waited for.

## Not doing

- Moving songs in your own queue.
- Filters in search (songs only, albums only).
- Liking, saving or editing playlists from full screen.

## Testing

Unit tests for the room rule, the parsers and the queue reader. Then the real app: alone, in a room with two people on a local relay, in a narrow window, right to left, with high contrast, performance mode and reduced motion.
