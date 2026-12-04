/**
 * What's new: the notes the app shows once after an update, and anytime from Settings → Help.
 *
 * When cutting a release with new features, add an entry for its version at the top. A version without an entry
 * (a small fix) shows nothing. Keep each item to a sentence or two, about what people notice, not how it works.
 */

export interface ReleaseNote {
  version: string
  items: {
    /** One of the overlay's icon names. */
    icon: string
    title: string
    text: string
    /** A panel that shows the feature, so the note can offer to open it. */
    panel?: 'eq' | 'lyrics' | 'themes' | 'shortcuts' | 'settings'
  }[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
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
        text: 'The line being sung lifts and glows, and lines far from it soften.',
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

/** What the window shows: the unseen notes, or when opened again later, every version up to this one. */
export function notesToShow(notes: ReleaseNote[], current: string, seen: string): ReleaseNote[] {
  const unseen = unseenNotes(notes, current, seen)
  return unseen.length ? unseen : notes.filter((n) => compareVersions(n.version, current) <= 0)
}
