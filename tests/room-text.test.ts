import { describe, expect, it } from 'vitest'
import { en } from '../src/shared/i18n/en'
import type { Messages } from '../src/shared/i18n'
import { gate, type GateCtx } from '../src/shared/room/gate'
import { join, newRoom, setMode } from '../src/shared/room/members'
import { presenceButtons } from '../src/shared/room/presence'
import { viewFor } from '../src/shared/room/protocol'
import { adStart, loaded, playNow } from '../src/shared/room/playback'
import { addedText } from '../src/shared/room/adding'
import { canAddCurrent } from '../src/shared/room/ui'
import { waitLines, waitSpoken } from '../src/shared/room/wait'
import type { Result, Room } from '../src/shared/room/types'

const T = 1_000_000
const song = { videoId: 'vid1xxxxxxx', title: 'Song 1', artist: 'Band', duration: 200 }
const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(r.error)
  return r.room
}

/** A table whose strings share nothing with English: any code that parses English output breaks on it. */
const stub: Messages['room'] = {
  ...en.room,
  wait: {
    ...en.room.wait,
    own: 'OWN-STUB',
    line: (name: string, time: string, skip: string) => `${skip} // ${time} // ${name}`,
    spoken: (name: string) => `SPOKEN-STUB ${name}`,
    skippableNow: 'NOW-STUB',
  },
}

function waiting(): Room {
  let r = ok(setMode(newRoom('r1', { id: 'h', name: 'Hana' }, T), 'h', 'public'))
  r = ok(join(r, { id: 's', name: 'Sam' }, T))
  r = ok(playNow(r, 'h', song, 'u1', T))
  for (const id of ['h', 's']) r = ok(loaded(r, id, r.playback.seq, T))
  return ok(adStart(r, 's', { timeLeft: 15, skippable: true, skippableIn: null }, T))
}

describe('room text tables', () => {
  it('gives the spoken announcement without anyone parsing the displayed text', () => {
    const r = waiting()
    const [other] = waitLines(viewFor(r, 'h'), 'h', T, stub)
    expect(other.text).toBe('NOW-STUB // 0:15 // Sam')
    expect(waitSpoken(viewFor(r, 'h'), 'h', stub)).toBe('SPOKEN-STUB Sam')
    expect(waitLines(viewFor(r, 's'), 's', T, stub)[0].text).toBe('OWN-STUB')
    expect(waitSpoken(viewFor(r, 's'), 's', stub)).toBe('OWN-STUB')
  })

  it('says nothing when nobody is waited on', () => {
    expect(waitSpoken(viewFor(newRoom('r1', { id: 'h', name: 'Hana' }, T), 'h'), 'h')).toBe('')
  })

  it('keeps the English the same by default', () => {
    const r = waiting()
    const [other] = waitLines(viewFor(r, 'h'), 'h', T)
    expect(other.text).toBe("Waiting for Sam's ad · 0:15 · skippable now")
    expect(waitSpoken(viewFor(r, 'h'), 'h')).toBe("The room is waiting for Sam's ad")
    expect(waitSpoken(viewFor(r, 's'), 's')).toBe("Everyone's waiting for your ad")
  })

  it('takes notices, reasons, toasts and buttons from the table', () => {
    const t = { ...en.room, notice: { ...en.room.notice, shuffle: 'SHUF' }, cantAdd: { ...en.room.cantAdd, noSong: 'NOSONG' }, adding: { ...en.room.adding, already: 'ALREADY' }, presence: { listen: 'L', join: 'J' } }
    const ctx: GateCtx = { inRoom: true, canControl: false, canSkip: false, away: null, hasSong: true, seq: 1, playing: true, position: 0, duration: 100, repeat: 'off' }
    expect(gate('shuffle', 0, ctx, t)).toEqual({ do: 'blocked', notice: 'SHUF' })
    expect(canAddCurrent(null, t)).toEqual({ ok: false, reason: 'NOSONG' })
    expect(addedText({ kind: 'song', title: 'x', from: 0, reachedEnd: true, count: 1 }, { added: 0, skipped: 1, full: false }, t)).toBe('ALREADY')
    expect(presenceButtons({ roomId: 'abc', mode: 'public' }, 'vid1xxxxxxx', t).map((b) => b.label)).toEqual(['J', 'L'])
  })
})
