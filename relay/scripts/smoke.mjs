// Two fake apps against a running relay (default: `npx wrangler dev` on :8787): create, ask to join, accept, add, skip.
// Usage: node scripts/smoke.mjs [ws://127.0.0.1:8787]
import { randomBytes } from 'node:crypto'

const base = process.argv[2] ?? 'ws://127.0.0.1:8787'
const roomId = randomBytes(16).toString('base64url')
const item = { videoId: 'dQw4w9WgXcQ', title: 'A song', artist: 'Someone', duration: 212 }

function client(name, id) {
  const ws = new WebSocket(`${base}/rooms/${roomId}`)
  const inbox = []
  const waiters = []
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    inbox.push(m)
    for (const w of [...waiters]) if (w.test(m)) (waiters.splice(waiters.indexOf(w), 1), w.resolve(m))
  })
  const opened = new Promise((r) => ws.addEventListener('open', r, { once: true }))
  return {
    name, id, inbox,
    send: async (m) => (await opened, ws.send(JSON.stringify(m))),
    next: (test) => new Promise((resolve, reject) => {
      const found = inbox.find(test)
      if (found) return resolve(found)
      waiters.push({ test, resolve })
      setTimeout(() => reject(new Error(`${name}: timed out`)), 5000)
    }),
    close: () => ws.close(),
  }
}

const host = client('host', 'smoke-host')
await host.send({ t: 'hello', v: 1, clientId: host.id, name: 'Host', create: true })
await host.next((m) => m.t === 'welcome')
const sam = client('sam', 'smoke-sam')
await sam.send({ t: 'hello', v: 1, clientId: sam.id, name: 'Sam' })
await sam.next((m) => m.t === 'pending')
// The relay shows Sam by a member ID of its own making, never the app's secret ID.
const asking = await host.next((m) => m.view?.requests?.length === 1)
await host.send({ t: 'accept', id: asking.view.requests[0].id })
await sam.next((m) => m.t === 'welcome')
await sam.send({ t: 'add', item })
const v1 = await host.next((m) => m.view?.playback.item)
await sam.send({ t: 'add', item: { ...item, title: 'Second' } })
await host.next((m) => m.view?.queue.length === 1)
await host.send({ t: 'skip', seq: v1.view.playback.seq })
const a = await host.next((m) => m.view?.playback.item?.title === 'Second')
const b = await sam.next((m) => m.view?.playback.item?.title === 'Second')
console.log(a.view.playback.seq === b.view.playback.seq ? 'smoke: ok, both see the same room' : 'smoke: MISMATCH')
host.close()
sam.close()
