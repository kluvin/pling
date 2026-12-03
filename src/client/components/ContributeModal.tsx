import type { ClientMessage } from "../../shared/game";
import type { RoomView } from "../../shared/view";
import { linkKind } from "../spotifyLinks";
import { ImportPanel } from "./ImportPanel";
import { Button, Modal } from "./ui";
import { m } from "../i18n";

export function ContributeModal({ view, send, onClose }: { view: RoomView; send: (m: ClientMessage) => void; onClose: () => void }) {
  const mine = view.contributions.find((c) => c.playerId === view.you);
  const others = view.contributions.filter((c) => c.playerId !== view.you);

  return (
    <Modal title={m.add_your_music()} onClose={onClose}>
      <div className="space-y-5">
        {view.spotifyLink && (
          <div className="space-y-2 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
            <p className="text-sm">
              {m.spotify_link_intro({ name: linkKind(view.spotifyLink.kind).name })}
            </p>
            <a
              className="block rounded-xl bg-[#1DB954] px-4 py-3 text-center font-bold text-black"
              href={view.spotifyLink.url}
              target="_blank"
              rel="noreferrer"
            >
              {linkKind(view.spotifyLink.kind).join}
            </a>
          </div>
        )}
        <p className="text-sm font-medium text-stone-600">{m.contribute_intro()}</p>

        {mine ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
            <span>
              {m.you_added({ playlist: mine.playlist, count: mine.size })}
            </span>
            <Button variant="ghost" onClick={() => send({ t: "withdraw" })}>
              {m.remove()}
            </Button>
          </div>
        ) : null}

        {others.length > 0 && (
          <p className="text-sm text-stone-500">
            {m.added_so_far({ list: others.map((c) => `${c.playerName} (${c.size})`).join(", ") })}
          </p>
        )}

        <ImportPanel
          actionLabel={(count) => (mine ? m.replace_n_songs({ count }) : m.add_n_songs({ count }))}
          onPick={(playlist, tracks) => {
            send({ t: "contribute", playlist, tracks });
            onClose();
          }}
        />
      </div>
    </Modal>
  );
}
