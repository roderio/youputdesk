/** The Room tab: start or leave a room, see who's in it, the shared queue, and (for the host) who can do what. */
import { useState } from 'preact/hooks'
import { inviteUrl } from '../../shared/room/links'
import { can } from '../../shared/room/members'
import type { RoomView } from '../../shared/room/protocol'
import { MAX_QUEUE, type JoinMode, type Member } from '../../shared/room/types'
import { canAddCurrent, memberActions, skipVote } from '../../shared/room/ui'
import { dropInvite, joinRoom, leaveRoom, sendRoom, signIn, startRoom } from '../room'
import { addMyQueue, addSong } from '../room-adding'
import { toast, updateSettings, useT, useUi } from '../store'
import { Icon } from './icons'
import { RecentSongs, RoomQueue } from './songs'
import { Button, IconButton, Row, Section, Switch } from './ui'

const MODE_IDS: JoinMode[] = ['accepted', 'public', 'invite']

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
  const t = useT().room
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
      <Section title={t.start.title}>
        <p class="room-intro">{invite ? t.start.invited : t.start.intro}</p>
        <Row icon="people" title={t.start.nameTitle} hint={t.start.nameHint}>
          <input class="text" maxLength={32} value={draft} placeholder={t.start.namePlaceholder} aria-label={t.start.nameTitle}
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)} onBlur={() => updateSettings('room', { name: draft.trim().slice(0, 32) })} />
        </Row>
      </Section>
      {error && <p class="room-error" role="alert"><Icon name="info" size={16} /> {error}</p>}
      {invite ? (
        <div class="room-actions">
          <Button primary icon="people" disabled={!ready || phase === 'connecting'} onClick={join}>{phase === 'connecting' ? t.start.joining : t.start.join}</Button>
          <Button onClick={dropInvite}>{t.start.notNow}</Button>
        </div>
      ) : (
        <>
          <div class="room-actions">
            <Button primary icon="add" disabled={!ready || phase === 'connecting'} onClick={start}>{phase === 'connecting' ? t.start.starting : t.start.start}</Button>
          </div>
          <p class="hint">{t.start.howToJoin}</p>
        </>
      )}
    </div>
  )
}

function MemberRow({ view, you, m }: { view: RoomView; you: string; m: Member }) {
  const t = useT().room
  const actions = memberActions(view, you, m.id)
  const [open, setOpen] = useState(false)
  const status = !m.connected ? t.member.reconnecting : m.solo ? t.member.solo : m.ad ? t.member.inAd : ''
  const role = m.role === 'host' ? t.roles.host : m.role === 'officer' ? t.roles.officer : ''
  return (
    <div class="room-member">
      <span class={`dot ${m.connected ? 'on' : ''}`} />
      <span class="who">{m.id === you ? t.member.you(m.name) : m.name}</span>
      {role && <span class="badge">{role}</span>}
      {status && <span class="faint">{status}</span>}
      <span class="spacer" />
      {actions.length > 0 && <IconButton icon="more" size={18} label={t.member.options(m.name)} onClick={() => setOpen(!open)} />}
      {open && (
        <div class="room-menu" role="menu">
          {actions.includes('makeOfficer') && <button type="button" role="menuitem" onClick={() => (sendRoom({ t: 'setRole', id: m.id, role: 'officer' }), setOpen(false))}>{t.member.makeOfficer}</button>}
          {actions.includes('removeOfficer') && <button type="button" role="menuitem" onClick={() => (sendRoom({ t: 'setRole', id: m.id, role: 'member' }), setOpen(false))}>{t.member.removeOfficer}</button>}
          {actions.includes('kick') && <button type="button" role="menuitem" class="danger" onClick={() => (sendRoom({ t: 'kick', id: m.id }), setOpen(false))}>{t.member.kick}</button>}
        </div>
      )}
    </div>
  )
}

function VoteSkip({ view, you }: { view: RoomView; you: string }) {
  const t = useT().room
  const away = useUi((s) => s.room.away)
  // On your own you don't vote; the button would only come back when the relay's view catches up.
  const vote = away ? null : skipVote(view, you)
  if (!vote) return null
  return (
    <button type="button" class="btn" aria-pressed={vote.voted}
      onClick={() => sendRoom({ t: 'voteSkip', seq: view.playback.seq, on: !vote.voted })}>
      <Icon name="next" size={18} />
      <span>{t.controls.voteSkip(vote.count, vote.needed)}</span>
    </button>
  )
}

