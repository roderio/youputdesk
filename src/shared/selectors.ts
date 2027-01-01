/**
 * Every YouTube Music DOM selector the app depends on. YTM changes its markup often;
 * when a feature stops working, this is the first place to look. Each feature degrades
 * gracefully (does nothing) when its selector stops matching.
 *
 * Playback control goes through the #movie_player API instead of buttons wherever possible,
 * because that API has been stable for years while the markup is not.
 */
export const SEL = {
  player: '#movie_player',
  video: 'video.html5-main-video, #movie_player video',
  /** Where the toolbar is inserted, before the avatar / sign-in button. */
  navRight: 'ytmusic-nav-bar #right-content',
  likeButton: 'ytmusic-miniplayer like-button-view-model button, ytmusic-player-bar like-button-view-model button',
  dislikeButton: 'ytmusic-miniplayer dislike-button-view-model button, ytmusic-player-bar dislike-button-view-model button',
  skipAdButton: [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button',
    'button[id^="skip-button"]',
    '.ytp-ad-skip-button-container button',
  ].join(', '),
  /** The "You can skip to video in 5" countdown on an ad that can be skipped later. */
  adSkipCountdown: '.ytp-preview-ad__text, .ytp-ad-preview-text-modern, .ytp-ad-preview-text',
  /**
   * Shuffle / repeat. YTM A/B-tests two player layouts: the classic player bar (buttons with
   * these classes, repeat state in its \`repeat-mode\` attribute) and a newer one where the two
   * toggle buttons are the only player controls with \`aria-pressed\` (shuffle first, repeat last).
   */
  shuffleButton: 'ytmusic-player-bar yt-icon-button.shuffle',
  repeatButton: 'ytmusic-player-bar yt-icon-button.repeat',
  playerBar: 'ytmusic-player-bar',
  toggleButtons: 'ytmusic-wiz-player-controls button[aria-pressed]',
  /**
   * YTM's own volume slider (a plain range input, or the player bar's tp-yt-paper-slider). Driving it
   * keeps YTM's UI and the player in step. Its 0–100 position isn't linear in the player's volume.
   */
  volumeSlider: '.ytMusicMiniPlayerVolumePopup input[type=range], ytmusic-player-bar #volume-slider',
  /** YouTube Music's Sign in button in the top bar, shown when signed out. */
  signInButton: 'ytmusic-nav-bar a.sign-in-link, ytmusic-nav-bar .sign-in-link',
  /** Player-page tabs: Up next, Lyrics, Related… */
  playerPageTabs: 'ytmusic-player-page tp-yt-paper-tab',
  /**
   * Where YouTube Music puts its right-click and ⋮ menus: a dropdown holding a menu renderer with a listbox of items.
   * The dropdown is kept and hidden (aria-hidden) between menus.
   */
  popupContainer: 'ytmusic-popup-container',
  menuPopup: 'ytmusic-menu-popup-renderer',
  menuList: 'tp-yt-paper-listbox',
  menuDropdown: 'tp-yt-iron-dropdown',
  /** The row or header a menu was opened from, and its title: an album's name when the data API has none. */
  menuOpenerRow: 'ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-responsive-header-renderer, ytmusic-detail-header-renderer',
  menuOpenerTitle: '.title',
  /** Up next: the queue, its items, and the Automix section holding YouTube Music's own picks. */
  queue: 'ytmusic-player-queue',
  queueItem: 'ytmusic-player-queue ytmusic-player-queue-item',
  queueItemPlay: 'ytmusic-play-button-renderer',
  queueCounterpart: '#counterpart-renderer',
  queueAutomix: '#automix-contents',
} as const

/** Classes on the player while an ad plays. */
export const AD_CLASS = 'ad-showing'
