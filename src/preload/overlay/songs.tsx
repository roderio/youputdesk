/** Songs in lists: the room's queue and the songs it played last, shown in the Room panel and in full screen. */
import { Component } from 'preact'
import { useState } from 'preact/hooks'
import type { Messages } from '../../shared/i18n'
import { findMember } from '../../shared/room/members'
import type { RoomView } from '../../shared/room/protocol'
import type { QueueItem } from '../../shared/room/types'
import { rowActions } from '../../shared/room/ui'
import { sendRoom } from '../room'
import { addSong } from '../room-adding'
import { useT } from '../store'
import { Icon } from './icons'
import { IconButton } from './ui'

/** A song's picture. YouTube has one for every video ID, so a song that only came with its ID has one too. */
export const songArt = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`

export function Art({ src }: { src: string }) {
  return <span class="art">{src && <img src={src} alt="" loading="lazy" draggable={false} />}</span>
}

/** Minutes and seconds: 3:07. */
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

interface QueueRowProps {
  uid: string
  videoId: string
  title: string
  artist: string
  byName: string
  byYou: boolean
  index: number
  canRemove: boolean
  canUp: boolean
  canDown: boolean
  /** Full screen shows the song's picture instead of its number. */
  art: boolean
  /** The room text in use: a change of language redraws every row. */
  t: Messages['room']
}

/**
 * Takes only plain values and redraws only when one changes, so a vote, an ad or a join doesn't redraw all 200 rows.
 * A class because the project has no memo helper, and this is all `memo` would do.
 */
class QueueRow extends Component<QueueRowProps> {
  shouldComponentUpdate(next: QueueRowProps) {
    const a = this.props
    return (Object.keys(next) as (keyof QueueRowProps)[]).some((k) => a[k] !== next[k])
  }

  render({ uid, videoId, title, artist, byName, byYou, index, canRemove, canUp, canDown, art, t }: QueueRowProps) {
    return (
      <div class="room-song">
        {art ? <Art src={songArt(videoId)} /> : <span class="num">{index + 1}</span>}
        <div class="song-text">
          <div class="song-title" dir="auto">{title}</div>
          <div class="faint" dir="auto">{t.queue.byLine(artist, byName, byYou)}</div>
        </div>
        {canUp && <IconButton icon="up" size={18} label={t.queue.moveUp} onClick={() => sendRoom({ t: 'move', uid, to: index - 1 })} />}
        {canDown && <IconButton icon="down" size={18} label={t.queue.moveDown} onClick={() => sendRoom({ t: 'move', uid, to: index + 1 })} />}
        {canRemove && <IconButton icon="close" size={18} label={t.queue.remove(title)} onClick={() => sendRoom({ t: 'remove', uid })} />}
      </div>
    )
  }
}

interface RoomSongs {
  view: RoomView
  you: string
  art?: boolean
}

/** Who added a song, for its line: empty once they've left. */
const addedBy = (view: RoomView, you: string, q: QueueItem) => {
  const by = findMember(view, q.addedBy)
  return { byName: by ? by.name : '', byYou: !!by && q.addedBy === you }
}

/** The songs waiting in the room. */
export function RoomQueue({ view, you, art = false }: RoomSongs) {
  const t = useT().room
  if (view.queue.length === 0) return <p class="hint">{t.inRoom.queueIsEmpty}</p>
  return (
    <>
      {view.queue.map((q, i) => {
        const actions = rowActions(view, you, q)
        return (
          <QueueRow key={q.uid} uid={q.uid} videoId={q.videoId} title={q.title} artist={q.artist} {...addedBy(view, you, q)} index={i} art={art}
            canRemove={actions.includes('remove')} canUp={actions.includes('moveUp')} canDown={actions.includes('moveDown')} t={t} />
        )
      })}
    </>
  )
}

/** The last songs the room played, behind a line that opens them. Not there before the second song, or with an older relay. */
export function RecentSongs({ view, you, art }: RoomSongs) {
  const t = useT().room
  const [open, setOpen] = useState(false)
  const recent = view.recent ?? []
  if (recent.length === 0) return null
  return (
    <div class="recent">
      <button type="button" class="recent-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{t.inRoom.last(recent.length)}</span>
        <Icon name={open ? 'up' : 'down'} size={20} />
      </button>
      {/* By place: the same song can be in here twice. */}
      {open && recent.map((q, i) => {
        const by = addedBy(view, you, q)
        const { videoId, title, artist, duration } = q
        return (
          <div class="room-song old" key={i}>
            {art && <Art src={songArt(videoId)} />}
            <div class="song-text">
              <div class="song-title" dir="auto">{title}</div>
              <div class="faint" dir="auto">{t.queue.byLine(artist, by.byName, by.byYou)}</div>
            </div>
            <IconButton icon="add" size={18} label={t.queue.add(title)} onClick={() => void addSong(videoId, { videoId, title, artist, duration })} />
          </div>
        )
      })}
    </div>
  )
}