/** Shuffle and repeat for the room. Everyone sees the state; only people with control can change it. */
function PlayControls({ view, you }: { view: RoomView; you: string }) {
  const t = useT().room
  const control = can(view, you, 'control')
  const repeat = (mode: 'queue' | 'one') => sendRoom({ t: 'setRepeat', mode: view.repeat === mode ? 'off' : mode })
  return (
    <div class="room-controls">
      <button type="button" class="btn" disabled={!control} onClick={() => sendRoom({ t: 'shuffle' })}>
        <Icon name="shuffle" size={18} />
        <span>{t.controls.shuffle}</span>
      </button>
      <button type="button" class="btn" aria-pressed={view.repeat === 'queue'} disabled={!control} onClick={() => repeat('queue')}>
        <Icon name="repeat" size={18} />
        <span>{t.controls.repeatQueue}</span>
      </button>
      <button type="button" class="btn" aria-pressed={view.repeat === 'one'} disabled={!control} onClick={() => repeat('one')}>
        <Icon name="repeatOne" size={18} />
        <span>{t.controls.repeatOne}</span>
      </button>
      <VoteSkip view={view} you={you} />
    </div>
  )
}

/**
 * Add ▾: the song that's playing, or My queue. It follows the player on its own, so the room's queue list above it
 * isn't redrawn every second while a song plays.
 */
function AddMenu() {
  const t = useT().room
  const player = useUi((s) => s.player)
  const upNext = useUi((s) => s.room.upNext)
  const withPicks = useUi((s) => s.settings.room.queueIncludesPicks)
  const [open, setOpen] = useState(false)
  const addable = canAddCurrent(player, t)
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
        <span>{t.add.button}</span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div class="room-menu" role="menu">
          <button type="button" role="menuitem" disabled={!addable.ok} onClick={pick(addPlaying)}>
            {t.add.playing}
            {!addable.ok && <span class="faint">{addable.reason}</span>}
          </button>
          <button type="button" role="menuitem" disabled={mine === 0} onClick={pick(() => void addMyQueue())}>
            {t.add.myQueue(mine)}
            {mine === 0 && <span class="faint">{t.add.queueEmpty}</span>}
          </button>
          <label class="room-check">
            <input type="checkbox" checked={withPicks}
              onChange={(e) => updateSettings('room', { queueIncludesPicks: (e.target as HTMLInputElement).checked })} />
            {t.add.includePicks}
          </label>
        </div>
      )}
      <p class="hint">{t.add.tip}</p>
    </div>
  )
}

