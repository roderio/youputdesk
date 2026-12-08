import { describe, expect, it } from 'vitest'
import { isOfflineError, retryDelay, showsOfflineScreen } from '../src/shared/offline'

describe('isOfflineError', () => {
  it('counts failures to reach the network', () => {
    for (const code of [
      -106, // INTERNET_DISCONNECTED
      -105, // NAME_NOT_RESOLVED
      -137, // NAME_RESOLUTION_FAILED
      -21, // NETWORK_CHANGED
      -102, // CONNECTION_REFUSED
      -109, // ADDRESS_UNREACHABLE
      -118, // CONNECTION_TIMED_OUT
      -130, // PROXY_CONNECTION_FAILED
    ]) expect(isOfflineError(code), String(code)).toBe(true)
  })
  it('ignores aborted loads, which happen whenever a navigation is cancelled or replaced', () => {
    expect(isOfflineError(-3)).toBe(false)
  })
  it('ignores errors that no connection would fix', () => {
    for (const code of [
      0,
      -1, // IO_PENDING
      -2, // FAILED
      -10, // ACCESS_DENIED
      -200, // CERT_COMMON_NAME_INVALID
      -202, // CERT_AUTHORITY_INVALID
      -300, // INVALID_URL
      -301, // DISALLOWED_URL_SCHEME
      -310, // TOO_MANY_REDIRECTS
    ]) expect(isOfflineError(code), String(code)).toBe(false)
  })
})

describe('showsOfflineScreen', () => {
  it('shows for network failures', () => {
    expect(showsOfflineScreen(-106, false)).toBe(true)
  })
  it("doesn't show for other failures", () => {
    expect(showsOfflineScreen(-202, false)).toBe(false)
  })
  it('stays up when a retry fails some other way, rather than leaving a blank window', () => {
    expect(showsOfflineScreen(-202, true)).toBe(true)
    expect(showsOfflineScreen(-105, true)).toBe(true)
  })
  it('never counts aborted loads', () => {
    expect(showsOfflineScreen(-3, false)).toBe(false)
    expect(showsOfflineScreen(-3, true)).toBe(false)
  })
})

describe('retryDelay', () => {
  it('starts quickly and backs off', () => {
    expect(retryDelay(0)).toBe(5_000)
    expect(retryDelay(1)).toBe(10_000)
    expect(retryDelay(2)).toBe(20_000)
  })
  it('never waits longer than 30 seconds', () => {
    expect(retryDelay(3)).toBe(30_000)
    expect(retryDelay(50)).toBe(30_000)
  })
})
