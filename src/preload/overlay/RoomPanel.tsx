/** The Room tab: start or leave a room, see who's in it, the shared queue, and (for the host) who can do what. */
import { Component } from 'preact'
import { useState } from 'preact/hooks'
import { inviteUrl } from '../../shared/room/links'
import { can, findMember } from '../../shared/room/members'
import type { RoomView } from '../../shared/room/protocol'
import { MAX_QUEUE, type JoinMode, type Member } from '../../shared/room/types'
import { canAddCurrent, memberActions, rowActions, skipVote } from '../../shared/room/ui'
import { dropInvite, joinRoom, leaveRoom, sendRoom, setPersonalPause, signIn, startRoom } from '../room'
import { addMyQueue, addSong } from '../room-adding'
import { toast, updateSettings, useUi } from '../store'
import { Icon } from './icons'
import { PRIVACY_TEXT } from './Modals'
import { Button, IconButton, Row, Section, Switch } from './ui'

const MODES: { id: JoinMode; label: string; hint: string }[] = [
  { id: 'accepted', label: 'Accepted users only', hint: 'Your Discord status shows a Join button; you or an officer let each person in' },
  { id: 'public', label: 'Public', hint: 'Your Discord status shows a Join button; anyone who clicks it gets straight in' },
  { id: 'invite', label: 'Invite-only', hint: 'No Join button on Discord. People with your invite link get straight in; anyone else asks' },
]

const ROLE_LABEL: Record<Member['role'], string> = { host: 'host', officer: 'officer', member: '' }

function Empty({ icon, text, children }: { icon: string; text: string; children?: preact.ComponentChildren }) {
  return (
    <div class="lyrics-empty room-empty">
      <Icon name={icon} size={28} />
      <p>{text}</p>
      {children && <div class="actions">{children}</div>}
    </div>
  )
}

function Start() {
  const name = useUi((s) => s.settings.room.name)
  const error = useUi((s) => s.room.error)
  const phase = useUi((s) => s.room.phase)
  const invite = useUi((s) => s.room.pendingLink)
  const [draft, setDraft] = useState(name)
  const ready = draft.trim().length > 0
  const start = () => {
    updateSettings('room', { name: draft.trim().slice(0, 32) })
    startRoom()
  }
  const join = () => {
    if (!invite) return
    updateSettings('room', { name: draft.trim().slice(0, 32) })
    // After the name reaches main.
    setTimeout(() => joinRoom(invite), 0)
  }
  return (
    <div class="panel-body room">
      <Section title="Listening room">
        <p class="room-intro">
          {invite
            ? "You're invited to a listening room. Add the name others will see, then join."
            : 'Listen together: everyone hears the same song at the same moment, each from their own YouTube Music.'}
        </p>
        <Row icon="people" title="Your name in rooms" hint="What others in the room see">
          <input class="text" maxLength={32} value={draft} placeholder="Your name" aria-label="Your name in rooms"
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)} onBlur={() => updateSettings('room', { name: draft.trim().slice(0, 32) })} />
        </Row>
      </Section>
      {error && <p class="room-error" role="alert"><Icon name="info" size={16} /> {error}</p>}
      {invite ? (
        <div class="room-actions">
          <Button primary icon="people" disabled={!ready || phase === 'connecting'} onClick={join}>{phase === 'connecting' ? 'Joining…' : 'Join room'}</Button>
          <Button onClick={dropInvite}>Not now</Button>
        </div>
      ) : (
        <>
          <div class="room-actions">
            <Button primary icon="add" disabled={!ready || phase === 'connecting'} onClick={start}>{phase === 'connecting' ? 'Starting…' : 'Start a room'}</Button>
          </div>
          <p class="hint">To join a friend's room, click Join room on their Discord status, or open their invite link.</p>
        </>
      )}
    </div>
  )
}

