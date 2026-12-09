import { describe, expect, it } from 'vitest'
import { relayAddress } from '../src/shared/room/links'

describe('relayAddress', () => {
  it('uses the configured relay', () => {
    expect(relayAddress('wss://rooms.example.dev', undefined, true)).toBe('wss://rooms.example.dev')
  })

  it('has no relay until one is configured, so nothing is sent anywhere', () => {
    expect(relayAddress('', undefined, true)).toBeNull()
    expect(relayAddress('', undefined, false)).toBeNull()
  })

  it('refuses an address that is not a secure WebSocket host', () => {
    expect(relayAddress('ws://rooms.example.dev', undefined, true)).toBeNull()
    expect(relayAddress('https://rooms.example.dev', undefined, true)).toBeNull()
    expect(relayAddress('wss://rooms.example.dev/path?x', undefined, true)).toBeNull()
  })

  it('lets development builds point at a local relay, and never packaged ones', () => {
    expect(relayAddress('', 'ws://127.0.0.1:8787', false)).toBe('ws://127.0.0.1:8787')
    expect(relayAddress('wss://rooms.example.dev', 'ws://127.0.0.1:8787', true)).toBe('wss://rooms.example.dev')
    expect(relayAddress('', 'ws://127.0.0.1:8787', true)).toBeNull()
  })
})
