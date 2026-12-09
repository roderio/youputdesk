/** How long to wait before reconnecting to the room relay after `attempt` failures in a row, ms. */
export function backoff(attempt: number): number {
  return Math.min(15_000, 1000 * 2 ** Math.max(0, attempt - 1))
}
