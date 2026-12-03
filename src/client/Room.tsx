import { useState } from "react";
import type { Mode } from "../shared/game";
import { navigate } from "./App";
import { ContributeModal } from "./components/ContributeModal";
import { DeckPicker } from "./components/DeckPicker";
import { HostPanel } from "./components/HostPanel";
import { PlayerPanel, TeamPicker } from "./components/PlayerPanel";
import { Scoreboard } from "./components/Scoreboard";
import { SettingsModal } from "./components/SettingsModal";
import { ShareModal } from "./components/ShareModal";
import { Button } from "./components/ui";
import { useNow, useRoom } from "./useRoom";
import { m } from "./i18n";

type Dialog = "share" | "deck" | "settings" | "contribute" | null;

export function Room({ code, mode }: { code: string; mode: Mode | null }) {
  const { view, connected, error, lastBuzz, clockOffset, send } = useRoom(code, mode);
  const [dialog, setDialog] = useState<Dialog>(null);
  const ticking = view?.round.phase === "playing" || view?.round.phase === "buzzed";
  const now = useNow(ticking, clockOffset);

  if (!view) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-4">
          <p className="text-stone-500">{error ?? m.joining()}</p>
          {error && <Button onClick={() => navigate("/")}>{m.back_home()}</Button>}
        </div>
      </main>
    );
  }

  const me = view.players.find((p) => p.id === view.you);
  const isHost = view.hostId === view.you;
  const host = view.players.find((p) => p.id === view.hostId);
  const buzzedKey = view.round.phase === "buzzed" ? view.round.key : undefined;
  const flash = lastBuzz && Date.now() - lastBuzz.at < 600;

  return (
    <main
      className={`mx-auto flex min-h-dvh max-w-lg flex-col gap-5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] transition-colors ${flash ? "bg-amber-100" : ""}`}
    >
      <header className="flex items-center justify-between gap-2">
        {/* min-w-0 + truncate: a long room code must never push the page wider than the phone. */}
        <button className="min-w-0 text-left" onClick={() => setDialog("share")} aria-label={m.invite_players()}>
          <span className="block text-xs uppercase tracking-wider text-stone-400">{m.room()}</span>
          <span className="block truncate text-lg font-black tracking-widest" data-testid="room-code">
            {view.code}
          </span>
        </button>
        <div className="flex shrink-0">
          <Button variant="ghost" className="px-2.5! whitespace-nowrap" onClick={() => setDialog("share")}>
            {m.invite()}
          </Button>
          <Button variant="ghost" className="px-2.5! whitespace-nowrap" onClick={() => setDialog(isHost ? "deck" : "contribute")}>
            {m.music()}
          </Button>
          <Button variant="ghost" className="px-2.5! whitespace-nowrap" onClick={() => setDialog("settings")}>
            {m.settings()}
          </Button>
        </div>
      </header>

      <p className="-mt-3 text-sm text-stone-500">
        {isHost ? m.you_are_host() : m.host_is({ name: host?.name ?? m.nobody() })} · {m.you_are()} <b className="text-ink">{me?.name}</b>
        {" · "}
        {m.here_count({ count: view.players.filter((p) => p.online).length })}
      </p>

      {!connected && <p className="rounded-xl bg-stone-200 px-3 py-2 text-center text-sm">{m.reconnecting()}</p>}

      {!isHost && !view.hostOnline && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-100 px-3 py-2 text-sm">
          <span>{m.host_left()}</span>
          <Button onClick={() => send({ t: "claimHost" })}>{m.host_now()}</Button>
        </div>
      )}

      <div className="flex-1">
        {isHost ? (
          <HostPanel view={view} now={now} send={send} />
        ) : view.mode === "vs" && !me?.seat ? (
          <TeamPicker send={send} />
        ) : (
          <PlayerPanel view={view} now={now} send={send} onAddMusic={() => setDialog("contribute")} />
        )}
      </div>

      <Scoreboard view={view} send={send} highlight={buzzedKey} />

      {error && (
        <div role="alert" className="fixed inset-x-4 bottom-6 mx-auto max-w-md rounded-xl bg-ink px-4 py-3 text-center text-sm text-white shadow-lg">
          {error}
        </div>
      )}

      {dialog === "share" && <ShareModal code={view.code} spotifyLink={view.spotifyLink} onClose={() => setDialog(null)} />}
      {dialog === "deck" && (
        <DeckPicker view={view} send={send} onClose={() => setDialog(null)} onAddMusic={() => setDialog("contribute")} />
      )}
      {dialog === "contribute" && <ContributeModal view={view} send={send} onClose={() => setDialog(null)} />}
      {dialog === "settings" && <SettingsModal view={view} send={send} onClose={() => setDialog(null)} />}
    </main>
  );
}
