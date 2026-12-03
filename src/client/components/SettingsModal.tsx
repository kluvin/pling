import { useState } from "react";
import { LIMITS, type ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { saveName } from "../identity";
import { Button, Modal } from "./ui";

export function SettingsModal({ view, send, onClose }: { view: RoomView; send: (m: ClientMessage) => void; onClose: () => void }) {
  const me = view.players.find((p) => p.id === view.you);
  const isHost = view.hostId === view.you;
  const [name, setName] = useState(me?.name ?? "");
  const others = view.players.filter((p) => p.id !== view.you && p.online);

  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="space-y-6">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            saveName(name.trim());
            send({ t: "rename", name });
            onClose();
          }}
        >
          <label className="block text-sm text-stone-600" htmlFor="name">
            Your name
          </label>
          <div className="flex gap-2">
            <input
              id="name"
              className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2 ring-1 ring-stone-300"
              maxLength={LIMITS.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit">Save</Button>
          </div>
        </form>

        {view.mode === "vs" && !isHost && (
          <div className="space-y-2">
            <p className="text-sm text-stone-600">Your team</p>
            <div className="grid grid-cols-3 gap-2">
              {(["red", "blue", "shared"] as const).map((seat) => (
                <Button key={seat} variant={me?.seat === seat ? "primary" : "secondary"} onClick={() => send({ t: "seat", seat })}>
                  {seat === "shared" ? "Shared" : seat === "red" ? "Red" : "Blue"}
                </Button>
              ))}
            </div>
          </div>
        )}

        {isHost && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <NumberSetting
                label="Seconds to guess"
                value={view.settings.roundSeconds}
                range={LIMITS.roundSeconds}
                onChange={(roundSeconds) => send({ t: "settings", roundSeconds })}
              />
              <NumberSetting
                label="Seconds to answer"
                value={view.settings.answerSeconds}
                range={LIMITS.answerSeconds}
                onChange={(answerSeconds) => send({ t: "settings", answerSeconds })}
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm text-stone-600">Game mode (resets scores)</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={view.mode === "vs" ? "primary" : "secondary"} onClick={() => send({ t: "mode", mode: "vs" })}>
                  Red vs Blue
                </Button>
                <Button variant={view.mode === "ffa" ? "primary" : "secondary"} onClick={() => send({ t: "mode", mode: "ffa" })}>
                  Free-for-all
                </Button>
              </div>
            </div>

            {others.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-stone-600">Hand over hosting</p>
                <div className="flex flex-wrap gap-2">
                  {others.map((p) => (
                    <Button key={p.id} variant="secondary" onClick={() => send({ t: "makeHost", playerId: p.id })}>
                      {p.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <Button
              variant="danger"
              className="w-full"
              onClick={() => {
                if (confirm("Reset all scores to 0?")) send({ t: "resetScores" });
              }}
            >
              Reset scores
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

function NumberSetting({
  label,
  value,
  range,
  onChange,
}: {
  label: string;
  value: number;
  range: readonly [number, number];
  onChange: (v: number) => void;
}) {
  const step = (d: number) => onChange(Math.min(range[1], Math.max(range[0], value + d)));
  return (
    <div className="space-y-1">
      <p className="text-sm text-stone-600">{label}</p>
      <div className="flex items-center justify-between rounded-xl bg-white p-1 ring-1 ring-stone-300">
        <button aria-label={`Fewer ${label.toLowerCase()}`} className="h-9 w-9 rounded-lg hover:bg-stone-100" onClick={() => step(-5)}>
          −
        </button>
        <span className="tabular-nums">{value}</span>
        <button aria-label={`More ${label.toLowerCase()}`} className="h-9 w-9 rounded-lg hover:bg-stone-100" onClick={() => step(5)}>
          +
        </button>
      </div>
    </div>
  );
}
