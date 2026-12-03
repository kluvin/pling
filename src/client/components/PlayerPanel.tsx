import type { ClientMessage, Team } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { keyName, playerName } from "../format";
import { LINK_KINDS } from "../spotifyLinks";
import { Countdown } from "./Countdown";
import { TrackCard } from "./TrackCard";
import { Button, PushButton } from "./ui";

function buzz(send: (m: ClientMessage) => void, team?: Team) {
  navigator.vibrate?.(40);
  send({ t: "buzz", ...(team ? { team } : {}) });
}

export function TeamPicker({ send }: { send: (m: ClientMessage) => void }) {
  return (
    <section className="space-y-3 text-center" aria-label="Pick a team">
      <p className="text-lg font-bold">Which team are you on?</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="rounded-2xl bg-red-600 py-6 text-xl font-black text-white" onClick={() => send({ t: "seat", seat: "red" })}>
          Red
        </button>
        <button className="rounded-2xl bg-blue-600 py-6 text-xl font-black text-white" onClick={() => send({ t: "seat", seat: "blue" })}>
          Blue
        </button>
      </div>
      <Button variant="secondary" className="w-full" onClick={() => send({ t: "seat", seat: "shared" })}>
        Shared buzzer for both teams
      </Button>
    </section>
  );
}

export function PlayerPanel({
  view,
  now,
  send,
  onAddMusic,
}: {
  view: RoomView;
  now: number;
  send: (m: ClientMessage) => void;
  onAddMusic: () => void;
}) {
  const me = view.players.find((p) => p.id === view.you);
  const { round } = view;
  const myKey = view.mode === "ffa" ? view.you : me?.seat;
  const lockedOut = (key: string | null | undefined) => round.phase === "playing" && !!key && round.lockedOut.includes(key);
  const canBuzz = (key: string | null | undefined) => round.phase === "playing" && !lockedOut(key);

  let status: string;
  if (round.phase === "idle") status = "Waiting for the host to start the song…";
  else if (round.phase === "playing") status = lockedOut(myKey) ? "Locked out for this song" : "Know it? Hit PLING!";
  else if (round.phase === "buzzed")
    status = round.playerId === view.you ? "Your answer!" : `${playerName(view, round.playerId)}${view.mode === "vs" ? ` (${keyName(view, round.key)})` : ""} buzzed`;
  else if (round.outcome === "correct") status = round.key === myKey ? "You scored! 🎉" : `Point to ${keyName(view, round.key)}`;
  else status = round.outcome === "timeout" ? "Nobody got it" : "Round over";

  return (
    <section className="flex flex-col items-center gap-5" aria-label="Buzzer">
      <p className="min-h-8 text-center text-2xl font-black" aria-live="polite">
        {status}
      </p>

      {me?.seat === "shared" && view.mode === "vs" ? (
        <div className="flex gap-6">
          <PushButton color="red" size="md" label="Pling for Red" disabled={!canBuzz("red")} onPress={() => buzz(send, "red")}>
            RED
          </PushButton>
          <PushButton color="blue" size="md" label="Pling for Blue" disabled={!canBuzz("blue")} onPress={() => buzz(send, "blue")}>
            BLUE
          </PushButton>
        </div>
      ) : (
        <PushButton
          color={me?.seat === "blue" ? "blue" : "red"}
          label="Pling"
          disabled={!canBuzz(myKey)}
          onPress={() => buzz(send)}
        >
          PLING
        </PushButton>
      )}

      <div className="w-full max-w-sm">
        {round.phase === "playing" && <Countdown until={round.endsAt} now={now} total={view.settings.roundSeconds} />}
        {round.phase === "buzzed" && (
          <Countdown until={round.answerEndsAt} now={now} total={view.settings.answerSeconds} tone="amber" />
        )}
      </div>

      {view.track && <TrackCard track={view.track} label="The song was" showLink />}

      {view.spotifyLink ? (
        <a
          className="rounded-xl bg-[#1DB954] px-5 py-3 text-center font-bold text-black shadow-sm"
          href={view.spotifyLink.url}
          target="_blank"
          rel="noreferrer"
        >
          {LINK_KINDS[view.spotifyLink.kind].join}
        </a>
      ) : round.phase === "idle" && !view.contributions.some((c) => c.playerId === view.you) && (
        <Button variant="secondary" onClick={onAddMusic}>
          Add your music to the blend
        </Button>
      )}
    </section>
  );
}
