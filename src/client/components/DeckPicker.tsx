import { useState } from "react";
import { BUILTIN_DECKS } from "../../shared/decks";
import { BLEND_SIZES, SPOTIFY_LINK_KINDS, type ClientMessage, type SpotifyLinkKind } from "../../shared/game";
import { cleanSpotifyShareUrl } from "../../shared/spotify";
import type { RoomView } from "../../shared/view";
import { blendOptions, saveBlendOptions } from "../blendOptions";
import { linkKind } from "../spotifyLinks";
import { ImportPanel } from "./ImportPanel";
import { Button, Modal } from "./ui";
import { m } from "../i18n";

type Tab = "decks" | "blend" | "spotify" | "import";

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
  const [tab, setTab] = useState<Tab>(view.spotifyLink ? "spotify" : view.contributions.length > 0 ? "blend" : "decks");
  const choose = (msg: ClientMessage) => {
    send(msg);
    onClose();
  };
  const tabClass = (t: Tab) => `flex-1 rounded-lg py-2 text-sm ${tab === t ? "bg-white shadow-sm" : "text-stone-500"}`;
  const option = (active: boolean) =>
    `flex w-full items-center justify-between rounded-xl px-4 py-3 text-left ring-1 ${active ? "bg-ink text-white ring-ink" : "bg-white ring-stone-200 hover:bg-stone-50"}`;

  return (
    <Modal title={m.choose_music()} onClose={onClose}>
      <div className="mb-4 flex gap-1 rounded-xl bg-stone-200 p-1">
        <button className={tabClass("decks")} onClick={() => setTab("decks")}>
          {m.tab_decks()}
        </button>
        <button className={tabClass("blend")} onClick={() => setTab("blend")}>
          {view.contributions.length > 0 ? m.tab_blend_n({ count: view.contributions.length }) : m.tab_blend()}
        </button>
        <button className={tabClass("spotify")} onClick={() => setTab("spotify")}>
          {m.tab_spotify()}
        </button>
        <button className={tabClass("import")} onClick={() => setTab("import")}>
          {m.tab_import()}
        </button>
      </div>

      {tab === "decks" && (
        <div className="space-y-2">
          {BUILTIN_DECKS.map((d) => (
            <button key={d.id} className={option(view.deck?.id === d.id)} onClick={() => choose({ t: "deck", id: d.id })}>
              <span>{d.name}</span>
              <span className="text-sm opacity-60">{m.n_songs({ count: d.tracks.length })}</span>
            </button>
          ))}
          <button className={option(!view.deck && !view.spotifyLink)} onClick={() => choose({ t: "ownMusic" })}>
            <span>
              <span className="block">{m.own_music()}</span>
              <span className="block text-sm font-medium opacity-60">{m.own_music_desc()}</span>
            </span>
          </button>
          {view.deck && !BUILTIN_DECKS.some((d) => d.id === view.deck?.id) && (
            <p className="pt-2 text-center text-sm text-stone-500">{m.now_playing({ name: view.deck.name })}</p>
          )}
        </div>
      )}

      {tab === "blend" && <BlendTab view={view} onBuild={(msg) => choose(msg)} onAddMusic={onAddMusic} />}

      {tab === "spotify" && <SpotifyTab view={view} onUse={(msg) => choose(msg)} />}

      {tab === "import" && (
        <ImportPanel actionLabel={(count) => m.play_these({ count })} onPick={(name, tracks) => choose({ t: "customDeck", name, tracks })} />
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
      <p className="text-sm font-medium text-stone-600">{m.blend_intro()}</p>

      {view.contributions.length === 0 ? (
        <p className="rounded-xl bg-stone-100 px-4 py-6 text-center text-stone-500">{m.nobody_added()}</p>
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
          {m.overlap({ shared, total })}
        </p>
      )}

      <div className="space-y-2">
        <p className="text-sm text-stone-600">{m.how_many()}</p>
        <div className="grid grid-cols-4 gap-2">
          {BLEND_SIZES.map((size) => (
            <Button key={size} variant={options.size === size ? "primary" : "secondary"} onClick={() => update({ ...options, size })}>
              {size}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={options.commonOnly} onChange={(e) => update({ ...options, commonOnly: e.target.checked })} />
          {m.common_only()}
        </label>
      </div>

      <div className="flex gap-2">
        {!mine && (
          <Button variant="secondary" className="flex-1" onClick={onAddMusic}>
            {m.add_my_music()}
          </Button>
        )}
        <Button className="flex-1" disabled={!canBuild} onClick={() => onBuild({ t: "blend", ...options })}>
          {m.play_blend()}
        </Button>
      </div>
    </div>
  );
}

function SpotifyTab({ view, onUse }: { view: RoomView; onUse: (m: ClientMessage) => void }) {
  const [kind, setKind] = useState<SpotifyLinkKind>(view.spotifyLink?.kind ?? "jam");
  const [text, setText] = useState(view.spotifyLink?.url ?? "");
  const url = cleanSpotifyShareUrl(text);
  const info = linkKind(kind);

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-stone-600">
        {m.spotify_intro()}
      </p>
      <div className="space-y-2" role="radiogroup" aria-label={m.kind_of_link()}>
        {SPOTIFY_LINK_KINDS.map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={kind === k}
            className={`block w-full rounded-xl px-4 py-3 text-left ring-1 ${kind === k ? "bg-ink text-white ring-ink" : "bg-white ring-stone-200 hover:bg-stone-50"}`}
            onClick={() => setKind(k)}
          >
            <span className="block">{linkKind(k).name}</span>
            <span className="block text-sm font-medium opacity-60">{linkKind(k).short}</span>
          </button>
        ))}
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-stone-600">
        {info.how.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <label className="block space-y-1">
        <span className="text-sm text-stone-600">{m.link_label({ name: info.name })}</span>
        <input
          className="w-full rounded-xl bg-white px-3 py-2.5 ring-1 ring-stone-300"
          inputMode="url"
          placeholder="https://open.spotify.com/…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {text.trim() && !url && <p className="text-sm text-red-700">{m.link_invalid()}</p>}
      <Button className="w-full" disabled={!url} onClick={() => url && onUse({ t: "spotifyLink", kind, url })}>
        {info.use}
      </Button>
    </div>
  );
}
