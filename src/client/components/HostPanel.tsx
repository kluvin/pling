import type { ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { blendOptions } from "../blendOptions";
import { keyName, playerName } from "../format";
import { linkKind } from "../spotifyLinks";
import { Countdown } from "./Countdown";
import { TrackCard } from "./TrackCard";
import { Button } from "./ui";
import { m } from "../i18n";

const PLAY_LINK =
  "block w-full rounded-2xl bg-[#1DB954] px-6 py-5 text-center text-xl font-black text-black shadow-md transition hover:brightness-105 active:scale-[0.99]";

export function HostPanel({ view, now, send }: { view: RoomView; now: number; send: (m: ClientMessage) => void }) {
  const { round, track, deck, spotifyLink } = view;
  const ownMusic = !deck;
  const linkInfo = spotifyLink && linkKind(spotifyLink.kind);

  return (
    <section className="space-y-4" aria-label={m.host_controls()}>
      <p className="text-center text-sm text-stone-500">
        {m.song_of({ number: view.roundNo, name: deck ? deck.name : linkInfo ? linkInfo.name : m.own_music() })}
      </p>

      {spotifyLink && linkInfo && (round.phase === "idle" || round.phase === "over") && (
        <a className={PLAY_LINK} href={spotifyLink.url} target="_blank" rel="noreferrer">
          {linkInfo.open}
        </a>
      )}

      {view.blendOutdated && (round.phase === "idle" || round.phase === "over") && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm ring-1 ring-emerald-200">
          <span>{m.blend_outdated()}</span>
          <Button variant="success" onClick={() => send({ t: "blend", ...blendOptions() })}>
            {m.rebuild()}
          </Button>
        </div>
      )}

      {track && <TrackCard track={track} label={m.only_you_see()} />}

      {round.phase === "idle" && (
        <div className="space-y-3">
          {ownMusic || !track?.url ? (
            <>
              <p className="text-center text-sm text-stone-600">
                {linkInfo ? linkInfo.hostTip : m.start_any_app()}
              </p>
              <Button className="w-full py-5 text-xl" onClick={() => send({ t: "start" })}>
                {m.start_round()}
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
                {m.play_in_spotify()}
              </a>
              <p className="text-center text-xs text-stone-500">
                {m.play_hint()}
              </p>
            </>
          )}
          {deck && (
            <Button variant="ghost" className="w-full" onClick={() => send({ t: "next" })}>
              {m.skip_song()}
            </Button>
          )}
        </div>
      )}

      {round.phase === "playing" && (
        <div className="space-y-3">
          <p className="text-center text-2xl font-black">{m.listening()}</p>
          <Countdown until={round.endsAt} now={now} total={view.settings.roundSeconds} />
          {round.lockedOut.length > 0 && (
            <p className="text-center text-sm text-stone-500">
              {m.locked_out_list({ names: round.lockedOut.map((k) => keyName(view, k)).join(", ") })}
            </p>
          )}
          <div className="flex gap-2">
            {track?.url && (
              <a className="flex-1 rounded-xl bg-white px-4 py-2.5 text-center text-sm ring-1 ring-stone-300" href={track.url} target="_blank" rel="noreferrer">
                {m.open_spotify_again()}
              </a>
            )}
            <Button variant="secondary" className="flex-1" onClick={() => send({ t: "skip" })}>
              {m.end_round()}
            </Button>
          </div>
        </div>
      )}

      {round.phase === "buzzed" && (
        <div className="space-y-3 rounded-2xl bg-amber-100 p-4">
          <p className="animate-ring text-center text-2xl font-black">🔔 {playerName(view, round.playerId)}</p>
          {view.mode === "vs" && <p className="text-center font-bold">{m.for_team({ team: keyName(view, round.key) })}</p>}
          <p className="text-center text-sm text-stone-600">{m.pause_judge()}</p>
          <Countdown until={round.answerEndsAt} now={now} total={view.settings.answerSeconds} tone="amber" />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="danger" className="py-4 text-lg" onClick={() => send({ t: "judge", correct: false })}>
              {m.wrong()}
            </Button>
            <Button variant="success" className="py-4 text-lg" onClick={() => send({ t: "judge", correct: true })}>
              {m.correct()}
            </Button>
          </div>
          <p className="text-center text-xs text-stone-500">{m.wrong_hint()}</p>
        </div>
      )}

      {round.phase === "over" && (
        <div className="space-y-3">
          <p className="text-center text-2xl font-black">
            {round.outcome === "correct"
              ? m.point_to({ name: keyName(view, round.key) })
              : round.outcome === "timeout"
                ? m.nobody_got_it()
                : m.round_ended()}
          </p>
          {deck ? (
            <Button className="w-full py-5 text-xl" onClick={() => send({ t: "next" })}>
              {m.next_song()}
            </Button>
          ) : (
            <Button className="w-full py-5 text-xl" onClick={() => send({ t: "start" })}>
              {m.start_next_round()}
            </Button>
          )}
        </div>
      )}

      {track && round.phase !== "over" && (
        <label className="flex items-center justify-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={view.revealed} onChange={(e) => send({ t: "reveal", revealed: e.target.checked })} />
          {m.show_song()}
        </label>
      )}
    </section>
  );
}
