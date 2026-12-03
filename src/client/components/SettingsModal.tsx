import { useEffect, useRef, useState } from "react";
import { LIMITS, type ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { saveName } from "../identity";
import { Button, Modal } from "./ui";
import { m } from "../i18n";
import { LanguagePicker } from "./LanguagePicker";
import { FullscreenButton } from "./FullscreenButton";

export function SettingsModal({ view, send, onClose }: { view: RoomView; send: (m: ClientMessage) => void; onClose: () => void }) {
  const me = view.players.find((p) => p.id === view.you);
  const isHost = view.hostId === view.you;
  const [name, setName] = useState(me?.name ?? "");
  const others = view.players.filter((p) => p.id !== view.you && p.online);

  return (
    <Modal title={m.settings()} onClose={onClose}>
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-sm text-stone-600">{m.language()}</p>
          <LanguagePicker />
        </div>
        <div className="space-y-2">
          <p className="text-sm text-stone-600">{m.fullscreen_setting()}</p>
          <FullscreenButton className="w-full" />
        </div>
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
            {m.your_name()}
          </label>
          <div className="flex gap-2">
            <input
              id="name"
              className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2 ring-1 ring-stone-300"
              maxLength={LIMITS.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit">{m.save()}</Button>
          </div>
        </form>

        {view.mode === "vs" && !isHost && (
          <div className="space-y-2">
            <p className="text-sm text-stone-600">{m.your_team()}</p>
            <div className="grid grid-cols-3 gap-2">
              {(["red", "blue", "shared"] as const).map((seat) => (
                <Button key={seat} variant={me?.seat === seat ? "primary" : "secondary"} onClick={() => send({ t: "seat", seat })}>
                  {seat === "shared" ? m.shared() : seat === "red" ? m.red() : m.blue()}
                </Button>
              ))}
            </div>
          </div>
        )}

        {isHost && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <NumberSetting
                label={m.seconds_to_guess()}
                value={view.settings.roundSeconds}
                range={LIMITS.roundSeconds}
                onChange={(roundSeconds) => send({ t: "settings", roundSeconds })}
              />
              <NumberSetting
                label={m.seconds_to_answer()}
                value={view.settings.answerSeconds}
                range={LIMITS.answerSeconds}
                onChange={(answerSeconds) => send({ t: "settings", answerSeconds })}
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm text-stone-600">{m.game_mode()}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={view.mode === "vs" ? "primary" : "secondary"} onClick={() => send({ t: "mode", mode: "vs" })}>
                  {m.mode_vs()}
                </Button>
                <Button variant={view.mode === "ffa" ? "primary" : "secondary"} onClick={() => send({ t: "mode", mode: "ffa" })}>
                  {m.mode_ffa()}
                </Button>
              </div>
            </div>

            {others.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-stone-600">{m.hand_over()}</p>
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
                if (confirm(m.reset_confirm())) send({ t: "resetScores" });
              }}
            >
              {m.reset_scores()}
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
  // Count taps locally so quick taps add up. Echoes of earlier taps arrive
  // while you're still tapping, so only take the server's value once you pause.
  const [current, setCurrent] = useState(value);
  const lastTap = useRef(0);
  useEffect(() => {
    const wait = lastTap.current + 1000 - Date.now();
    if (wait <= 0) return setCurrent(value);
    const timer = setTimeout(() => setCurrent(value), wait);
    return () => clearTimeout(timer);
  }, [value]);
  const step = (d: number) => {
    const next = Math.min(range[1], Math.max(range[0], current + d));
    lastTap.current = Date.now();
    setCurrent(next);
    onChange(next);
  };
  return (
    <div className="space-y-1">
      <p className="text-sm text-stone-600">{label}</p>
      <div className="flex items-center justify-between rounded-xl bg-white p-1 ring-1 ring-stone-300">
        <button aria-label={m.less({ label })} className="h-9 w-9 rounded-lg hover:bg-stone-100" onClick={() => step(-5)}>
          −
        </button>
        <span className="tabular-nums">{current}</span>
        <button aria-label={m.more({ label })} className="h-9 w-9 rounded-lg hover:bg-stone-100" onClick={() => step(5)}>
          +
        </button>
      </div>
    </div>
  );
}
