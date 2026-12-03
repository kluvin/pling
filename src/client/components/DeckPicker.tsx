import { useState } from "react";
import { BUILTIN_DECKS } from "../../shared/decks";
import { BLEND_SIZES, type ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { blendOptions, saveBlendOptions } from "../blendOptions";
import { ImportPanel } from "./ImportPanel";
import { Button, Modal } from "./ui";

type Tab = "decks" | "blend" | "import";

export function DeckPicker({
  view,
  send,
  onClose,
  onAddMusic,
}: {
  view: RoomView;
  send: (m: ClientMessage) => void;
  onClose: () => void;
  onAddMusic: () => void;
}) {
  const [tab, setTab] = useState<Tab>(view.contributions.length > 0 ? "blend" : "decks");
  const choose = (msg: ClientMessage) => {
    send(msg);
    onClose();
  };
  const tabClass = (t: Tab) => `flex-1 rounded-lg py-2 text-sm ${tab === t ? "bg-white shadow-sm" : "text-stone-500"}`;
  const option = (active: boolean) =>
    `flex w-full items-center justify-between rounded-xl px-4 py-3 text-left ring-1 ${active ? "bg-ink text-white ring-ink" : "bg-white ring-stone-200 hover:bg-stone-50"}`;

  return (
    <Modal title="Choose music" onClose={onClose}>
      <div className="mb-4 flex gap-1 rounded-xl bg-stone-200 p-1">
        <button className={tabClass("decks")} onClick={() => setTab("decks")}>
          Decks
        </button>
        <button className={tabClass("blend")} onClick={() => setTab("blend")}>
          Blend{view.contributions.length > 0 ? ` (${view.contributions.length})` : ""}
        </button>
        <button className={tabClass("import")} onClick={() => setTab("import")}>
          Import
        </button>
      </div>

      {tab === "decks" && (
        <div className="space-y-2">
          {BUILTIN_DECKS.map((d) => (
            <button key={d.id} className={option(view.deck?.id === d.id)} onClick={() => choose({ t: "deck", id: d.id })}>
              <span>{d.name}</span>
              <span className="text-sm opacity-60">{d.tracks.length} songs</span>
            </button>
          ))}
          <button className={option(!view.deck)} onClick={() => choose({ t: "ownMusic" })}>
            <span>
              <span className="block">Own music</span>
              <span className="block text-sm font-medium opacity-60">Play anything from any app. Pling only does buzzers and scores.</span>
            </span>
          </button>
          {view.deck && !BUILTIN_DECKS.some((d) => d.id === view.deck?.id) && (
            <p className="pt-2 text-center text-sm text-stone-500">Now playing “{view.deck.name}”.</p>
          )}
        </div>
      )}

      {tab === "blend" && <BlendTab view={view} onBuild={(msg) => choose(msg)} onAddMusic={onAddMusic} />}

      {tab === "import" && (
        <ImportPanel actionLabel={(n) => `Play these ${n} songs`} onPick={(name, tracks) => choose({ t: "customDeck", name, tracks })} />
      )}
    </Modal>
  );
}

function BlendTab({ view, onBuild, onAddMusic }: { view: RoomView; onBuild: (m: ClientMessage) => void; onAddMusic: () => void }) {
  const [options, setOptions] = useState(blendOptions);
  const update = (next: typeof options) => {
    setOptions(next);
    saveBlendOptions(next);
  };
  const { shared, total } = view.blendStats;
  const mine = view.contributions.some((c) => c.playerId === view.you);
  const canBuild = view.contributions.length > 0 && (!options.commonOnly || shared > 0);

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-stone-600">
        Everyone adds a playlist from their own phone (<b>Add music</b> at the top). The blend takes songs several of you have
        first, then an equal share from each list.
      </p>

      {view.contributions.length === 0 ? (
        <p className="rounded-xl bg-stone-100 px-4 py-6 text-center text-stone-500">Nobody has added music yet.</p>
      ) : (
        <ul className="space-y-1">
          {view.contributions.map((c) => (
            <li key={c.playerId} className="flex justify-between rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-stone-200">
              <span>
                {c.playerName} · <span className="text-stone-500">{c.playlist}</span>
              </span>
              <span className="text-stone-500">{c.size}</span>
            </li>
          ))}
        </ul>
      )}
      {view.contributions.length > 1 && (
        <p className="text-center text-sm text-stone-600">
          {shared} of {total} songs are on more than one list
        </p>
      )}

      <div className="space-y-2">
        <p className="text-sm text-stone-600">How many songs</p>
        <div className="grid grid-cols-4 gap-2">
          {BLEND_SIZES.map((size) => (
            <Button key={size} variant={options.size === size ? "primary" : "secondary"} onClick={() => update({ ...options, size })}>
              {size}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={options.commonOnly} onChange={(e) => update({ ...options, commonOnly: e.target.checked })} />
          Only songs that are on more than one list
        </label>
      </div>

      <div className="flex gap-2">
        {!mine && (
          <Button variant="secondary" className="flex-1" onClick={onAddMusic}>
            Add my music
          </Button>
        )}
        <Button className="flex-1" disabled={!canBuild} onClick={() => onBuild({ t: "blend", ...options })}>
          Play the blend
        </Button>
      </div>
    </div>
  );
}
