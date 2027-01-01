/** Adding to the person's own queue in YouTube Music, from search and playlists in full screen. */
import { queueEntries, type ListedSong } from '../shared/room/ytm'
import { appendToQueue, playTarget, queueParams } from './page'
import { currentMessages, toast } from './store'
import { fetchQueueEntry } from './ytm-api'

/** Add a song to the end of the queue, or just play it when nothing is queued. */
export async function addToOwnQueue(s: ListedSong): Promise<void> {
  const params = queueParams()
  if (params === null) return playTarget({ videoId: s.videoId })
  const entries = queueEntries(await fetchQueueEntry(s.videoId, params))
  const t = currentMessages().full.search
  if (entries && appendToQueue(JSON.stringify(entries))) toast(t.added(s.title), 'queue')
  else toast(t.addFailed, 'warning')
}
