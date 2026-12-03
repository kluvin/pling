import type { TrackView } from "../../shared/view";
import { joinNames, m } from "../i18n";


export function TrackCard({ track, label, showLink }: { track: TrackView; label?: string; showLink?: boolean }) {
  // Songs pasted as bare Spotify links have no name: Pling can't look it up
  // without Spotify's API, but Spotify shows it when the link is opened.
  const named = Boolean(track.title);
  return (
    <div className="rounded-2xl bg-white p-4 text-center ring-1 ring-stone-200">
      {label && <p className="mb-1 text-xs uppercase tracking-wider text-stone-400">{label}</p>}
      <p className="text-xl font-bold">{named ? track.title : m.spotify_link_song()}</p>
      {named && track.artist && <p className="text-stone-500">{track.artist}</p>}
      {!named && <p className="text-sm text-stone-500">{m.name_in_spotify()}</p>}
      {track.from && track.from.length > 0 && (
        <p className="mt-2 text-sm text-emerald-700">
          {m.from_lists({ names: joinNames(track.from), count: track.from.length })}
        </p>
      )}
      {showLink && track.url && (
        <a className="mt-3 inline-block text-sm text-emerald-700 underline" href={track.url} target="_blank" rel="noreferrer">
          {m.open_in_spotify()}
        </a>
      )}
    </div>
  );
}
