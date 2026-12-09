# YouputDesk rooms relay

Passes Listening Rooms messages between YouputDesk apps. Every app plays music from its own YouTube Music account;
the relay only carries which song is playing, where, the shared queue and who's in the room. It keeps a room only
while the room exists, and logs nothing about who listened to what.

It runs on Cloudflare Workers with one Durable Object per room. The free plan is enough for groups of friends.

## Deploy

```sh
cd relay
npm install
npx wrangler login      # once, opens Cloudflare in your browser
npx wrangler deploy
```

Wrangler prints the address, like `https://youputdesk-rooms.<your-account>.workers.dev`. Put it in
`src/shared/config.ts` as `ROOM_RELAY_URL`, with `wss://` instead of `https://`, and release a new app version.

Redeploy the relay (`npx wrangler deploy` from `relay/`) before shipping an app version with room queue adding, voting or Catch up. Older relays don't know the new messages.

## Develop

```sh
npx wrangler dev        # relay on ws://127.0.0.1:8787
npm run smoke           # two fake apps: create, ask to join, accept, add, skip
```

Run the app against it with `YOUPUTDESK_ROOM_RELAY=ws://127.0.0.1:8787` (development builds only).

The room logic lives in `../src/shared/room` and is tested with the app's tests (`npx vitest run` at the root).

## Discord's own Join button

Rooms put a "Join room" link button on the Discord status, which opens the invite page. Discord's built-in Join
(a `party` plus `secrets.join` on the activity, answered through the `ACTIVITY_JOIN` RPC event) hasn't been tried:
it needs two Discord accounts to test. Not wired up; the link button doesn't depend on it.
