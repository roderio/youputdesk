/**
 * What's new: the notes the app shows once after an update, and anytime from Settings → Help.
 *
 * When cutting a release, add an entry for its version at the top. Mark a release of small fixes with `fixes: true`:
 * it joins the history but doesn't open the window by itself. A version without an entry shows nothing.
 * Keep each item to a sentence or two, about what people notice, not how it works.
 */

export interface ReleaseNote {
  version: string
  /** Only small fixes: listed in the history, but doesn't open the window on its own. */
  fixes?: boolean
  items: {
    /** One of the overlay's icon names. */
    icon: string
    title: string
    text: string
    /** A panel that shows the feature, so the note can offer to open it. */
    panel?: 'eq' | 'lyrics' | 'room' | 'themes' | 'shortcuts' | 'settings'
  }[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.6.1',
    items: [
      {
        icon: 'play',
        title: 'The new player for everyone',
        text: 'YouputDesk now uses YouTube Music’s new player, with the controls in the middle, even if YouTube Music gave you the classic one. To switch back, set Settings → Player layout to YouTube Music’s choice.',
        panel: 'settings',
      },
      {
        icon: 'repeatOne',
        title: 'Repeat one shows correctly',
        text: 'With the new player, Repeat one no longer shows as Repeat all, and Skip silence now starts the song again instead of moving on to the next one.',
      },
    ],
  },
  {
    version: '0.6.0',
    items: [
      {
        icon: 'people',
        title: 'Listening Rooms',
        text: 'Listen together with friends: start a room, share the Join button on your Discord status, and everyone hears the same song at the same moment, with a shared queue you control. Add songs, albums or whole playlists from YouTube Music’s menus, vote to skip when you can’t, and press Catch up after listening on your own.',
        panel: 'room',
      },
    ],
  },
  {
    version: '0.5.5',
    fixes: true,
    items: [
      {
        icon: 'globe',
        title: 'A clear offline screen',
        text: 'Without a connection, YouputDesk now says you’re offline instead of showing a blank window, and reconnects by itself when you’re back online. The screen follows your system’s light or dark setting.',
      },
      {
        icon: 'window',
        title: 'The Linux AppImage no longer needs libfuse2',
        text: 'It now runs on Ubuntu 22.04 and later, and other current distros, without installing FUSE 2 first.',
      },
    ],
  },
  {
    version: '0.5.4',
    fixes: true,
    items: [
      {
        icon: 'lyrics',
        title: 'Lyrics start at the top',
        text: 'Synced lyrics no longer open with an empty space above the first line.',
        panel: 'lyrics',
      },
    ],
  },
  {
    version: '0.5.3',
    items: [
      {
        icon: 'bolt',
        title: 'Faster long pages',
        text: 'Playlists and other long pages scroll smoothly again, and panels stay quick on them. YouTube Music kept hidden loading spinners turning, which made the page redraw all the time; YouputDesk now pauses them while they’re out of sight.',
      },
      {
        icon: 'lyrics',
        title: 'Sharper lyrics',
        text: 'Synced lyrics no longer blur the lines away from the one being sung.',
        panel: 'lyrics',
      },
      {
        icon: 'note',
        title: 'Your update history',
        text: 'This window now lists everything since the version you had before, with earlier versions below.',
      },
    ],
  },
  {
    version: '0.5.2',
    fixes: true,
    items: [
      {
        icon: 'sparkle',
        title: 'Album art background fills the page',
        text: 'With Album art background on, the home page’s own header picture no longer covers the top of it.',
        panel: 'themes',
      },
    ],
  },
  {
    version: '0.5.1',
    fixes: true,
    items: [
      {
        icon: 'palette',
        title: 'Themes reach the top of the page',
        text: 'With a theme on, the top of the home, artist and album pages takes the theme colour too.',
        panel: 'themes',
      },
    ],
  },
  {
    version: '0.5.0',
    items: [
      {
        icon: 'play',
        title: 'Smooth transitions',
        text: 'When one song leads into the next, it fades out and the next one fades in. Choose how long each fade takes in Settings → Playback.',
        panel: 'settings',
      },
      {
        icon: 'next',
        title: 'Skip silence at the end',
        text: 'When a song goes quiet in its last seconds, YouputDesk moves on instead of playing the silence.',
        panel: 'settings',
      },
      {
        icon: 'sparkle',
        title: 'Gentle motion',
        text: 'Sections rise in as a page opens, covers lift under the pointer, and buttons give a little when pressed. Performance mode and Reduce motion turn it off.',
      },
      {
        icon: 'palette',
        title: 'Cleaner themes',
        text: 'The dark bands that repeated down some pages under a theme are gone.',
        panel: 'themes',
      },
      {
        icon: 'sparkle',
        title: "What's new",
        text: 'This window. It shows up once after an update with new features, and anytime from Settings → Help.',
      },
    ],
  },
  {
    version: '0.4.0',
    items: [
      {
        icon: 'lyrics',
        title: 'Word-by-word lyrics',
        text: 'For songs on Unison, a community lyrics database, each word lifts and glows as it’s sung.',
        panel: 'lyrics',
      },
      {
        icon: 'lyrics',
        title: 'Smoother line-by-line lyrics',
        text: 'The line being sung lifts and glows.',
        panel: 'lyrics',
      },
    ],
  },
  {
    version: '0.3.0',
    items: [
      {
        icon: 'window',
        title: 'Linux',
        text: 'YouputDesk now runs on Linux too, as an AppImage or a .deb package, on x64 and ARM64. Linux support is in beta.',
      },
    ],
  },
]

/** Compares dotted version numbers numerically: negative if a is older, 0 if equal, positive if newer. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * Notes someone hasn't seen yet, newest first: everything after the version they last saw, up to the one running.
 * `seen` is empty for people who upgraded from before this window existed; they get this version's notes only.
 */
export function unseenNotes(notes: ReleaseNote[], current: string, seen: string): ReleaseNote[] {
  if (!seen) return notes.filter((n) => n.version === current)
  return notes.filter((n) => compareVersions(n.version, seen) > 0 && compareVersions(n.version, current) <= 0)
}

/** Whether to open the window at launch: something new since the version last seen, beyond small fixes. */
export function shouldShowNotes(notes: ReleaseNote[], current: string, seen: string): boolean {
  return unseenNotes(notes, current, seen).some((n) => !n.fixes)
}

/**
 * The window's history, newest first: `fresh` is everything since the version someone had before (shown as new),
 * `earlier` the versions before that. Opened again later, nothing is fresh and it's all history.
 */
export function notesHistory(notes: ReleaseNote[], current: string, seen: string): { fresh: ReleaseNote[]; earlier: ReleaseNote[] } {
  const upToNow = notes.filter((n) => compareVersions(n.version, current) <= 0)
  const fresh = unseenNotes(notes, current, seen)
  return { fresh, earlier: upToNow.filter((n) => !fresh.includes(n)) }
}
