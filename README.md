# Pling

A real-time music buzzer game for the living room. One phone is the host and
plays the songs in Spotify; everyone else's phone is a buzzer. First to hit
**PLING** answers, and the host judges.

It started as a tech demo for building real-time games quickly. This version
runs on Cloudflare: one [Durable Object](https://developers.cloudflare.com/durable-objects/)
per room via [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver),
and a React app served as static assets from the same Worker.

## How a game works

1. The host creates a room (Red vs Blue, or free-for-all) and shares the code or QR code.
2. The host taps **Play in Spotify**: the song opens in the host's own Spotify app
   (connect that phone to a speaker) and the round timer starts.
3. Players buzz from their phones. In Red vs Blue, one phone can be a shared
   buzzer with a button per team.
4. The host pauses the music and marks the answer right or wrong. A wrong answer
   locks that team (or player) out for the rest of the song.

**Music:** pick a built-in deck, paste a list of songs or Spotify track links,
import playlists from your Spotify data export, or choose **Own music** and play
anything from any app.

### Spotify and compliance

Pling does not use Spotify's Web API, SDKs or embedded player. It only shows
plain `open.spotify.com` links that the host taps, so playback happens in the
host's own Spotify app on their own account. Song lists come from the built-in
decks or from what the host pastes or imports from their own data export.
Starter decks only store artist and title, so their links open a Spotify search;
pasted or imported tracks link straight to the song. Pling is not affiliated
with Spotify.

## Code layout

| Path | What it is |
|---|---|
| `src/shared/game.ts` | All game rules as pure functions (no I/O, time passed in). |
| `src/shared/view.ts` | What each client is sent; players never see the song until it's revealed. |
| `src/shared/spotify.ts` | Spotify links, pasted lists and data-export parsing. |
| `src/shared/decks.ts` | Built-in starter decks. |
| `src/server/index.ts` | The Worker and the `Room` Durable Object. |
| `src/client/` | The React app. |
| `test/` | Unit tests (Vitest). |

The room server follows one loop: apply the change with the pure rules, save the
state to Durable Object storage, set a single alarm for the next thing that has
to happen (round timeout, host handover, deleting an empty room), and send each
connection its view. Rooms hibernate when idle, so quiet rooms cost nothing.

## Development

```bash
npm install
npm run dev        # Vite + the real Workers runtime, with hot reload
npm test           # unit tests
npm run typecheck
npm run preview    # build, then run the production build locally
```

## Deploying to Cloudflare

Run it once by hand:

```bash
npx wrangler login
npm run deploy
```

Wrangler prints the `*.workers.dev` URL. Durable Objects with SQLite storage are
available on the Workers Free plan.

For automatic deploys on every push to `main`, add two repository secrets in
GitHub (Settings → Secrets and variables → Actions):

- `CLOUDFLARE_ACCOUNT_ID`: shown in the Cloudflare dashboard sidebar.
- `CLOUDFLARE_API_TOKEN`: create one from the **Edit Cloudflare Workers** template.

## History

The first version was a Phoenix LiveView app on Fly.io using the Spotify embed
player and a separate playlist-fetcher service. It's in the git history before
the move to Cloudflare.
