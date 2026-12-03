import { useState } from "react";
import type { Track } from "../../shared/game";
import { parseImportFile, parsePastedTracks, type ImportedPlaylist } from "../../shared/spotify";
import { Button } from "./ui";

type Tab = "paste" | "file";

/** Paste or pick a file; calls `onPick` with one list of songs. Nothing leaves the device until then. */
export function ImportPanel({ actionLabel, onPick }: { actionLabel: (count: number) => string; onPick: (name: string, tracks: Track[]) => void }) {
  const [tab, setTab] = useState<Tab>("paste");
  const [pasted, setPasted] = useState("");
  const [name, setName] = useState("");
  const [lists, setLists] = useState<ImportedPlaylist[] | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const pastedTracks = parsePastedTracks(pasted);

  async function readFiles(files: FileList | null) {
    setFileError(null);
    if (!files?.length) return;
    const found: ImportedPlaylist[] = [];
    for (const file of Array.from(files)) found.push(...parseImportFile(file.name, await file.text()));
    setLists(found);
    if (found.length === 0) setFileError("Couldn't find any songs in that file.");
  }

  const tabClass = (t: Tab) => `flex-1 rounded-lg py-1.5 text-sm ${tab === t ? "bg-white shadow-sm" : "text-stone-500"}`;

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-xl bg-stone-200 p-1">
        <button className={tabClass("paste")} onClick={() => setTab("paste")}>
          Paste songs
        </button>
        <button className={tabClass("file")} onClick={() => setTab("file")}>
          From a file
        </button>
      </div>

      {tab === "paste" && (
        <>
          <details className="text-sm font-medium text-stone-600">
            <summary className="cursor-pointer">How do I get my playlist?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <b>Spotify on a computer:</b> open the playlist, click a song, press Ctrl+A (⌘A on Mac), then Ctrl+C (⌘C).
                Paste here: you get one link per song.
              </li>
              <li>
                <b>On a phone:</b> share single songs (Share → Copy song link), or type “Artist - Title”, one per line.
              </li>
            </ul>
          </details>
          <textarea
            className="h-36 w-full rounded-xl bg-white p-3 font-mono text-xs ring-1 ring-stone-300"
            placeholder={"https://open.spotify.com/track/…\nABBA - Dancing Queen"}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <input
            className="w-full rounded-xl bg-white px-3 py-2 ring-1 ring-stone-300"
            placeholder="Name this list (optional)"
            aria-label="List name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button className="w-full" disabled={pastedTracks.length === 0} onClick={() => onPick(name || "My songs", pastedTracks)}>
            {actionLabel(pastedTracks.length)}
          </Button>
        </>
      )}

      {tab === "file" && (
        <div className="space-y-3 text-sm font-medium text-stone-600">
          <p>Pick one of these. The file is read on this device; only the song list is sent to the room.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              A playlist <b>CSV</b>, for example from a playlist export tool like Exportify, or any sheet with artist and title
              columns.
            </li>
            <li>
              Your <b>Spotify data export</b>: Account → Privacy settings → Download your data. Pick <code>Playlist1.json</code> or{" "}
              <code>YourLibrary.json</code> from the zip.
            </li>
          </ul>
          <input type="file" accept=".csv,.json,.txt,text/csv,application/json,text/plain" multiple onChange={(e) => readFiles(e.target.files)} />
          {fileError && <p className="text-red-600">{fileError}</p>}
          {lists?.map((list, i) => (
            <button
              key={`${list.name}-${i}`}
              className="flex w-full items-center justify-between rounded-xl bg-white px-4 py-3 text-left text-ink ring-1 ring-stone-200 hover:bg-stone-50"
              onClick={() => onPick(list.name, list.tracks)}
            >
              <span className="truncate">{list.name}</span>
              <span className="shrink-0 text-sm opacity-60">{actionLabel(list.tracks.length)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