function MemberRow({ view, you, m }: { view: RoomView; you: string; m: Member }) {
  const actions = memberActions(view, you, m.id)
  const [open, setOpen] = useState(false)
  const status = !m.connected ? 'reconnecting…' : m.solo ? 'on their own' : m.ad ? 'in an ad' : ''
  return (
    <div class="room-member">
      <span class={`dot ${m.connected ? 'on' : ''}`} />
      <span class="who">{m.name}{m.id === you && ' (you)'}</span>
      {ROLE_LABEL[m.role] && <span class="badge">{ROLE_LABEL[m.role]}</span>}
      {status && <span class="faint">{status}</span>}
      <span class="spacer" />
      {actions.length > 0 && <IconButton icon="more" size={18} label={`Options for ${m.name}`} onClick={() => setOpen(!open)} />}
      {open && (
        <div class="room-menu" role="menu">
          {actions.includes('makeOfficer') && <button type="button" role="menuitem" onClick={() => (sendRoom({ t: 'setRole', id: m.id, role: 'officer' }), setOpen(false))}>Make officer</button>}
          {actions.includes('removeOfficer') && <button type="button" role="menuitem" onClick={() => (sendRoom({ t: 'setRole', id: m.id, role: 'member' }), setOpen(false))}>Remove officer</button>}
          {actions.includes('kick') && <button type="button" role="menuitem" class="danger" onClick={() => (sendRoom({ t: 'kick', id: m.id }), setOpen(false))}>Remove from room</button>}
        </div>
      )}
    </div>
  )
}

interface QueueRowProps {
  uid: string
  title: string
  artist: string
  byName: string
  index: number
  canRemove: boolean
  canUp: boolean
  canDown: boolean
}

/**
 * Takes only plain values and redraws only when one changes, so a vote, an ad or a join doesn't redraw all 200 rows.
 * A class because the project has no memo helper, and this is all `memo` would do.
 */
class QueueRow extends Component<QueueRowProps> {
  shouldComponentUpdate(next: QueueRowProps) {
    const a = this.props
    return a.uid !== next.uid || a.title !== next.title || a.artist !== next.artist || a.byName !== next.byName
      || a.index !== next.index || a.canRemove !== next.canRemove || a.canUp !== next.canUp || a.canDown !== next.canDown
  }

  render({ uid, title, artist, byName, index, canRemove, canUp, canDown }: QueueRowProps) {
    return (
      <div class="room-song">
        <span class="num">{index + 1}</span>
        <div class="song-text">
          <div class="song-title">{title}</div>
          <div class="faint">{artist}{byName ? ` · added by ${byName}` : ''}</div>
        </div>
        {canUp && <IconButton icon="up" size={18} label="Move up" onClick={() => sendRoom({ t: 'move', uid, to: index - 1 })} />}
        {canDown && <IconButton icon="down" size={18} label="Move down" onClick={() => sendRoom({ t: 'move', uid, to: index + 1 })} />}
        {canRemove && <IconButton icon="close" size={18} label={`Remove ${title}`} onClick={() => sendRoom({ t: 'remove', uid })} />}
      </div>
    )
  }
}

/** Shuffle and repeat for the room. Everyone sees the state; only people with control can change it. */
function PlayControls({ view, you }: { view: RoomView; you: string }) {
  const control = can(view, you, 'control')
  const vote = skipVote(view, you)
  const repeat = (mode: 'queue' | 'one') => sendRoom({ t: 'setRepeat', mode: view.repeat === mode ? 'off' : mode })
  return (
    <div class="room-controls">
      <button type="button" class="btn" disabled={!control} onClick={() => sendRoom({ t: 'shuffle' })}>
        <Icon name="shuffle" size={18} />
        <span>Shuffle</span>
      </button>
      <button type="button" class="btn" aria-pressed={view.repeat === 'queue'} disabled={!control} onClick={() => repeat('queue')}>
        <Icon name="repeat" size={18} />
        <span>Repeat queue</span>
      </button>
      <button type="button" class="btn" aria-pressed={view.repeat === 'one'} disabled={!control} onClick={() => repeat('one')}>
        <Icon name="repeatOne" size={18} />
        <span>Repeat one</span>
      </button>
      {vote && (
        <button type="button" class="btn" aria-pressed={vote.voted}
          onClick={() => sendRoom({ t: 'voteSkip', seq: view.playback.seq, on: !vote.voted })}>
          <Icon name="next" size={18} />
          <span>Vote to skip ({vote.count} of {vote.needed})</span>
        </button>
      )}
    </div>
  )
}

