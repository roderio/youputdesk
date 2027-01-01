/** The English text, and the shape every other language follows. Translators: see docs/translations.md. */
import { formatNumber, plural } from './format'

// A count parameter must use a name listed in NUMBER_PARAMS in tests/i18n-tables.test.ts, or be added there.
export const en = {
  /** Words used all over the app. */
  common: {
    close: 'Close',
    cancel: 'Cancel',
    show: 'Show',
    open: 'Open',
    reset: 'Reset',
    play: 'Play',
    on: 'On',
    off: 'Off',
    /** A percentage; `n` is already formatted. */
    percent: (n: string) => `${n}%`,
    performanceMode: 'Performance mode',
    performanceHint: 'Turns off blur, animations and the visualizer',
  },

  /**
   * The features that send anything to a third party, worded once. Shared by Settings, the first-run
   * Privacy screen and the room panel.
   */
  privacy: {
    discord: { title: "Show what I'm listening to on Discord", hint: 'The song, artist and cover appear on your Discord profile for your friends to see' },
    lyrics: { title: 'Online lyrics', hint: 'Looks up lyrics on lrclib.net, which receives the song title and artist (nothing about you)' },
    /** The first-launch screen's one switch covers both lyrics services, so it names both. */
    lyricsFirstRun: { title: 'Online lyrics', hint: "Looks up lyrics on lrclib.net and unison.betterlyrics.org. They receive the song's title, artist and YouTube video ID, nothing about you." },
    unison: { title: 'Word-by-word lyrics (Unison)', hint: 'Looks up lyrics timed word by word on unison.betterlyrics.org, which receives the song’s YouTube video ID (nothing about you)' },
    rooms: {
      title: 'Listening rooms',
      hint: "Listen together with friends. Song IDs and titles, the room's queue and the name you choose go through the YouputDesk rooms relay on Cloudflare, only while you're in a room. Nothing is kept after the room ends",
    },
    stats: {
      title: 'Listening stats',
      hint: 'Keeps a history of the songs you play, for the Stats panel. It stays on this PC',
    },
    updates: { title: 'Automatic updates', hint: 'Checks GitHub for new versions and installs them when you open the app. Recommended: updates carry security fixes' },
  },

  /** The Settings panel. */
  settings: {
    language: {
      title: 'Language',
      hint: 'Follows YouTube Music unless you pick a language.',
      auto: "YouTube Music's language",
    },
    playback: {
      title: 'Playback',
      smooth: {
        title: 'Smooth transitions',
        hint: 'When one song leads into the next, the first fades out and the next fades in. Skipping a song stays instant',
      },
      fadeOut: { title: 'Fade out', hint: 'How long a song takes to fade away at its end' },
      fadeIn: { title: 'Fade in', hint: 'How long the next song takes to reach full volume. 0 s starts it at full volume' },
      skipSilence: {
        title: 'Skip silence at the end',
        hint: 'Moves on as soon as a song has gone quiet in its last seconds, instead of playing the silence',
      },
      /** A length of time; `n` is already formatted. */
      seconds: (n: string) => `${n} s`,
      secondsSpoken: (n: string) => `${n} seconds`,
    },
    notifications: {
      title: 'Notifications',
      /** `{keys}` is where the skip shortcut goes. */
      ads: { title: 'Ad alerts', hint: 'Banner and desktop notification when an ad plays, with a skip shortcut ({keys})' },
      trackChange: {
        title: 'Now playing pop-ups',
        hint: 'Desktop notification on song change. Shown only while YouputDesk is minimised, in the tray, or behind other windows',
      },
      test: { title: 'Test notifications', button: 'Send test' },
      /** Where to look when test notifications don't show up, by system. */
      help: {
        linux: "Nothing appears? Check your desktop's notification settings, and Do not disturb",
        windows: 'Nothing appears? Check Windows Settings → System → Notifications, and Do not disturb',
      },
    },
    accessibility: {
      title: 'Accessibility',
      chime: {
        title: 'Skip-ad chime',
        hint: (everySeconds: number, times: number) =>
          `Plays a chime when an ad can be skipped, then every ${everySeconds} seconds (up to ${times} times) until it's skipped`,
      },
      chimeVolume: { title: 'Chime volume', spoken: (percent: string) => `${percent} percent` },
      scale: {
        title: 'Text and UI size',
        hint: "Zooms YouTube Music and YouputDesk's panels",
        /** One choice in the size list; `percent` is already formatted. */
        option: (percent: string, isDefault: boolean) => `${percent}%${isDefault ? ' (default)' : ''}`,
      },
      contrast: { title: 'High contrast', hint: 'Brighter text, solid panels and a bold yellow keyboard focus ring' },
      motion: { title: 'Reduce motion', hint: 'Turns off animations and transitions everywhere, including the mini player' },
      announce: {
        title: 'Screen reader announcements',
        hint: 'Announces song changes and when an ad can be skipped (NVDA, Narrator, JAWS)',
      },
    },
    discord: {
      title: 'Discord',
      connected: 'Connected',
      waiting: 'Waiting for Discord…',
      /** `privacyHint` is the sentence from `privacy.discord.hint`. */
      hint: (privacyHint: string) => `${privacyHint}. Needs Discord's Activity Privacy → “Share your detected activities” turned on`,
      switchLabel: 'Discord status',
      paused: { title: 'Keep status while paused', hint: 'Off: the status clears when you pause' },
    },
    privacyTitle: 'Privacy',
    noTracking: {
      title: 'No tracking',
      hint: "YouputDesk collects no analytics. Its only server is the rooms relay, used just while you're in a listening room. Your settings, listening history, lyrics cache and (encrypted) Google sign-in stay on this PC",
      button: 'Privacy policy',
    },
    deleteData: {
      title: 'Delete all my data',
      hint: 'Signs you out of Google and erases settings, themes, presets, listening history and the lyrics cache. YouputDesk then restarts',
      ask: 'Delete…',
      confirm: 'Delete everything',
    },
    window: {
      title: 'Window',
      tray: { title: 'Keep playing in the tray when closed', hint: 'Right-click the tray icon to quit', label: 'Close to tray' },
      /** `{keys}` is where the mini player shortcut goes. */
      mini: { title: 'Mini player', hint: 'Right-click the tray icon, or press {keys}. Drag it anywhere to keep it there' },
      miniPosition: { title: 'Mini player position', hint: 'Put it back above the tray icon' },
      layout: {
        title: 'Player layout',
        hint: 'The new player puts the controls in the middle. Changes the next time YouTube Music loads',
        options: { new: 'New (default)', auto: "YouTube Music's choice" },
      },
    },
    help: {
      title: 'Help',
      whatsNew: { title: "What's new", hint: 'What changed in recent versions' },
      welcome: { title: 'Welcome tour', hint: 'See what YouputDesk adds to YouTube Music' },
      shortcuts: { title: 'All shortcuts' },
      about: (version: string) => `YouputDesk ${version}`,
      signIn: 'Sign-in options: press Alt, then App → Sign-in identity',
    },
  },

  /** The Equalizer panel. */
  eq: {
    switchLabel: 'Equalizer on/off',
    preset: (name: string) => `Preset: ${name}`,
    custom: 'Custom sound',
    off: 'Off: you hear the original audio',
    presets: 'Presets',
    /** Built-in presets by their stored (English) name. Your own presets show under the name you gave them. */
    presetNames: {
      Flat: 'Flat',
      'Bass Boost': 'Bass Boost',
      'Bass & Treble': 'Bass & Treble',
      Vocal: 'Vocal',
      Rock: 'Rock',
      Pop: 'Pop',
      Electronic: 'Electronic',
      'Hip-Hop': 'Hip-Hop',
      Acoustic: 'Acoustic',
      Classical: 'Classical',
      Jazz: 'Jazz',
      Podcast: 'Podcast',
      'Late Night': 'Late Night',
    } as Record<string, string>,
    deletePreset: (name: string) => `Delete ${name}`,
    resetBand: 'Double-click to reset',
    /** A band's slider name; `label` is its frequency such as "1k". */
    band: (label: string) => `${label} Hz`,
    tone: {
      title: 'Tone',
      preamp: { title: 'Preamp', hint: 'Lower this if boosted bands sound harsh' },
      bass: { title: 'Bass boost', hint: 'Extra deep low end' },
      normalize: { title: 'Loudness normalization', hint: 'Keeps quiet and loud songs at a similar volume' },
    },
    limiterNote: 'Big boosts are kept from distorting by a built-in limiter. For the cleanest sound, lower the preamp a little.',
    noAudio: 'Start playing a song and the equalizer will hook in automatically.',
    presetName: 'Preset name',
    save: 'Save',
    saveAs: 'Save as preset',
    nameTaken: 'That name is taken by a built-in preset',
    saved: (name: string) => `Saved preset “${name}”`,
  },

  /** The Themes panel. */
  themes: {
    /** Built-in themes by id. Your own themes show under the name you gave them. */
    names: {
      original: 'YouTube Music',
      dynamic: 'Album Art',
      amoled: 'AMOLED',
      midnight: 'Midnight',
      sakura: 'Sakura',
      forest: 'Forest',
      sunset: 'Sunset',
      violet: 'Violet',
    } as Record<string, string>,
    colors: { accent: 'Accent', background: 'Background', surface: 'Panels & player bar', text: 'Text' },
    nameLabel: 'Theme name',
    myTheme: 'My theme',
    livePreview: 'Live preview',
    corners: { title: 'Corner roundness', hint: 'Album art and cards' },
    font: { title: 'Font', default: 'YouTube Music default' },
    saveTheme: 'Save theme',
    saveChanges: 'Save changes',
    edit: 'Edit',
    delete: 'Delete',
    create: 'Create theme',
    effects: {
      title: 'Effects',
      art: { title: 'Album art background', hint: 'A soft, blurred cover behind everything' },
    },
    share: {
      title: 'Share',
      paste: 'Paste theme JSON here',
      import: 'Import',
      copy: 'Copy current theme',
      importTheme: 'Import theme',
    },
    saved: (name: string) => `Theme “${name}” saved`,
    deleted: (name: string) => `Deleted “${name}”`,
    copied: 'Theme copied to clipboard',
    imported: (name: string) => `Imported “${name}”`,
    invalid: "That doesn't look like a YouputDesk theme",
  },

  /** The Shortcuts panel, and the names of the actions (also used by the cheat sheet). */
  shortcuts: {
    /** `{global}` is where the Global switch's icon and name go. */
    lead: 'Click a shortcut to change it. Turn on {global} to make it work even when YouputDesk is in the background.',
    globalName: 'Global',
    notSet: 'Not set',
    recording: 'Press keys…',
    cancelHint: 'Esc to cancel',
    alsoUsed: (action: string) => `Also used by “${action}”`,
    taken: 'Another app is already using this combo',
    needsModifier: (superKey: string) => `Global shortcuts need Ctrl, Alt or ${superKey}`,
    change: (action: string) => `Change shortcut for ${action}`,
    globalOn: 'Global: works everywhere',
    globalOff: 'Only while YouputDesk is focused',
    resetAll: 'Reset to defaults',
    resetDone: 'Shortcuts reset to defaults',
    groups: { playback: 'Playback', panels: 'Panels', app: 'App' },
    actions: {
      playPause: 'Play / pause',
      next: 'Next track',
      previous: 'Previous track',
      volumeUp: 'Volume up',
      volumeDown: 'Volume down',
      seekForward: 'Seek forward 10s',
      seekBack: 'Seek back 10s',
      like: 'Like',
      dislike: 'Dislike',
      shuffle: 'Shuffle',
      repeat: 'Repeat (off / all / one)',
      skipAd: 'Skip ad',
      toggleEq: 'Equalizer on / off',
      openEqualizer: 'Open equalizer',
      openLyrics: 'Open lyrics',
      fullLyrics: 'Full-screen lyrics',
      openThemes: 'Open themes',
      openShortcuts: 'Edit shortcuts',
      openSettings: 'Open settings',
      openRoom: 'Open listening room',
      openStats: 'Open listening stats',
      cheatSheet: 'Shortcut cheat sheet',
      toggleWindow: 'Show / hide window',
      miniPlayer: 'Mini player',
    },
  },

  /** The Stats panel and its recap card. */
  stats: {
    intro: {
      title: 'See what you listen to',
      text: 'Your top songs and artists, your listening time, and a recap card to share. It counts from the moment you start.',
      privacy: 'Your history stays on this PC. You can delete it anytime.',
      start: 'Start counting',
    },
    period: 'Period',
    periods: { week: '7 days', month: '30 days', all: 'All time' },
    /** Listening time. The numbers are already formatted. */
    hoursMinutes: (hours: string, minutes: string) => `${hours} h ${minutes} min`,
    minutes: (minutes: string) => `${minutes} min`,
    time: 'Listening time',
    plays: 'Plays',
    songs: 'Songs',
    artists: 'Artists',
    topSongs: 'Top songs',
    topArtists: 'Top artists',
    playCount: (count: number) => plural('en', count, { one: '1 play', other: `${formatNumber('en', count)} plays` }),
    playSong: (title: string) => `Play ${title}`,
    empty: 'Nothing counted yet. A song counts after 30 seconds.',
    emptyPeriod: 'Nothing played in this period.',
    recapTitle: 'My listening recap',
    makeRecap: 'Make a recap card',
    copyImage: 'Copy image',
    saveImage: 'Save image',
    copied: 'Image copied',
    imageFailed: "Couldn't make the image",
    history: 'History',
    clear: { title: 'Delete listening history', hint: 'Your stats start again from zero', confirm: 'Delete history' },
    cleared: 'Listening history deleted',
    clearFailed: "Couldn't delete the history. Try again",
  },

  /** The toolbar in YouTube Music's top bar, and the names of the panels in the drawer and the window. */
  toolbar: {
    label: 'YouputDesk',
    panels: { eq: 'Equalizer', lyrics: 'Lyrics', room: 'Room', stats: 'Stats', themes: 'Themes', shortcuts: 'Shortcuts', settings: 'Settings' },
    /** A button's tip: its name, then its keys. */
    tip: (label: string, keys: string) => `${label} · ${keys}`,
    eqOn: 'Equalizer is on',
    closeLabel: 'Close (Esc)',
    closeTip: 'Close · Esc',
  },

  /** What floats over the page: the ad banner, the room's bars and the screen reader announcements. */
  ambient: {
    ad: {
      tag: 'Ad',
      canSkip: 'You can skip this ad',
      skip: 'Skip',
      soon: 'Skip will be ready in a moment',
    },
    away: {
      own: "You're listening on your own",
      paused: 'Paused on your own',
      outOfSync: 'Out of sync with the room',
      catchUp: 'Catch up',
    },
    wait: {
      label: 'The room is waiting',
      vote: (count: number, needed: number) => `Vote to go on (${count} of ${needed})`,
      continueWithout: (name: string) => `Continue without ${name}`,
    },
    announce: {
      nowPlaying: (title: string, artist: string) => `Now playing: ${title}${artist ? ` by ${artist}` : ''}`,
      /** `keys` is the skip shortcut, empty when none is set. */
      adSkippable: (keys: string) => (keys ? `Ad can be skipped. Press ${keys}.` : 'Ad can be skipped.'),
    },
  },

  /** The windows that open over the page: first-run privacy, the welcome tour, what's new, the shortcut list and the room's song prompt. */
  modals: {
    privacy: {
      title: 'Your privacy',
      intro:
        'YouputDesk has no accounts, analytics or tracking. Your Google sign-in goes only to Google and is stored encrypted on this PC. These optional features talk to other services:',
      choose: 'Choose what to turn on',
      later: 'Change these anytime in Settings → Privacy.',
      continue: 'Continue',
    },
    welcome: {
      title: 'Welcome to YouputDesk',
      intro: 'Everything YouTube Music does, plus these. Find them anytime at the top right; most are under the gear.',
      /** `{keys}` is where the cheat sheet's keys go. */
      shortcutsHint: 'Press {keys} anytime to see every shortcut.',
      start: 'Start listening',
      features: {
        eq: { title: 'Equalizer', text: '10 bands, presets, bass boost and a limiter so boosts never distort.' },
        lyrics: { title: 'Synced lyrics', text: 'Lyrics light up as they’re sung. Click a line to jump there.' },
        themes: { title: 'Themes', text: 'Recolour the app, or let the album art pick the colours.' },
        shortcuts: { title: 'Shortcuts', text: 'Control music from any app with global hotkeys.' },
        adAlerts: { title: 'Ad alerts', text: 'Get told when an ad can be skipped, and skip it with one key.' },
        tray: { title: 'Tray & mini player', text: 'Closing keeps the music going. Click the tray icon to come back, or right-click it for controls.' },
      },
    },
    whatsNew: {
      title: "What's new",
      /** The window's name for screen readers. */
      label: "What's new in YouputDesk",
      history: 'Release history',
      version: (version: string) => `Version ${version}`,
      newPill: 'New',
      fixesPill: 'Fixes',
      showMe: 'Show me',
      since: (version: string) => `Everything new since version ${version}`,
      current: (version: string) => `YouputDesk ${version}`,
      earlier: 'Earlier versions',
      fullNotes: 'Full release notes on GitHub',
      gotIt: 'Got it',
    },
    cheatSheet: {
      title: 'Keyboard shortcuts',
      globalTip: 'Works from any app',
      /** `{icon}` is the globe icon. */
      globalNote: '{icon} = works even when YouputDesk is in the background',
      edit: 'Edit shortcuts',
    },
    songPrompt: {
      title: "You're in a listening room",
      playForEveryone: 'Play for everyone',
      addToQueue: "Add to the room's queue",
      listenOwn: 'Listen on my own',
    },
  },

  /** The lyrics panel and the full-screen lyrics. */
  lyrics: {
    jumpHere: 'Jump here',
    loading: 'Loading lyrics',
    nothingPlaying: 'Nothing playing',
    adWait: 'Lyrics will appear after the ad.',
    playSong: 'Play a song to see its lyrics.',
    instrumental: "This one's instrumental. Enjoy!",
    offline: 'Online lyrics are off. Turning them on sends the song title and artist to lrclib.net, and its YouTube video ID to unison.betterlyrics.org.',
    turnOn: 'Turn on',
    ytmLyrics: 'YouTube Music lyrics',
    unreachable: "Couldn't reach the lyrics service.",
    notFound: 'No lyrics found for this song.',
    tryAgain: 'Try again',
    notSynced: 'Not time-synced',
    notSyncedOtherVersion: 'Not time-synced: these lyrics match another version of this song',
    textSize: 'Text size',
    backToLine: 'Back to current line',
    reload: 'Reload lyrics',
    fullScreen: 'Full-screen lyrics',
    playPause: 'Play / pause',
    next: 'Next',
    /** The credit under the lyrics. `{unison}` is a link to the song on Unison, `{name}` a link to whoever submitted it. */
    credit: {
      lrclib: 'Lyrics from LRCLIB · click a line to jump to it',
      unison: 'Lyrics from {unison} · click a line to jump to it',
      unisonBy: 'Lyrics from {unison} · submitted by {name} · click a line to jump to it',
    },
    /** Asked once, over the lyrics, before Unison is used. */
    unisonQuestion: {
      title: 'Word-by-word lyrics',
      text: "Unison has lyrics timed word by word for many songs. To look them up, YouputDesk sends the song's YouTube video ID to unison.betterlyrics.org. Nothing about you.",
      turnOn: 'Turn on',
      notNow: 'Not now',
    },
  },

  /** The short messages that pop up after a shortcut or button. `percent` and similar are already formatted. */
  toasts: {
    volume: (percent: string) => `Volume ${percent}`,
    playFirst: 'Play a song first',
    liked: 'Added to Liked music',
    unliked: 'Removed from Liked music',
    disliked: 'Disliked',
    undisliked: 'Dislike removed',
    repeatOne: 'Repeat one',
    repeatAll: 'Repeat all',
    repeatOff: 'Repeat off',
    shuffled: 'Queue shuffled',
    shuffleOn: 'Shuffle on',
    shuffleOff: 'Shuffle off',
    noAd: 'No ad playing',
    adSkipped: 'Ad skipped',
    adNotSkippable: "This ad can't be skipped yet",
    adFailed: "Couldn't skip this ad. Try YouTube's own Skip button.",
    eqOn: 'Equalizer on',
    eqOff: 'Equalizer off',
  },

  /**
   * Listening rooms: the Room tab, the bars and notices, the player bar's reasons, the page menu and the Discord status.
   * Counts arrive as numbers; a language puts them in its own words and digits.
   */
  room: {
    modes: {
      accepted: { label: 'Accepted users only', hint: 'Your Discord status shows a Join button; you or an officer let each person in' },
      public: { label: 'Public', hint: 'Your Discord status shows a Join button; anyone who clicks it gets straight in' },
      invite: { label: 'Invite-only', hint: 'No Join button on Discord. People with your invite link get straight in; anyone else asks' },
    },
    roles: { host: 'host', officer: 'officer' },
    panel: {
      signedOutInvited: "You're invited to a listening room. Rooms need a YouTube Music account: sign in, and you'll join right after.",
      signedOut: 'Listening rooms need a YouTube Music account. Sign in to start or join one.',
      signIn: 'Sign in',
      /** `hint` is the privacy hint for rooms. */
      roomsOffInvited: (hint: string) => `You're invited to a listening room. Turn on rooms to join it. ${hint}.`,
      roomsOff: (title: string, hint: string) => `${title}. ${hint}.`,
      turnOnRooms: 'Turn on rooms',
      pending: 'Waiting for the host to let you in…',
      connecting: 'Connecting…',
    },
    start: {
      title: 'Listening room',
      invited: "You're invited to a listening room. Add the name others will see, then join.",
      intro: 'Listen together: everyone hears the same song at the same moment, each from their own YouTube Music.',
      nameTitle: 'Your name in rooms',
      nameHint: 'What others in the room see',
      namePlaceholder: 'Your name',
      joining: 'Joining…',
      join: 'Join room',
      notNow: 'Not now',
      starting: 'Starting…',
      start: 'Start a room',
      howToJoin: "To join a friend's room, click Join room on their Discord status, or open their invite link.",
    },
    member: {
      reconnecting: 'reconnecting…',
      solo: 'on their own',
      inAd: 'in an ad',
      you: (name: string) => `${name} (you)`,
      options: (name: string) => `Options for ${name}`,
      makeOfficer: 'Make officer',
      removeOfficer: 'Remove officer',
      kick: 'Remove from room',
    },
    queue: {
      /** `by` is the name of whoever added it, empty when nobody is known to have; `isYou` when that was you. */
      byLine: (artist: string, by: string, isYou: boolean) => (by ? `${artist} · added by ${isYou ? 'you' : by}` : artist),
      moveUp: 'Move up',
      moveDown: 'Move down',
      remove: (title: string) => `Remove ${title}`,
      add: (title: string) => `Add ${title} to the room's queue`,
    },
    controls: {
      shuffle: 'Shuffle',
      repeatQueue: 'Repeat queue',
      repeatOne: 'Repeat one',
      voteSkip: (count: number, needed: number) => `Vote to skip (${count} of ${needed})`,
    },
    add: {
      button: 'Add',
      playing: "The song that's playing",
      myQueue: (n: number) => `My queue (${n} ${n === 1 ? 'song' : 'songs'})`,
      queueEmpty: 'Your queue was empty when you joined',
      includePicks: "Include YouTube Music's picks",
      tip: 'Tip: right-click any song, album or playlist to add it',
    },
    inRoom: {
      linkCopied: 'Invite link copied',
      linkFailed: "Couldn't copy the link",
      head: (n: number) => `Room · ${n} listening`,
      reconnecting: 'Reconnecting…',
      invite: 'Invite',
      leave: 'Leave',
      asking: 'Asking to join',
      letIn: 'Let in',
      decline: 'Decline',
      settings: 'Room settings',
      whoCanJoin: 'Who can join',
      everyoneControls: { title: 'Everyone can control', hint: 'Off: only you play, pause and reorder, and officers can skip. Everyone can always add songs' },
      voting: { title: 'Let members vote', hint: "Members who can't skip or go on without someone can vote to. It passes with more than half of them, and at least 2" },
      discordJoin: 'Show a Join button on your Discord status?',
      turnOn: 'Turn on',
      nowPlaying: 'Now playing',
      nothingYet: 'Nothing yet. Add a song to start the room.',
      /** The closed line above the song that's playing: the songs the room played before it. */
      last: (n: number) => (n === 1 ? 'Last song' : `Last ${n} songs`),
      upNext: (n: number, max: number) => `Up next · ${n} of ${max}`,
      queueIsEmpty: 'The queue is empty.',
    },
    /** Why a room control is the host's: shown as a toast and as the player bar's hover text. */
    notice: {
      next: 'Only the host and officers can skip in this room',
      previous: 'Only the host can go back in this room',
      seek: 'Only the host can seek in this room',
      shuffle: 'Only the host can shuffle in this room',
      repeat: 'Only the host can change repeat in this room',
      paused: 'Paused on your own. Press play to catch up with the room',
    },
    /** Why "The song that's playing" can't be added. */
    cantAdd: {
      noSong: 'Play a song first',
      ad: 'Wait for the ad to finish',
      notAddable: "This can't be added to a room",
      live: "Live streams can't be added to a room",
    },
    wait: {
      own: "Everyone's waiting for your ad",
      /** One line of the banner; `time` is a clock such as 0:15 and `skip` is one of the three phrases below. */
      line: (name: string, time: string, skip: string) => `Waiting for ${name}'s ad · ${time} · ${skip}`,
      skippableNow: 'skippable now',
      skippableIn: (n: number) => `skippable in ${n}s`,
      noSkip: "can't be skipped",
      /** Said once as a wait starts. */
      spoken: (name: string) => `The room is waiting for ${name}'s ad`,
    },
    adding: {
      queueFull: (max: number) => `The room's queue is full (${max} songs).`,
      already: "Those songs are already in the room's queue.",
      /** The queue filled part way: `added` of the `count` songs sent got in. */
      partial: (added: number, count: number, max: number) =>
        `Added ${added} of ${count} ${count === 1 ? 'song' : 'songs'}: the room's queue is full (${max} songs).`,
      song: (title: string) => `Added ${title} to the room.`,
      list: (n: number) => `Added ${n} ${n === 1 ? 'song' : 'songs'} to the room.`,
      first: (n: number, title: string) => `Added the first ${n} ${n === 1 ? 'song' : 'songs'} of ${title}.`,
      last: (n: number, title: string) => `Added the last ${n} ${n === 1 ? 'song' : 'songs'} of ${title}.`,
      next: (n: number, title: string) => `Added the next ${n} ${n === 1 ? 'song' : 'songs'} of ${title}.`,
      listFailed: "Couldn't get that playlist's songs from YouTube Music.",
      songFailed: "Couldn't get that song from YouTube Music.",
      noSongs: 'There are no songs to add.',
      queueEmptyOnJoin: 'Your queue was empty when you joined.',
      offline: "You're not connected to the room right now. Try again in a moment.",
      busy: 'Still adding your last songs. Try again in a moment.',
    },
    /** Why joining or staying in a room failed. The relay's codes are mapped to these when shown. */
    errors: {
      version: 'Update YouputDesk to join this room.',
      ended: 'This room has ended.',
      full: (max: number) => `This room is full (${max} people).`,
      banned: "You can't rejoin this room.",
      notAllowed: "You can't do that in this room.",
      queueFull: (max: number) => `The room's queue is full (${max} songs).`,
      generic: 'Something went wrong. Try again.',
      kicked: 'You were removed from the room.',
      signedOut: 'You signed out of YouTube Music, so you left the room.',
      unavailable: "Listening rooms aren't available in this build yet.",
    },
    invite: {
      switchPrompt: 'Leave this room and join the one you were invited to?',
      join: 'Join',
    },
    cantPlay: "This song isn't available on your account. You'll rejoin at the next one.",
    /** Items added to YouTube Music's own menus. */
    menu: {
      add: 'Add to room queue',
      next50: 'Add the next 50',
      first50Again: 'Add the first 50 again',
    },
    /** The Discord status buttons. */
    presence: {
      listen: 'Listen on YouTube Music',
      join: 'Join room',
    },
  },

  /** The tray icon's menu, the taskbar's thumbnail buttons and window title, and the hint about the tray. */
  tray: {
    nothingPlaying: 'Nothing playing',
    pause: 'Pause',
    next: 'Next',
    previous: 'Previous',
    like: 'Like',
    removeLike: 'Remove like',
    miniPlayer: 'Mini player',
    show: 'Show YouputDesk',
    checkUpdates: 'Check for updates',
    /** `version` is the downloaded update's. */
    restartToUpdate: (version: string) => `Restart to update (${version})`,
    quit: 'Quit',
    /** The window's title while an ad plays; the app's name follows it. */
    ad: 'Ad',
    hintTitle: 'Still playing',
    hintWindows: 'YouputDesk keeps playing in the tray. Right-click the tray icon to quit.',
    hintLinux: "YouputDesk keeps playing in the tray. Open the tray icon's menu to quit.",
  },

  /** The App menu (Alt shows it). */
  menu: {
    app: 'App',
    reload: 'Reload',
    devTools: 'Toggle Developer Tools',
    edit: 'Edit',
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    delete: 'Delete',
    selectAll: 'Select All',
    signInIdentity: 'Sign-in identity',
    identities: {
      native: 'Electron default (recommended)',
      chrome: 'Chrome',
      firefox: 'Firefox (sign-in window only)',
    },
    deleteData: 'Delete all my data…',
    checkUpdates: 'Check for updates',
    quit: 'Quit',
  },

  /** Message boxes and the sign-in window's title. */
  dialogs: {
    ok: 'OK',
    signInTitle: 'Sign in with Google',
    deleteData: {
      title: 'Delete all my data',
      message: 'Delete all your YouputDesk data?',
      detail: 'This signs you out of Google and erases your settings, themes, presets, listening history and lyrics cache. YouputDesk then restarts.',
      confirm: 'Delete everything',
    },
    sandbox: {
      message: "YouputDesk is running without Chromium's sandbox",
      detail:
        "Your system blocks what the sandbox needs, so the AppImage started YouputDesk without it. Web pages then " +
        'run with fewer protections. On Ubuntu, Debian and Mint, install the .deb package instead: it keeps the sandbox.',
      getDeb: 'Get the .deb',
    },
    updates: {
      /** `version` is the downloaded update's. */
      readyMessage: (version: string) => `YouputDesk ${version} is ready`,
      readyDetail: 'Restart now to update, or it installs next time you open YouputDesk.',
      restartNow: 'Restart now',
      later: 'Later',
      portable: 'Updates are automatic only in the installed app.',
      portableDetail: 'Get the latest version from github.com/roderio/youputdesk/releases.',
      off: 'Automatic updates are off.',
      offDetail: 'Turn them on in Settings → Privacy.',
      upToDate: (version: string) => `You're up to date (${version}).`,
    },
  },

  /** Desktop notifications. `keys` is the skip shortcut, already written out. */
  notifications: {
    working: 'Notifications are working.',
    /** `song` is the title, then the artist when there is one. */
    nowPlaying: (song: string) => `Now playing: ${song}`,
    updateReadyTitle: 'Update ready',
    updateReady: (version: string) => `YouputDesk ${version} installs next time you open the app. Click to restart now.`,
    downloadingTitle: 'Downloading update',
    downloading: (version: string) => `YouputDesk ${version} is downloading. We'll let you know when it's ready.`,
    canSkipTitle: 'You can skip this ad',
    canSkipKeys: (keys: string) => `Press ${keys} or click here to skip.`,
    canSkip: 'Click here to skip.',
    adTitle: 'Ad playing',
    adKeys: (keys: string) => `We'll tell you when you can skip it (${keys}).`,
    ad: "We'll tell you when you can skip it.",
  },

  /** The Discord status text. The buttons are in `room.presence`. */
  discord: {
    unknownSong: 'Unknown song',
    unknownArtist: 'Unknown artist',
    waiting: (artist: string) => `Waiting for an ad · ${artist}`,
    paused: (what: string) => `Paused · ${what}`,
  },

  /** The mini player. */
  mini: {
    windowTitle: 'YouputDesk mini player',
    nothingPlaying: 'Nothing playing',
    startSong: 'Start a song in YouputDesk',
    adPlaying: 'Ad playing',
    adContinues: 'Your music continues after the ad',
    open: 'Open YouputDesk',
    keepOpen: 'Keep open',
    keepOpenOn: 'Keep open: on',
    seek: 'Seek',
    shuffle: 'Shuffle',
    previous: 'Previous',
    next: 'Next',
    pause: 'Pause',
    repeat: { off: 'Repeat: off', one: 'Repeat: one', all: 'Repeat: all' },
  },

  /** Full screen: the panel its Queue, Search and Room buttons open. The Room tab's own text is under `room`. */
  full: {
    queue: {
      title: 'Queue',
      /** Names the switch between the two queues for screen readers. */
      which: 'Which queue to show',
      rooms: "Room's queue",
      yours: 'Your queue',
      upNext: (n: number) => `Up next · ${n} ${n === 1 ? 'song' : 'songs'}`,
      empty: 'Nothing is queued. Play a song to start your queue.',
      nothingAfter: 'Nothing comes after this song.',
      saved: (n: number) => `Saved when you joined · ${n} ${n === 1 ? 'song' : 'songs'}`,
      addAll: 'Add all to the room',
      gone: "That song isn't in your queue any more.",
    },
    search: {
      title: 'Search',
      label: 'Search YouTube Music',
      placeholder: 'Songs, artists, albums',
      yourPlaylists: 'Your playlists',
      signIn: 'Sign in to see your playlists here.',
      noPlaylists: 'You have no playlists yet.',
      songs: 'Songs',
      lists: 'Albums and playlists',
      more: 'Show more',
      none: (query: string) => `Nothing found for “${query}”`,
      failed: "Couldn't get this from YouTube Music.",
      loading: 'Loading…',
      back: 'Back',
      open: (title: string) => `Open ${title}`,
      play: 'Play',
      shuffle: 'Shuffle',
      addToRoom: 'Add to room',
      playSong: (title: string) => `Play ${title}`,
      playForEveryone: (title: string) => `Play ${title} for everyone`,
      add: (title: string) => `Add ${title} to your queue`,
      added: (title: string) => `Added ${title} to your queue.`,
      addFailed: "Couldn't add that song to your queue.",
    },
  },

  /** The offline screen over the main window. */
  offline: {
    heading: 'You’re offline',
    line: 'YouputDesk can’t reach YouTube Music. It will reconnect by itself as soon as you’re back online.',
    retry: 'Try again',
    connecting: 'Connecting…',
    connectingStatus: 'Connecting to YouTube Music…',
  },

  /** The updater window at launch. Sizes arrive formatted. */
  updater: {
    cardLabel: 'YouputDesk updater',
    checking: 'Checking for updates…',
    /** `version` is empty while it isn't known yet. */
    downloading: (version: string) => `Downloading YouputDesk${version ? ` ${version}` : ''}`,
    installing: (version: string) => `Installing YouputDesk${version ? ` ${version}` : ''}…`,
    backSoon: 'Back in a few seconds',
    opening: 'Opening YouputDesk…',
    skip: 'Skip for now',
    megabytes: (n: string) => `${n} MB`,
    megabytesOf: (done: string, total: string) => `${done} / ${total} MB`,
    perSecond: (n: string) => `${n} MB/s`,
    /** Rotating lines while an update downloads. */
    quips: {
      bass: 'Tuning the bass…',
      treble: 'Polishing the treble…',
      cables: 'Untangling headphone cables…',
      vinyl: 'Warming up the vinyl…',
      beat: 'Dropping the beat…',
      speakers: 'Dusting off the speakers…',
      fade: 'Finding the perfect fade-in…',
    },
  },
}
