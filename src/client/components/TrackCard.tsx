import type { TrackView } from "../../shared/view";

export function TrackCard({ track, label }: { track: TrackView; label?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 text-center ring-1 ring-stone-200">
      {label && <p className="mb-1 text-xs uppercase tracking-wider text-stone-400">{label}</p>}
      <p className="text-xl font-bold">{track.title ?? "Unknown title"}</p>
      {track.artist && <p className="text-stone-500">{track.artist}</p>}
    </div>
  );
}
