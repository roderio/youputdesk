/** What the room's ad-waiting banner says: one line per member the room is waiting on. Pure. */
import { mayContinueWithout } from './playback'
import type { RoomView } from './protocol'

export interface WaitLine {
  /** The member in the ad. */
  id: string
  text: string
  /** Whether you may press "Continue without <name>" for them. */
  canContinue: boolean
}

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** `serverNow` is relay time, so the countdown runs from when the member's app reported the ad. */
export function waitLines(view: RoomView, you: string, serverNow: number): WaitLine[] {
  return view.members
    .filter((m) => m.connected && !m.continuedWithout && m.ad !== null)
    .map((m) => {
      if (m.id === you) return { id: m.id, text: "Everyone's waiting for your ad", canContinue: false }
      const ad = m.ad!
      const elapsed = Math.max(0, serverNow - ad.reportedAt) / 1000
      const left = Math.ceil(Math.max(0, ad.timeLeft - elapsed))
      const skipIn = ad.skippableIn === null ? null : Math.ceil(ad.skippableIn - elapsed)
      const skip = ad.skippable || (skipIn !== null && skipIn <= 0) ? 'skippable now' : skipIn !== null ? `skippable in ${skipIn}s` : "can't be skipped"
      return { id: m.id, text: `Waiting for ${m.name}'s ad · ${clock(left)} · ${skip}`, canContinue: mayContinueWithout(view, you, m.id) }
    })
}

/** The seconds in YouTube's "You can skip to video in 5" countdown (any language: the last number), or null. */
export function skipCountdown(text: string | null | undefined): number | null {
  const m = /(\d+)\D*$/.exec(text ?? '')
  return m ? Number(m[1]) : null
}
