/**
 * When the main page fails to load, which failures mean "no connection" (so the offline screen shows), and
 * how often to try again. Pure, so the tests can use it.
 */

/** Chromium net error codes (net/base/net_error_list.h) that a working connection would fix. */
const OFFLINE_ERRORS = new Set([
  -7, // TIMED_OUT
  -15, // SOCKET_NOT_CONNECTED
  -21, // NETWORK_CHANGED
  -100, // CONNECTION_CLOSED
  -101, // CONNECTION_RESET
  -102, // CONNECTION_REFUSED
  -103, // CONNECTION_ABORTED
  -104, // CONNECTION_FAILED
  -105, // NAME_NOT_RESOLVED
  -106, // INTERNET_DISCONNECTED
  -109, // ADDRESS_UNREACHABLE
  -118, // CONNECTION_TIMED_OUT
  -120, // SOCKS_CONNECTION_FAILED
  -130, // PROXY_CONNECTION_FAILED
  -137, // NAME_RESOLUTION_FAILED
  -324, // EMPTY_RESPONSE
  -802, // DNS_SERVER_FAILED
  -803, // DNS_TIMED_OUT
])

/**
 * True when a page failed to load for lack of a connection. Aborted loads (-3) don't count: they happen
 * whenever a navigation is cancelled or replaced by another one.
 */
export const isOfflineError = (code: number): boolean => OFFLINE_ERRORS.has(code)

/** net::ERR_ABORTED: the load was cancelled or replaced by another one. */
const ABORTED = -3

/**
 * Whether a failed main-page load shows the offline screen (or keeps it up). Once it's up, a retry that fails
 * some other way (a captive portal's certificate error, say) keeps it up rather than leaving a blank window.
 * Aborted loads never count.
 */
export const showsOfflineScreen = (code: number, showing: boolean): boolean =>
  isOfflineError(code) || (showing && code !== ABORTED)

/** How long to wait before the next automatic retry: 5 s, then 10 s, 20 s, and every 30 s after that. */
export const retryDelay = (attempt: number): number => Math.min(5_000 * 2 ** attempt, 30_000)
