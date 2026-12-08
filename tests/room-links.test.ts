import { describe, expect, it } from 'vitest'
import { inviteUrl } from '../src/shared/room/links'

describe('inviteUrl', () => {
  it('points at the join page with the room after #, so it never reaches the web server', () => {
    expect(inviteUrl('AbCdEfGhIjKlMnOpQrStUv')).toBe('https://roderio.github.io/youputdesk/join#AbCdEfGhIjKlMnOpQrStUv')
  })
})
