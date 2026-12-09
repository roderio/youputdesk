import { describe, expect, it } from 'vitest'
import { findLinkInArgv, inviteUrl, linkHandlerPath, parseAppLink } from '../src/shared/room/links'

const ID = 'AbCdEfGhIjKlMnOpQr_-Uv'

describe('inviteUrl', () => {
  it('points at the join page with the room after #, so it never reaches the web server', () => {
    expect(inviteUrl('AbCdEfGhIjKlMnOpQrStUv')).toBe('https://roderio.github.io/youputdesk/join#AbCdEfGhIjKlMnOpQrStUv')
  })

  it('carries the invite key after the room when there is one', () => {
    expect(inviteUrl(ID, 'k3y-0123456789abcdef')).toBe(`https://roderio.github.io/youputdesk/join#${ID}.k3y-0123456789abcdef`)
  })
})

describe('parseAppLink', () => {
  it('reads the room from a join link', () => {
    expect(parseAppLink(`youputdesk://join/${ID}`)).toEqual({ roomId: ID })
  })

  it('reads the invite key when the link has one', () => {
    expect(parseAppLink(`youputdesk://join/${ID}/k3y-0123456789abcdef`)).toEqual({ roomId: ID, key: 'k3y-0123456789abcdef' })
    expect(parseAppLink(`youputdesk://join/${ID}/k3y-0123456789abcdef/`)).toEqual({ roomId: ID, key: 'k3y-0123456789abcdef' })
    expect(parseAppLink(`youputdesk://join/${ID}/short`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID}/${'k'.repeat(65)}`)).toBeNull()
  })

  it('accepts the trailing slash browsers add', () => {
    expect(parseAppLink(`youputdesk://join/${ID}/`)).toEqual({ roomId: ID })
  })

  it('rejects other hosts and schemes', () => {
    expect(parseAppLink(`youputdesk://open/${ID}`)).toBeNull()
    expect(parseAppLink(`https://join/${ID}`)).toBeNull()
    expect(parseAppLink(`youputdesk:join/${ID}`)).toBeNull()
  })

  it('rejects room IDs of the wrong shape', () => {
    expect(parseAppLink('youputdesk://join/short')).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID}x`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID.slice(0, 21)}!`)).toBeNull()
    expect(parseAppLink('youputdesk://join/')).toBeNull()
  })

  it('rejects path tricks, queries and extra parts', () => {
    expect(parseAppLink(`youputdesk://join/../../${ID}`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/x/../${ID}`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID}?next=evil`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID}/more`)).toBeNull()
    expect(parseAppLink(`youputdesk://join/${ID}%2F`)).toBeNull()
    expect(parseAppLink(` youputdesk://join/${ID}`)).toBeNull()
  })
})

describe('findLinkInArgv', () => {
  it('finds the link Windows passes after the executable', () => {
    expect(findLinkInArgv(['C:\Apps\YouputDesk.exe', `youputdesk://join/${ID}/`])).toBe(`youputdesk://join/${ID}/`)
  })

  it('finds it after Chromium switches and a --', () => {
    expect(findLinkInArgv(['YouputDesk.exe', '--allow-file-access-from-files', '--', `youputdesk://join/${ID}`])).toBe(`youputdesk://join/${ID}`)
  })

  it('is null when no link was passed', () => {
    expect(findLinkInArgv(['YouputDesk.exe'])).toBeNull()
    expect(findLinkInArgv(['electron.exe', '.', '--inspect=9229'])).toBeNull()
  })
})

describe('linkHandlerPath', () => {
  const installed = 'C:\Users\a\AppData\Local\Programs\YouputDesk\YouputDesk.exe'
  const unpacked = 'C:\Users\a\AppData\Local\Temp\2abc\app\YouputDesk.exe'
  const portable = 'D:\Apps\YouputDesk-0.6.0-portable-x64.exe'

  it('registers the running exe for an installed copy', () => {
    expect(linkHandlerPath(installed, undefined)).toBe(installed)
  })

  it('registers the portable exe itself, not the temporary copy it unpacks and runs', () => {
    expect(linkHandlerPath(unpacked, portable)).toBe(portable)
  })

  it('ignores an empty portable path', () => {
    expect(linkHandlerPath(installed, '')).toBe(installed)
  })
})
