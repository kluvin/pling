import type { ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { m } from "../i18n";

const TEAM_TILE = {
  red: "bg-gradient-to-b from-red-500 to-red-600",
  blue: "bg-gradient-to-b from-blue-500 to-blue-600",
} as const;

function Adjust({ onAdjust, label }: { onAdjust: (delta: 1 | -1) => void; label: string }) {
  return (
    <div className="flex gap-1">
      <button aria-label={m.take_point({ name: label })} className="h-8 w-8 rounded-lg bg-black/10 font-bold hover:bg-black/20" onClick={() => onAdjust(-1)}>
        −
      </button>
      <button aria-label={m.give_point({ name: label })} className="h-8 w-8 rounded-lg bg-black/10 font-bold hover:bg-black/20" onClick={() => onAdjust(1)}>
        +
      </button>
    </div>
  );
}

export function Scoreboard({ view, send, highlight }: { view: RoomView; send: (m: ClientMessage) => void; highlight?: string }) {
  const isHost = view.hostId === view.you;
  const adjust = (key: string) => (delta: 1 | -1) => send({ t: "score", key, delta });

  if (view.mode === "vs") {
    return (
      <div className="grid grid-cols-2 gap-3">
        {(["red", "blue"] as const).map((team) => {
          const members = view.players.filter((p) => p.seat === team && p.id !== view.hostId);
          return (
            <div
              key={team}
              className={`rounded-2xl p-3 text-white ${TEAM_TILE[team]} ${highlight === team ? "ring-4 ring-amber-400" : ""}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm uppercase tracking-wider opacity-80">{team === "red" ? m.red() : m.blue()}</span>
                {isHost && <Adjust onAdjust={adjust(team)} label={team === "red" ? m.red() : m.blue()} />}
              </div>
              <p className="text-5xl font-black tabular-nums" data-testid={`score-${team}`}>
                {view.scores[team] ?? 0}
              </p>
              <p className="truncate text-xs opacity-80">{members.map((m) => m.name).join(", ") || m.no_players_yet()}</p>
            </div>
          );
        })}
      </div>
    );
  }

  const ranked = view.players
    .filter((p) => p.id !== view.hostId)
    .sort((a, b) => (view.scores[b.id] ?? 0) - (view.scores[a.id] ?? 0));
  return (
    <ul className="space-y-2">
      {ranked.length === 0 && <li className="text-center text-sm text-stone-500">{m.waiting_players()}</li>}
      {ranked.map((p) => (
        <li
          key={p.id}
          className={`flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200 ${highlight === p.id ? "ring-4 ring-amber-400" : ""} ${p.online ? "" : "opacity-50"}`}
        >
          <span className={p.id === view.you ? "font-black" : ""}>{p.name}</span>
          <span className="flex items-center gap-3">
            {isHost && <Adjust onAdjust={adjust(p.id)} label={p.name} />}
            <span className="w-8 text-right text-xl font-black tabular-nums" data-testid={`score-${p.id}`}>
              {view.scores[p.id] ?? 0}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
