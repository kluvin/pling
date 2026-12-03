import type { ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { LINK_KINDS } from "../spotifyLinks";
import { ImportPanel } from "./ImportPanel";
import { Button, Modal } from "./ui";

export function ContributeModal({ view, send, onClose }: { view: RoomView; send: (m: ClientMessage) => void; onClose: () => void }) {
  const mine = view.contributions.find((c) => c.playerId === view.you);
  const others = view.contributions.filter((c) => c.playerId !== view.you);

  return (
    <Modal title="Add your music" onClose={onClose}>
      <div className="space-y-5">
        {view.spotifyLink && (
          <div className="space-y-2 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
            <p className="text-sm">
              This game plays music from a <b>{LINK_KINDS[view.spotifyLink.kind].name}</b>. Add your songs in Spotify:
            </p>
            <a
              className="block rounded-xl bg-[#1DB954] px-4 py-3 text-center font-bold text-black"
              href={view.spotifyLink.url}
              target="_blank"
              rel="noreferrer"
            >
              {LINK_KINDS[view.spotifyLink.kind].join}
            </a>
          </div>
        )}
        <p className="text-sm font-medium text-stone-600">
          Everyone can add a playlist. The host mixes them into a <b>Blend</b>: songs several of you have come first, then an
          equal share from each list. Nobody sees which songs you added until they're played.
        </p>

        {mine ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
            <span>
              You added <b>{mine.playlist}</b> · {mine.size} songs
            </span>
            <Button variant="ghost" onClick={() => send({ t: "withdraw" })}>
              Remove
            </Button>
          </div>
        ) : null}

        {others.length > 0 && (
          <p className="text-sm text-stone-500">
            Added so far: {others.map((c) => `${c.playerName} (${c.size})`).join(", ")}
          </p>
        )}

        <ImportPanel
          actionLabel={(n) => (mine ? `Replace with ${n} songs` : `Add ${n} songs`)}
          onPick={(playlist, tracks) => {
            send({ t: "contribute", playlist, tracks });
            onClose();
          }}
        />
      </div>
    </Modal>
  );
}
