import { describe, expect, it } from 'vitest'
import { backoff } from '../src/shared/room/backoff'

describe('backoff', () => {
  it('waits longer after each failed attempt, up to 15 seconds', () => {
    expect([1, 2, 3, 4, 5, 6].map(backoff)).toEqual([1000, 2000, 4000, 8000, 15000, 15000])
  })
  it('never waits less than a second', () => {
    expect(backoff(0)).toBe(1000)
    expect(backoff(-3)).toBe(1000)
  })
})
