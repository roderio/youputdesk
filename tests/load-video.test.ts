// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  // The page's own world is this one.
  contextBridge: { executeInMainWorld: ({ func, args }: { func: (...a: unknown[]) => unknown; args: unknown[] }) => func(...args) },
}))

import { loadVideo } from '../src/preload/page'

let playing = 'before'
const assign = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  playing = 'before'
  assign.mockClear()
  vi.stubGlobal('location', { assign })
  document.body.innerHTML = '<ytmusic-app></ytmusic-app><div id="movie_player"></div>'
  Object.assign(document.getElementById('movie_player')!, { getVideoData: () => ({ video_id: playing }) })
})
afterEach(() => {
  vi.runAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('loadVideo', () => {
  it('loads the watch page when YouTube Music stays on the song it had', () => {
    loadVideo('wanted')
    vi.advanceTimersByTime(3100)
    expect(assign.mock.calls).toEqual([['/watch?v=wanted']])
  })

  it('leaves the page alone once the song is there', () => {
    loadVideo('wanted')
    playing = 'wanted'
    vi.advanceTimersByTime(3100)
    expect(assign).not.toHaveBeenCalled()
  })

  it('never goes back to a song that another one replaced meanwhile', () => {
    loadVideo('first')
    vi.advanceTimersByTime(1000)
    loadVideo('second')
    playing = 'second'
    vi.advanceTimersByTime(5000)
    expect(assign).not.toHaveBeenCalled()
  })

  it('gives the newest of several songs its full time, and loads that one', () => {
    loadVideo('first')
    vi.advanceTimersByTime(2000)
    loadVideo('second')
    vi.advanceTimersByTime(2000)
    expect(assign).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1100)
    expect(assign.mock.calls).toEqual([['/watch?v=second']])
  })

  it("leaves a song alone that was picked on the page itself meanwhile", () => {
    loadVideo('wanted')
    playing = 'clicked'
    vi.advanceTimersByTime(3100)
    expect(assign).not.toHaveBeenCalled()
  })
})