/**
 * Add ▾: the song that's playing, or My queue. It follows the player on its own, so the room's queue list above it
 * isn't redrawn every second while a song plays.
 */
function AddMenu() {
  const player = useUi((s) => s.player)
  const upNext = useUi((s) => s.room.upNext)
  const withPicks = useUi((s) => s.settings.room.queueIncludesPicks)
  const [open, setOpen] = useState(false)
  const addable = canAddCurrent(player)
  const mine = upNext ? upNext.mine + (withPicks ? upNext.picks : 0) : 0
  const pick = (run: () => void) => () => {
    setOpen(false)
    run()
  }
  const addPlaying = () => {
    if (player) void addSong(player.videoId, { videoId: player.videoId, title: player.title, artist: player.artist, duration: player.duration })
  }
  return (
    <div class="room-add">
      <button type="button" class="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="add" size={18} />
        <span>Add</span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div class="room-menu" role="menu">
          <button type="button" role="menuitem" disabled={!addable.ok} onClick={pick(addPlaying)}>
            The song that's playing
            {!addable.ok && <span class="faint">{addable.reason}</span>}
          </button>
          <button type="button" role="menuitem" disabled={mine === 0} onClick={pick(() => void addMyQueue())}>
            My queue ({mine} {mine === 1 ? 'song' : 'songs'})
            {mine === 0 && <span class="faint">Your queue was empty when you joined</span>}
          </button>
          <label class="room-check">
            <input type="checkbox" checked={withPicks}
              onChange={(e) => updateSettings('room', { queueIncludesPicks: (e.target as HTMLInputElement).checked })} />
            Include YouTube Music's picks
          </label>
        </div>
      )}
      <p class="hint">Tip: right-click any song, album or playlist to add it</p>
    </div>
  )
}