function InRoom({ view, you, full }: { view: RoomView; you: string; full?: boolean }) {
  const all = useT()
  const t = all.room
  const phase = useUi((s) => s.room.phase)
  const discordOn = useUi((s) => s.settings.discord.enabled)
  const isHost = can(view, you, 'settings')
  const now = view.playback.item
  const invite = () => {
    navigator.clipboard.writeText(inviteUrl(view.id, view.inviteKey)).then(
      () => toast(t.inRoom.linkCopied, 'link'),
      () => toast(t.inRoom.linkFailed, 'warning'),
    )
  }
  return (
    <div class="panel-body room">
      <div class="room-head">
        <div>
          <h3>{t.inRoom.head(view.members.length)}</h3>
          {phase === 'reconnecting' && <span class="faint">{t.inRoom.reconnecting}</span>}
        </div>
        <span class="spacer" />
        <Button icon="link" onClick={invite}>{t.inRoom.invite}</Button>
        <Button icon="exit" onClick={leaveRoom}>{t.inRoom.leave}</Button>
      </div>

      <div class="room-members">
        {view.members.map((m) => <MemberRow key={m.id} view={view} you={you} m={m} />)}
      </div>
      {full && <div class="room-controls"><VoteSkip view={view} you={you} /></div>}

      {view.requests && view.requests.length > 0 && (
        <Section title={t.inRoom.asking}>
          {view.requests.map((r) => (
            <Row key={r.id} title={r.name}>
              <Button primary onClick={() => sendRoom({ t: 'accept', id: r.id })}>{t.inRoom.letIn}</Button>
              <Button onClick={() => sendRoom({ t: 'deny', id: r.id })}>{t.inRoom.decline}</Button>
            </Row>
          ))}
        </Section>
      )}

      {isHost && (
        <Section title={t.inRoom.settings}>
          <Row icon="lock" title={t.inRoom.whoCanJoin} hint={t.modes[view.mode]?.hint}>
            <select class="select" value={view.mode} aria-label={t.inRoom.whoCanJoin}
              onChange={(e) => sendRoom({ t: 'setMode', mode: (e.target as HTMLSelectElement).value as JoinMode })}>
              {MODE_IDS.map((id) => <option key={id} value={id}>{t.modes[id].label}</option>)}
            </select>
          </Row>
          <Row icon="play" title={t.inRoom.everyoneControls.title} hint={t.inRoom.everyoneControls.hint}>
            <Switch checked={view.everyoneControls} label={t.inRoom.everyoneControls.title} onChange={(on) => sendRoom({ t: 'setEveryoneControls', on })} />
          </Row>
          <Row icon="people" title={t.inRoom.voting.title} hint={t.inRoom.voting.hint}>
            <Switch checked={view.voting} label={t.inRoom.voting.title} onChange={(on) => sendRoom({ t: 'setVoting', on })} />
          </Row>
          {!discordOn && view.mode !== 'invite' && (
            <Row icon="chat" title={t.inRoom.discordJoin} hint={all.privacy.discord.hint}>
              <Button onClick={() => updateSettings('discord', { enabled: true })}>{t.inRoom.turnOn}</Button>
            </Row>
          )}
        </Section>
      )}

      {!full && (
        <>
          <RecentSongs view={view} you={you} />
          <Section title={t.inRoom.nowPlaying}>
            {now ? (
              <div class="room-song now">
                <Icon name="note" size={18} />
                <div class="song-text">
                  <div class="song-title" dir="auto">{now.title}</div>
                  <div class="faint" dir="auto">{now.artist}</div>
                </div>
              </div>
            ) : (
              <p class="hint">{t.inRoom.nothingYet}</p>
            )}
            {now && <PlayControls view={view} you={you} />}
          </Section>
          <Section title={t.inRoom.upNext(view.queue.length, MAX_QUEUE)}>
            <RoomQueue view={view} you={you} />
            <AddMenu />
          </Section>
        </>
      )}
    </div>
  )
}

/** `full`: in full screen, where the queue and the player's buttons have places of their own. */
export function RoomPanel({ full }: { full?: boolean }) {
  const all = useT()
  const t = all.room
  const consented = useUi((s) => s.settings.privacy.consented)
  const roomsOn = useUi((s) => s.settings.privacy.rooms)
  const signedIn = useUi((s) => s.signedIn)
  const r = useUi((s) => s.room)
  const invite = r.pendingLink && r.phase === 'idle'
  const notNow = invite && <Button onClick={dropInvite}>{t.start.notNow}</Button>

  if (signedIn === false) {
    return (
      <Empty icon="people" text={invite ? t.panel.signedOutInvited : t.panel.signedOut}>
        <Button primary onClick={signIn}>{t.panel.signIn}</Button>
        {notNow}
      </Empty>
    )
  }
  if (!consented || !roomsOn) {
    return (
      <Empty icon="people" text={invite ? t.panel.roomsOffInvited(all.privacy.rooms.hint) : t.panel.roomsOff(all.privacy.rooms.title, all.privacy.rooms.hint)}>
        <Button primary onClick={() => updateSettings('privacy', { rooms: true })} disabled={!consented}>{t.panel.turnOnRooms}</Button>
        {notNow}
      </Empty>
    )
  }
  if (r.phase === 'pending') {
    return (
      <Empty icon="people" text={t.panel.pending}>
        <Button onClick={leaveRoom}>{all.common.cancel}</Button>
      </Empty>
    )
  }
  if ((r.phase === 'in' || r.phase === 'reconnecting') && r.view && r.you) return <InRoom view={r.view} you={r.you} full={full} />
  if (r.phase === 'reconnecting') return <Empty icon="people" text={t.panel.connecting} />
  return <Start />
}
