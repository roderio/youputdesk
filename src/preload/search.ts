/** Searching YouTube Music from full screen. */
import { mergeFound, parseSearch, type Found } from '../shared/room/ytm'
import { fetchSearch } from './ytm-api'

/**
 * Two searches at once: songs alone come with their lengths and in greater number, and the mixed one has the top
 * result, albums, playlists and videos. Null when neither was answered.
 */
export async function search(query: string): Promise<Found | null> {
  const [everything, songs] = await Promise.all([fetchSearch(query, false), fetchSearch(query, true)])
  return mergeFound(parseSearch(everything), parseSearch(songs, true))
}
