import type { TrackView } from "../../shared/view";

function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
}

export function TrackCard({ track, label, showLink }: { track: TrackView; label?: string; showLink?: boolean }) {
  // Songs pasted as bare Spotify links have no name: Pling can't look it up
  // without Spotify's API, but Spotify shows it when the link is opened.
  const named = Boolean(track.title);
  return (
    <div className="rounded-2xl bg-white p-4 text-center ring-1 ring-stone-200">
      {label && <p className="mb-1 text-xs uppercase tracking-wider text-stone-400">{label}</p>}
      <p className="text-xl font-bold">{named ? track.title : "A song from a Spotify link"}</p>
      {named && track.artist && <p className="text-stone-500">{track.artist}</p>}
      {!named && <p className="text-sm text-stone-500">The name shows in Spotify.</p>}
      {track.from && track.from.length > 0 && (
        <p className="mt-2 text-sm text-emerald-700">
          From {joinNames(track.from)}'s list{track.from.length > 1 ? "s" : ""}
        </p>
      )}
      {showLink && track.url && (
        <a className="mt-3 inline-block text-sm text-emerald-700 underline" href={track.url} target="_blank" rel="noreferrer">
          Open in Spotify
        </a>
      )}
    </div>
  );
}
