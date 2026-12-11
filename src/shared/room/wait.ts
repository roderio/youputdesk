/** What the room's ad-waiting banner says: one line per member the room is waiting on. Pure. */
import type { Messages } from '../i18n'
import { en } from '../i18n/en'
import { mayContinueWithout } from './playback'
import type { RoomView } from './protocol'
import { continueVote, type VoteState } from './ui'

export interface WaitLine {
  /** The member in the ad. */
  id: string
  /** The banner line. */
  text: string
  /** Whether you may press "Continue without <name>" for them. */
  canContinue: boolean
  /** The "Vote to go on" button, for members who can't continue directly; null for everyone else. */
  vote: VoteState | null
}

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** The members the room is waiting on, in the order the banner lists them. */
const waitingOn = (view: RoomView) => view.members.filter((m) => m.connected && !m.continuedWithout && !m.solo && m.ad !== null)

/**
 * What a screen reader says as a wait starts: about the first line of the banner, built from the same members, so
 * nobody has to read it back out of the displayed text (which is in whatever language the person uses). '' when
 * nobody's waited on.
 */
export function waitSpoken(view: RoomView, you: string, t: Messages['room'] = en.room): string {
  const first = waitingOn(view)[0]
  return !first ? '' : first.id === you ? t.wait.own : t.wait.spoken(first.name)
}

/** `serverNow` is relay time, so the countdown runs from when the member's app reported the ad. */
export function waitLines(view: RoomView, you: string, serverNow: number, t: Messages['room'] = en.room): WaitLine[] {
  return waitingOn(view)
    .map((m) => {
      if (m.id === you) return { id: m.id, text: t.wait.own, canContinue: false, vote: null }
      const ad = m.ad!
      const elapsed = Math.max(0, serverNow - ad.reportedAt) / 1000
      const left = Math.ceil(Math.max(0, ad.timeLeft - elapsed))
      const skipIn = ad.skippableIn === null ? null : Math.ceil(ad.skippableIn - elapsed)
      const skip = ad.skippable || (skipIn !== null && skipIn <= 0) ? t.wait.skippableNow : skipIn !== null ? t.wait.skippableIn(skipIn) : t.wait.noSkip
      return { id: m.id, text: t.wait.line(m.name, clock(left), skip), canContinue: mayContinueWithout(view, you, m.id), vote: continueVote(view, you, m.id) }
    })
}

/** The seconds in YouTube's "You can skip to video in 5" countdown (any language: the last number), or null. */
export function skipCountdown(text: string | null | undefined): number | null {
  const m = /(\d+)\D*$/.exec(text ?? '')
  return m ? Number(m[1]) : null
}

/** An ad as this player sees it. */
export interface AdNow {
  timeLeft: number
  skippable: boolean
  skippableIn: number | null
}

/** What this player last told the room about its ads. */
export interface AdReported {
  /** When the running ad was last reported, or null. */
  reportedAt: number | null
  /** How it could be skipped then: 'now', 'later' or 'never'. */
  skip: string
  /** When an ad end was last sent. */
  endedAt: number
}

/** An ad is reported again this often while it runs, so everyone's countdown stays right. */
export const AD_REPORT_MS = 5_000
/** An end the relay hasn't taken yet is sent again after this long. */
const AD_END_RETRY_MS = 3_000

export const adSkipState = (ad: AdNow): string => (ad.skippable ? 'now' : ad.skippableIn === null ? 'never' : 'later')

/**
 * Whether to tell the room an ad started (or is still running), ended, or nothing. `relayHasAd`: the room's view still
 * shows this member in an ad, which outlives a page reload that forgot reporting it.
 */
export function adReport(ad: AdNow | null, relayHasAd: boolean, last: AdReported, now: number): 'start' | 'end' | null {
  if (ad) {
    // Again early when the skip state changes: the first report often comes before YouTube draws its countdown.
    const fresh = last.reportedAt !== null && now - last.reportedAt < AD_REPORT_MS && adSkipState(ad) === last.skip
    return fresh ? null : 'start'
  }
  if (last.reportedAt !== null) return 'end'
  return relayHasAd && now - last.endedAt >= AD_END_RETRY_MS ? 'end' : null
}
