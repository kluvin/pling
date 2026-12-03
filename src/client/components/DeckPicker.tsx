import { useState } from "react";
import { BUILTIN_DECKS } from "../../shared/decks";
import type { ClientMessage, Track } from "../../shared/game";
import { parsePastedTracks, parseSpotifyExport, type ImportedPlaylist } from "../../shared/spotify";
import type { RoomView } from "../../shared/view";
import { Button, Modal } from "./ui";

type Tab = "decks" | "paste" | "export";

export function DeckPicker({ view, send, onClose }: { view: RoomView; send: (m: ClientMessage) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("decks");
  const [pasted, setPasted] = useState("");
  const [deckName, setDeckName] = useState("My deck");
  const [imported, setImported] = useState<ImportedPlaylist[] | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const choose = (msg: ClientMessage) => {
    send(msg);
    onClose();
  };
  const useTracks = (name: string, tracks: Track[]) => choose({ t: "customDeck", name, tracks });
  const pastedTracks = parsePastedTracks(pasted);

  async function readExport(files: FileList | null) {
    setImportError(null);
    if (!files?.length) return;
    const playlists: ImportedPlaylist[] = [];
    for (const file of Array.from(files)) {
      try {
        playlists.push(...parseSpotifyExport(JSON.parse(await file.text())));
      } catch {
        // Not JSON, or not a file we understand: skip it.
      }
    }
    if (playlists.length === 0) setImportError("No playlists found. Pick Playlist1.json or YourLibrary.json from the export.");
    setImported(playlists);
  }

  const tabClass = (t: Tab) => `flex-1 rounded-lg py-2 text-sm ${tab === t ? "bg-white shadow-sm" : "text-stone-500"}`;

  return (
    <Modal title="Choose music" onClose={onClose}>
      <div className="mb-4 flex gap-1 rounded-xl bg-stone-200 p-1">
        <button className={tabClass("decks")} onClick={() => setTab("decks")}>
          Decks
        </button>
        <button className={tabClass("paste")} onClick={() => setTab("paste")}>
          Paste songs
        </button>
        <button className={tabClass("export")} onClick={() => setTab("export")}>
          Spotify export
        </button>
      </div>

      {tab === "decks" && (
        <div className="space-y-2">
          {BUILTIN_DECKS.map((d) => (
            <button
              key={d.id}
              className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left ring-1 ${view.deck?.id === d.id ? "bg-ink text-white ring-ink" : "bg-white ring-stone-200 hover:bg-stone-50"}`}
              onClick={() => choose({ t: "deck", id: d.id })}
            >
              <span>{d.name}</span>
              <span className="text-sm opacity-60">{d.tracks.length} songs</span>
            </button>
          ))}
          <button
            className={`w-full rounded-xl px-4 py-3 text-left ring-1 ${!view.deck ? "bg-ink text-white ring-ink" : "bg-white ring-stone-200 hover:bg-stone-50"}`}
            onClick={() => choose({ t: "ownMusic" })}
          >
            <span className="block">Own music</span>
            <span className="block text-sm font-medium opacity-60">Play anything from any app. Pling only does buzzers and scores.</span>
          </button>
          {view.deck?.id === "custom" && <p className="pt-2 text-center text-sm text-stone-500">Playing your deck “{view.deck.name}”.</p>}
        </div>
      )}

      {tab === "paste" && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-stone-600">
            One song per line: a Spotify track link (Share → Copy song link), optionally followed by “Artist - Title”, or just
            “Artist - Title”.
          </p>
          <textarea
            className="h-40 w-full rounded-xl bg-white p-3 font-mono text-xs ring-1 ring-stone-300"
            placeholder={"https://open.spotify.com/track/… | a-ha - Take On Me\nABBA - Dancing Queen"}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <input
            className="w-full rounded-xl bg-white px-3 py-2 ring-1 ring-stone-300"
            value={deckName}
            onChange={(e) => setDeckName(e.target.value)}
            aria-label="Deck name"
          />
          <Button className="w-full" disabled={pastedTracks.length === 0} onClick={() => useTracks(deckName, pastedTracks)}>
            Use {pastedTracks.length} songs
          </Button>
        </div>
      )}

      {tab === "export" && (
        <div className="space-y-3 text-sm font-medium text-stone-600">
          <p>
            Request your data in Spotify's <b>Account → Privacy settings → Download your data</b> (“Account data”). When the
            email arrives, unzip it and pick <code>Playlist1.json</code> and/or <code>YourLibrary.json</code> here. The files
            are read on this device; only the song list is sent to the room.
          </p>
          <input type="file" accept=".json,application/json" multiple onChange={(e) => readExport(e.target.files)} />
          {importError && <p className="text-red-600">{importError}</p>}
          {imported && imported.length > 0 && (
            <div className="space-y-2">
              {imported.map((p, i) => (
                <button
                  key={`${p.name}-${i}`}
                  className="flex w-full items-center justify-between rounded-xl bg-white px-4 py-3 text-left text-ink ring-1 ring-stone-200 hover:bg-stone-50"
                  onClick={() => useTracks(p.name, p.tracks)}
                >
                  <span>{p.name}</span>
                  <span className="text-sm opacity-60">{p.tracks.length} songs</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
