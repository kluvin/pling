import { useState } from "react";
import type { Mode } from "../shared/game";
import { isValidRoomCode, normalizeRoomCode, randomRoomCode } from "../shared/names";
import { navigate } from "./App";
import { Button, Modal } from "./components/ui";

export function Home() {
  const [code, setCode] = useState("");
  const [showRules, setShowRules] = useState(false);
  const create = (mode: Mode) => navigate(`/r/${randomRoomCode()}?mode=${mode}`);
  const normalized = normalizeRoomCode(code);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-5 py-10">
      <header className="space-y-2 text-center">
        <img src="/logo.svg" alt="" className="mx-auto h-16 w-16" />
        <h1 className="text-5xl font-black tracking-tight">Pling</h1>
        <p className="text-stone-500">A music buzzer game for the living room.</p>
      </header>

      <section className="space-y-3">
        <Button className="w-full py-4 text-base" onClick={() => create("vs")}>
          New game · Red vs Blue
        </Button>
        <Button variant="secondary" className="w-full py-4 text-base" onClick={() => create("ffa")}>
          New game · Free-for-all
        </Button>
      </section>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (isValidRoomCode(normalized)) navigate(`/r/${normalized}`);
        }}
      >
        <label className="block text-sm text-stone-600" htmlFor="room-code">
          Or join a room
        </label>
        <div className="flex gap-2">
          <input
            id="room-code"
            className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 uppercase tracking-widest ring-1 ring-stone-300 outline-none focus:ring-2 focus:ring-ink"
            placeholder="ROOM CODE"
            autoCapitalize="characters"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={!isValidRoomCode(normalized)}>
            Join
          </Button>
        </div>
      </form>

      <Button variant="ghost" className="mx-auto" onClick={() => setShowRules(true)}>
        How to play
      </Button>

      {showRules && (
        <Modal title="How to play" onClose={() => setShowRules(false)}>
          <div className="space-y-4 text-sm font-medium text-stone-700">
            <ol className="list-decimal space-y-2 pl-5">
              <li>One person creates a room and becomes the host. Everyone else joins with the room code or QR code.</li>
              <li>
                The host taps <b>Play in Spotify</b>. The song opens in the host's own Spotify app, so connect that phone
                to a speaker.
              </li>
              <li>Everyone else uses their phone as a buzzer. First to hit PLING gets to answer, and the bell rings.</li>
              <li>The host pauses the music and judges the answer. A wrong answer locks you out for the rest of that song.</li>
            </ol>
            <h3 className="font-bold text-ink">Red vs Blue</h3>
            <p>Two teams. Pick a team on your phone, or put one phone in the middle as a shared buzzer with a button per team.</p>
            <h3 className="font-bold text-ink">Free-for-all</h3>
            <p>Everyone plays for themselves.</p>
            <p className="text-stone-500">
              Prefer another music app? Choose <b>Own music</b> as the deck and play anything; Pling just handles buzzing and
              scores.
            </p>
          </div>
        </Modal>
      )}
    </main>
  );
}