function InRoom({ view, you }: { view: RoomView; you: string }) {
  const phase = useUi((s) => s.room.phase)
  const away = useUi((s) => s.room.personalPause)
  const discordOn = useUi((s) => s.settings.discord.enabled)
  const isHost = can(view, you, 'settings')
  const now = view.playback.item
  const invite = () => {
    navigator.clipboard.writeText(inviteUrl(view.id, view.inviteKey)).then(
      () => toast('Invite link copied', 'link'),
      () => toast("Couldn't copy the link", 'warning'),
    )
  }
  return (
    <div class="panel-body room">
      <div class="room-head">
        <div>
          <h3>Room · {view.members.length} listening</h3>
          {phase === 'reconnecting' && <span class="faint">Reconnecting…</span>}
        </div>
        <span class="spacer" />
        <Button icon="link" onClick={invite}>Invite</Button>
        <Button icon="exit" onClick={leaveRoom}>Leave</Button>
      </div>

      {away && (
        <div class="room-away">
          <Icon name="pause" size={18} />
          <span>Paused just for you. The room plays on.</span>
          <span class="spacer" />
          <Button primary icon="play" onClick={() => setPersonalPause(false)}>Back to room</Button>
        </div>
      )}

      <div class="room-members">
        {view.members.map((m) => <MemberRow key={m.id} view={view} you={you} m={m} />)}
      </div>

      {view.requests && view.requests.length > 0 && (
        <Section title="Asking to join">
          {view.requests.map((r) => (
            <Row key={r.id} title={r.name}>
              <Button primary onClick={() => sendRoom({ t: 'accept', id: r.id })}>Let in</Button>
              <Button onClick={() => sendRoom({ t: 'deny', id: r.id })}>Decline</Button>
            </Row>
          ))}
        </Section>
      )}

      {isHost && (
        <Section title="Room settings">
          <Row icon="lock" title="Who can join" hint={MODES.find((x) => x.id === view.mode)?.hint}>
            <select class="select" value={view.mode} aria-label="Who can join"
              onChange={(e) => sendRoom({ t: 'setMode', mode: (e.target as HTMLSelectElement).value as JoinMode })}>
              {MODES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </Row>
          <Row icon="play" title="Everyone can control" hint="Off: only you play, pause, skip and reorder. Everyone can always add songs">
            <Switch checked={view.everyoneControls} label="Everyone can control" onChange={(on) => sendRoom({ t: 'setEveryoneControls', on })} />
          </Row>
          <Row icon="people" title="Let members vote" hint="Members who can't skip or go on without someone can vote to. It passes with more than half of them, and at least 2">
            <Switch checked={view.voting} label="Let members vote" onChange={(on) => sendRoom({ t: 'setVoting', on })} />
          </Row>
          {!discordOn && view.mode !== 'invite' && (
            <Row icon="chat" title="Show a Join button on your Discord status?" hint={PRIVACY_TEXT.discord.hint}>
              <Button onClick={() => updateSettings('discord', { enabled: true })}>Turn on</Button>
            </Row>
          )}
        </Section>
      )}

      <Section title="Now playing">
        {now ? (
          <div class="room-song now">
            <Icon name="note" size={18} />
            <div class="song-text">
              <div class="song-title">{now.title}</div>
              <div class="faint">{now.artist}</div>
            </div>
          </div>
        ) : (
          <p class="hint">Nothing yet. Add a song to start the room.</p>
        )}
        {now && <PlayControls view={view} you={you} />}
      </Section>

      <Section title={`Up next · ${view.queue.length} of ${MAX_QUEUE}`}>
        {view.queue.length === 0 && <p class="hint">The queue is empty.</p>}
        {view.queue.map((q, i) => {
          const actions = rowActions(view, you, q)
          const by = findMember(view, q.addedBy)
          return (
            <QueueRow key={q.uid} uid={q.uid} title={q.title} artist={q.artist} byName={by ? (q.addedBy === you ? 'you' : by.name) : ''}
              index={i} canRemove={actions.includes('remove')} canUp={actions.includes('moveUp')} canDown={actions.includes('moveDown')} />
          )
        })}
        <AddMenu />
      </Section>
    </div>
  )
}

export function RoomPanel() {
  const consented = useUi((s) => s.settings.privacy.consented)
  const roomsOn = useUi((s) => s.settings.privacy.rooms)
  const signedIn = useUi((s) => s.signedIn)
  const r = useUi((s) => s.room)
  const invite = r.pendingLink && r.phase === 'idle'
  const notNow = invite && <Button onClick={dropInvite}>Not now</Button>

  if (signedIn === false) {
    return (
      <Empty icon="people" text={invite
        ? "You're invited to a listening room. Rooms need a YouTube Music account: sign in, and you'll join right after."
        : 'Listening rooms need a YouTube Music account. Sign in to start or join one.'}>
        <Button primary onClick={signIn}>Sign in</Button>
        {notNow}
      </Empty>
    )
  }
  if (!consented || !roomsOn) {
    return (
      <Empty icon="people" text={invite
        ? `You're invited to a listening room. Turn on rooms to join it. ${PRIVACY_TEXT.rooms.hint}.`
        : `${PRIVACY_TEXT.rooms.title}. ${PRIVACY_TEXT.rooms.hint}.`}>
        <Button primary onClick={() => updateSettings('privacy', { rooms: true })} disabled={!consented}>Turn on rooms</Button>
        {notNow}
      </Empty>
    )
  }
  if (r.phase === 'pending') {
    return (
      <Empty icon="people" text="Waiting for the host to let you in…">
        <Button onClick={leaveRoom}>Cancel</Button>
      </Empty>
    )
  }
  if ((r.phase === 'in' || r.phase === 'reconnecting') && r.view && r.you) return <InRoom view={r.view} you={r.you} />
  if (r.phase === 'reconnecting') return <Empty icon="people" text="Connecting…" />
  return <Start />
}
