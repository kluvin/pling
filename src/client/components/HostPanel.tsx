import type { ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { blendOptions } from "../blendOptions";
import { keyName, playerName } from "../format";
import { LINK_KINDS } from "../spotifyLinks";
import { Countdown } from "./Countdown";
import { TrackCard } from "./TrackCard";
import { Button } from "./ui";

const PLAY_LINK =
  "block w-full rounded-2xl bg-[#1DB954] px-6 py-5 text-center text-xl font-black text-black shadow-md transition hover:brightness-105 active:scale-[0.99]";

export function HostPanel({ view, now, send }: { view: RoomView; now: number; send: (m: ClientMessage) => void }) {
  const { round, track, deck, spotifyLink } = view;
  const ownMusic = !deck;
  const linkInfo = spotifyLink && LINK_KINDS[spotifyLink.kind];

  return (
    <section className="space-y-4" aria-label="Host controls">
      <p className="text-center text-sm text-stone-500">
        Song {view.roundNo} · {deck ? deck.name : linkInfo ? linkInfo.name : "Own music"}
      </p>

      {spotifyLink && linkInfo && (round.phase === "idle" || round.phase === "over") && (
        <a className={PLAY_LINK} href={spotifyLink.url} target="_blank" rel="noreferrer">
          ▶ Open the {linkInfo.name.replace("Spotify ", "")} in Spotify
        </a>
      )}

      {view.blendOutdated && (round.phase === "idle" || round.phase === "over") && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm ring-1 ring-emerald-200">
          <span>Someone changed their music since this blend was made.</span>
          <Button variant="success" onClick={() => send({ t: "blend", ...blendOptions() })}>
            Rebuild
          </Button>
        </div>
      )}

      {track && <TrackCard track={track} label="Only you can see this" />}

      {round.phase === "idle" && (
        <div className="space-y-3">
          {ownMusic || !track?.url ? (
            <>
              <p className="text-center text-sm text-stone-600">
                {linkInfo ? linkInfo.hostTip : "Start a song in any music app, then start the round."}
              </p>
              <Button className="w-full py-5 text-xl" onClick={() => send({ t: "start" })}>
                Start round
              </Button>
            </>
          ) : (
            <>
              <a
                className={PLAY_LINK}
                href={track.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => send({ t: "start" })}
              >
                ▶ Play in Spotify
              </a>
              <p className="text-center text-xs text-stone-500">
                Opens the song in your Spotify app and starts the round. Come back here when someone buzzes.
              </p>
            </>
          )}
          {deck && (
            <Button variant="ghost" className="w-full" onClick={() => send({ t: "next" })}>
              Skip this song
            </Button>
          )}
        </div>
      )}

      {round.phase === "playing" && (
        <div className="space-y-3">
          <p className="text-center text-2xl font-black">Listening…</p>
          <Countdown until={round.endsAt} now={now} total={view.settings.roundSeconds} />
          {round.lockedOut.length > 0 && (
            <p className="text-center text-sm text-stone-500">
              Locked out: {round.lockedOut.map((k) => keyName(view, k)).join(", ")}
            </p>
          )}
          <div className="flex gap-2">
            {track?.url && (
              <a className="flex-1 rounded-xl bg-white px-4 py-2.5 text-center text-sm ring-1 ring-stone-300" href={track.url} target="_blank" rel="noreferrer">
                Open Spotify again
              </a>
            )}
            <Button variant="secondary" className="flex-1" onClick={() => send({ t: "skip" })}>
              End round
            </Button>
          </div>
        </div>
      )}

      {round.phase === "buzzed" && (
        <div className="space-y-3 rounded-2xl bg-amber-100 p-4">
          <p className="animate-ring text-center text-2xl font-black">🔔 {playerName(view, round.playerId)}</p>
          {view.mode === "vs" && <p className="text-center font-bold">for {keyName(view, round.key)}</p>}
          <p className="text-center text-sm text-stone-600">Pause the music. Were they right?</p>
          <Countdown until={round.answerEndsAt} now={now} total={view.settings.answerSeconds} tone="amber" />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="danger" className="py-4 text-lg" onClick={() => send({ t: "judge", correct: false })}>
              ✗ Wrong
            </Button>
            <Button variant="success" className="py-4 text-lg" onClick={() => send({ t: "judge", correct: true })}>
              ✓ Correct
            </Button>
          </div>
          <p className="text-center text-xs text-stone-500">Wrong answer: the music continues and they're locked out of this song.</p>
        </div>
      )}

      {round.phase === "over" && (
        <div className="space-y-3">
          <p className="text-center text-2xl font-black">
            {round.outcome === "correct" ? `Point to ${keyName(view, round.key)}!` : round.outcome === "timeout" ? "Nobody got it" : "Round ended"}
          </p>
          {deck ? (
            <Button className="w-full py-5 text-xl" onClick={() => send({ t: "next" })}>
              Next song
            </Button>
          ) : (
            <Button className="w-full py-5 text-xl" onClick={() => send({ t: "start" })}>
              Start next round
            </Button>
          )}
        </div>
      )}

      {track && round.phase !== "over" && (
        <label className="flex items-center justify-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={view.revealed} onChange={(e) => send({ t: "reveal", revealed: e.target.checked })} />
          Show the song to everyone
        </label>
      )}
    </section>
  );
}
