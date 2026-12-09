/**
 * Listening Rooms: the room's shape, shared by the relay (which owns the truth) and the app (which shows it).
 * Everything here is plain data, so the relay can store it and send it as JSON.
 */

export type Role = 'host' | 'officer' | 'member'

/**
 * Who can get in. Anyone who can see the host's Discord profile sees their status, so the modes differ in whether the
 * status offers a way in. invite: no Join button, the host shares the link by hand. accepted: Join button, the host or
 * an officer lets each person in. public: Join button, anyone gets straight in.
 */
export type JoinMode = 'invite' | 'accepted' | 'public'

/** A member's ad, as their app last reported it. */
export interface AdInfo {
  /** Seconds left in the ad when reported. */
  timeLeft: number
  skippable: boolean
  /** Seconds until it can be skipped, when YouTube says. */
  skippableIn: number | null
  /** Relay time of the report, ms. */
  reportedAt: number
}

export interface Member {
  /** The app's random client ID. */
  id: string
  name: string
  role: Role
  joinedAt: number
  connected: boolean
  /** When the connection dropped, while they have a chance to come back. */
  disconnectedAt: number | null
  ad: AdInfo | null
  /** Has loaded the current song. */
  loaded: boolean
  /** Can't play the current song (unavailable on their account), so sits it out. */
  cantPlay: boolean
  /** The room stopped waiting for them for the current song. */
  continuedWithout: boolean
}

export interface QueueItem {
  uid: string
  videoId: string
  title: string
  artist: string
  /** Seconds. */
  duration: number
  /** Member ID. */
  addedBy: string
}

export interface Playback {
  item: QueueItem | null
  /** Bumped for every new song, so actions aimed at an old one are ignored. */
  seq: number
  playing: boolean
  /** Seconds into the song at relay time `at`. */
  position: number
  /** Relay time, ms. */
  at: number
  /** While set, the new song waits for everyone to load it, up to this relay time. */
  loadHoldUntil: number | null
  /** The room is waiting (for loading or ads): the position stands still. Kept in step by playback.ts. */
  held: boolean
}

export interface Room {
  id: string
  mode: JoinMode
  /**
   * Rides on links shared with the Invite button, never on the Discord status. In an invite-only room it lets people
   * straight in; without it they ask. Members see it so they can share links too.
   */
  inviteKey: string
  everyoneControls: boolean
  /** In the order they joined. */
  members: Member[]
  /** People waiting to be let in (accepted mode). */
  requests: { id: string; name: string; at: number }[]
  /** Kicked client IDs; they can't rejoin. */
  banned: string[]
  queue: QueueItem[]
  playback: Playback
}

export type RoomError = 'not-allowed' | 'full' | 'banned' | 'needs-approval' | 'unknown-member' | 'bad-input' | 'stale'

export type Result = { ok: true; room: Room } | { ok: false; error: RoomError }

export const MAX_MEMBERS = 10
/** A member whose connection dropped stays this long, ms. */
export const GRACE_MS = 30_000
/** A new song waits at most this long for everyone to load it, ms. */
export const LOAD_HOLD_MS = 5_000
/** Seconds a member may drift from the room before their app seeks. */
export const DRIFT_S = 1.5

export const okResult = (room: Room): Result => ({ ok: true, room })
export const fail = (error: RoomError): Result => ({ ok: false, error })
